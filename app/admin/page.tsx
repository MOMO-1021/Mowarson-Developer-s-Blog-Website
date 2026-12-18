"use client";

import { signIn, signOut, useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getAdminMediaFallbackUrl,
  isUploadedArticleImageUrl,
  postArticleImageFile,
  validateArticleImageFile,
} from "@/lib/article-media";
import {
  CATEGORY_META,
  FORMAT_LABELS,
  buildPrefixedSlug,
  type PostCategory,
  type PostFormat,
} from "@/lib/blog-taxonomy";
import {
  BLOG_POST_BODY_TEMPLATE,
  BLOG_POST_TEMPLATE_ELEMENTS,
} from "@/lib/blog-post-template";
import { ArticleMarkdown } from "../components/article-markdown-client";
import { AdminGlossary } from "../components/admin-glossary";
import { StructuredArticleEditor } from "../components/structured-article-editor";
import KanbanBoard from "../components/kanban-board";

interface AdminPost {
  slug: string;
  title: string;
  excerpt: string;
  metaTitle?: string;
  metaDescription?: string;
  featuredImage?: string;
  featuredImageAlt?: string;
  category: PostCategory;
  format?: PostFormat;
  postCode?: string;
  series?: string;
  seriesOrder?: number;
  date: string;
  readingTime: number;
  draft: boolean;
  body: string;
}

interface UploadedArticleImage {
  alt: string;
  url: string;
}

interface UploadedArticleFont {
  id: string;
  name: string;
  url: string;
}

function getUploadedArticleImages(body: string): UploadedArticleImage[] {
  const pattern =
    /!\[([^\r\n]*?)\]\((\/blog-media\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|gif))(?:\s+"(?:\\.|[^"\\])*")?\)/g;
  const images: UploadedArticleImage[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(body)) !== null) {
    const alt = match[1];
    const url = match[2];
    if (!images.some((image) => image.url === url)) {
      images.push({ alt, url });
    }
  }
  return images;
}

function getUploadedArticleFonts(body: string): UploadedArticleFont[] {
  const pattern =
    /font="uploaded:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"(?=[^}]*?(\/article-fonts\/\1\.(?:woff2|woff|ttf|otf)))(?=[^}]*?fontName="([^"]*)")[^}]*/g;
  const fonts: UploadedArticleFont[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(body)) !== null) {
    const id = match[1];
    const url = match[2];
    const encodedName = match[3];
    let name = "Uploaded font";
    try {
      name = decodeURIComponent(encodedName);
    } catch {
      name = "Uploaded font";
    }
    if (!fonts.some((font) => font.id === id)) {
      fonts.push({ id, url, name });
    }
  }
  return fonts;
}

function getAvailableUploadedFonts(
  body: string,
  recentFonts: UploadedArticleFont[],
): UploadedArticleFont[] {
  const fonts = getUploadedArticleFonts(body);
  for (const font of recentFonts) {
    if (!fonts.some((existing) => existing.id === font.id)) fonts.push(font);
  }
  return fonts;
}

function removeUploadedImageMarkdown(body: string, url: string): string {
  const escapedUrl = url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return body
    .replace(
      new RegExp(
        `!\\[[^\\r\\n]*?\\]\\(${escapedUrl}(?:\\s+"(?:\\\\.|[^"\\\\])*")?\\)`,
        "g",
      ),
      "",
    )
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd();
}

function slugFromTitle(title: string) {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

function today() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
}

const emptyPost = (): AdminPost => ({
  slug: "",
  title: "",
  excerpt: "",
  metaTitle: "",
  metaDescription: "",
  featuredImage: "",
  featuredImageAlt: "",
  category: "web-design",
  format: "guide",
  postCode: "",
  series: "",
  seriesOrder: undefined,
  date: today(),
  readingTime: 5,
  draft: true,
  body: BLOG_POST_BODY_TEMPLATE,
});

type ActiveTab = "articles" | "glossary" | "kanban";

export default function AdminPage() {
  const { data: session, status } = useSession();
  const [activeTab, setActiveTab] = useState<ActiveTab>("articles");
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [post, setPost] = useState<AdminPost>(emptyPost);
  const [editing, setEditing] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [editorPreview, setEditorPreview] = useState(false);
  const [structuredEditor, setStructuredEditor] = useState(true);
  const [templateGuideOpen, setTemplateGuideOpen] = useState(false);
  const [uploadedFonts, setUploadedFonts] = useState<UploadedArticleFont[]>([]);
  const [uploadingFont, setUploadingFont] = useState(false);
  const [selectedFeaturedImage, setSelectedFeaturedImage] = useState<File | null>(null);
  const [uploadingFeaturedImage, setUploadingFeaturedImage] = useState(false);
  const [featuredImageError, setFeaturedImageError] = useState("");
  const [featuredImageStatus, setFeaturedImageStatus] = useState("");
  const [uploadedImagePreviews, setUploadedImagePreviews] = useState<Record<string, string>>({});
  const [fallbackPreviewUrls, setFallbackPreviewUrls] = useState<Record<string, boolean>>({});
  const createdObjectUrlsRef = useRef<string[]>([]);
  const [pendingImageDeletes, setPendingImageDeletes] = useState<UploadedArticleImage[]>([]);
  const [deletingImageUrl, setDeletingImageUrl] = useState<string | null>(null);
  const featuredImageFileInputRef = useRef<HTMLInputElement>(null);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadPosts = useCallback(async () => {
    setLoadingPosts(true);
    setError("");
    try {
      const response = await fetch("/api/admin/posts", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not load articles.");
      }
      setPosts(result.posts);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load articles.");
    } finally {
      setLoadingPosts(false);
    }
  }, []);

  useEffect(() => {
    if (status === "authenticated") {
      void loadPosts();
    }
  }, [loadPosts, status]);

  useEffect(() => {
    const objectUrls = createdObjectUrlsRef.current;
    return () => {
      for (const objectUrl of objectUrls) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, []);

  function resolveImagePreviewSrc(url: string): string {
    if (uploadedImagePreviews[url]) {
      return uploadedImagePreviews[url];
    }
    if (fallbackPreviewUrls[url]) {
      return getAdminMediaFallbackUrl(url) ?? url;
    }
    return url;
  }

  function handleImagePreviewError(url: string) {
    if (uploadedImagePreviews[url] || fallbackPreviewUrls[url]) return;
    if (!getAdminMediaFallbackUrl(url)) return;
    setFallbackPreviewUrls((current) => ({ ...current, [url]: true }));
  }

  function startNewPost() {
    setPost(emptyPost());
    setEditing(false);
    setShowEditor(true);
    setEditorPreview(false);
    setStructuredEditor(true);
    setSelectedFeaturedImage(null);
    setFeaturedImageError("");
    setFeaturedImageStatus("");
    if (featuredImageFileInputRef.current) featuredImageFileInputRef.current.value = "";
    setMessage("");
    setError("");
  }

  function editPost(selected: AdminPost) {
    setPost({ ...selected });
    setEditing(true);
    setShowEditor(true);
    setEditorPreview(false);
    setStructuredEditor(true);
    setSelectedFeaturedImage(null);
    setFeaturedImageError("");
    setFeaturedImageStatus("");
    if (featuredImageFileInputRef.current) featuredImageFileInputRef.current.value = "";
    setMessage("");
    setError("");
  }

  async function savePost(draft: boolean) {
    setSaving(true);
    setMessage("");
    setError("");
    const payload = { ...post, draft };
    try {
      const response = await fetch("/api/admin/posts", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "The article could not be saved.");
      }
      setPost(payload);
      setEditing(true);
      setMessage(
        draft
          ? "Draft saved to GitHub."
          : "Article published to GitHub. Netlify will deploy it shortly.",
      );
      await loadPosts();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The article could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteArticleImage(image: UploadedArticleImage) {
    const referencedInArticle = getUploadedArticleImages(post.body).some(
      (item) => item.url === image.url,
    );
    const referencedAsFeatured = post.featuredImage === image.url;
    const isReferenced = referencedInArticle || referencedAsFeatured;
    const confirmationDetails = isReferenced
      ? editing
        ? "The current article edits will be saved before removing the image and its references."
        : "The image and its references will be removed from the current unsaved article."
      : "This image is no longer in the current article.";
    if (
      !window.confirm(
        `Delete this photo from the repository${isReferenced ? " and remove its article references" : ""}? ${confirmationDetails} Any other article using this file will also lose it.`,
      )
    ) {
      return;
    }

    setDeletingImageUrl(image.url);
    setSaving(true);
    setError("");
    setMessage("");
    let articleUpdated = false;
    try {
      if (isReferenced) {
        const updatedPost = {
          ...post,
          ...(referencedInArticle
            ? { body: removeUploadedImageMarkdown(post.body, image.url) }
            : {}),
          ...(referencedAsFeatured
            ? { featuredImage: "", featuredImageAlt: "" }
            : {}),
        };
        if (editing) {
          const saveResponse = await fetch("/api/admin/posts", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updatedPost),
          });
          const saveResult = await saveResponse.json();
          if (!saveResponse.ok) {
            throw new Error(saveResult.error || "The article could not be saved.");
          }
        }
        setPost(updatedPost);
        if (editing) setEditing(true);
        articleUpdated = true;
      }

      const response = await fetch("/api/admin/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: image.url }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "The image could not be deleted.");
      }

      setPendingImageDeletes((current) =>
        current.filter((item) => item.url !== image.url),
      );
      setMessage("Photo deleted from the repository and removed from the article.");
      await loadPosts();
    } catch (cause) {
      if (articleUpdated) {
        setPendingImageDeletes((current) =>
          current.some((item) => item.url === image.url) ? current : [...current, image],
        );
        setError(
          `The article was updated, but the image file could not be deleted. Use Retry delete to try again. ${
            cause instanceof Error ? cause.message : ""
          }`,
        );
      } else {
        setError(cause instanceof Error ? cause.message : "The image could not be deleted.");
      }
    } finally {
      setDeletingImageUrl(null);
      setSaving(false);
    }
  }

  async function uploadFont(
    file: File,
    name: string,
  ): Promise<UploadedArticleFont> {
    setUploadingFont(true);
    setError("");
    setMessage("");
    try {
      const formData = new FormData();
      formData.set("file", file);
      const response = await fetch("/api/admin/fonts", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "The font could not be uploaded.");
      }
      const fontPath =
        typeof result.url === "string"
          ? result.url.match(
              /^\/article-fonts\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(woff2|woff|ttf|otf)$/,
            )
          : null;
      if (
        typeof result.id !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
          result.id,
        ) ||
        !fontPath ||
        fontPath[1] !== result.id
      ) {
        throw new Error("The font upload returned an invalid file path.");
      }

      const uploadedFont = { id: result.id, name: name.trim(), url: result.url };
      setUploadedFonts((current) =>
        current.some((font) => font.id === uploadedFont.id)
          ? current
          : [...current, uploadedFont],
      );
      setMessage("Font uploaded and ready to use in this block.");
      return uploadedFont;
    } catch (cause) {
      const error =
        cause instanceof Error
          ? cause
          : new Error("The font could not be uploaded.");
      setError(error.message);
      throw error;
    } finally {
      setUploadingFont(false);
    }
  }

  async function uploadFeaturedImage() {
    if (!selectedFeaturedImage) {
      const msg = "Choose a featured image file first.";
      setFeaturedImageError(msg);
      setFeaturedImageStatus("");
      setError(msg);
      return;
    }

    const validationError = validateArticleImageFile(selectedFeaturedImage);
    if (validationError) {
      setFeaturedImageError(validationError);
      setFeaturedImageStatus("");
      setError(validationError);
      return;
    }

    setUploadingFeaturedImage(true);
    setFeaturedImageError("");
    setFeaturedImageStatus("");
    setError("");
    setMessage("");
    try {
      const uploadedUrl = await postArticleImageFile(selectedFeaturedImage);
      const previewObjectUrl = URL.createObjectURL(selectedFeaturedImage);
      createdObjectUrlsRef.current.push(previewObjectUrl);
      setUploadedImagePreviews((current) => ({
        ...current,
        [uploadedUrl]: previewObjectUrl,
      }));
      setFallbackPreviewUrls((current) => {
        if (!current[uploadedUrl]) return current;
        const next = { ...current };
        delete next[uploadedUrl];
        return next;
      });

      setPost((current) => ({ ...current, featuredImage: uploadedUrl }));
      setSelectedFeaturedImage(null);
      if (featuredImageFileInputRef.current) {
        featuredImageFileInputRef.current.value = "";
      }
      const successMessage = post.featuredImageAlt?.trim()
        ? "Featured image uploaded separately; it has not been inserted into the article content."
        : "Featured image uploaded. Add featured image alt text above before publishing.";
      setFeaturedImageStatus(successMessage);
      setMessage(successMessage);
    } catch (cause) {
      const errorMessage =
        cause instanceof Error
          ? cause.message
          : "The featured image could not be uploaded.";
      setFeaturedImageError(errorMessage);
      setError(errorMessage);
    } finally {
      setUploadingFeaturedImage(false);
    }
  }

  async function deletePost(selected: AdminPost) {
    if (
      !window.confirm(
        `Delete "${selected.title}"? This removes it from the blog and cannot be undone from this dashboard.`,
      )
    ) {
      return;
    }

    setDeletingSlug(selected.slug);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/posts", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: selected.slug }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "The article could not be deleted.");
      }
      setPosts((current) => current.filter((item) => item.slug !== selected.slug));
      if (post.slug === selected.slug) {
        setShowEditor(false);
        setEditing(false);
      }
      setMessage("Article deleted from GitHub. Netlify will deploy the removal shortly.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The article could not be deleted.");
    } finally {
      setDeletingSlug(null);
    }
  }

  if (status === "loading") {
    return (
      <main className="admin-page">
        <p className="admin-empty">
          <span className="loading-spinner" aria-hidden="true" /> Checking your sign-in…
        </p>
      </main>
    );
  }

  if (status !== "authenticated") {
    return (
      <main className="admin-page">
        <div className="admin-topbar">
          <a className="logo" href="/">Mowarson <span>Developer</span></a>
          <a href="/">View blog</a>
        </div>
        <section className="admin-login">
          <p className="eyebrow"><span className="eyebrow-dot" /> Private writing area</p>
          <h1>Your blog dashboard</h1>
          <p>Sign in with the GitHub account allowed to manage this blog.</p>
          <button className="button" type="button" onClick={() => signIn("github")}>
            Continue with GitHub <span aria-hidden="true">↗</span>
          </button>
        </section>
      </main>
    );
  }

  const articleImages = getUploadedArticleImages(post.body);
  const uploadedFeaturedImage =
    post.featuredImage && isUploadedArticleImageUrl(post.featuredImage)
      ? { url: post.featuredImage, alt: post.featuredImageAlt ?? "" }
      : null;
  const referencedImages = [
    ...articleImages,
    ...(uploadedFeaturedImage &&
    !articleImages.some((image) => image.url === uploadedFeaturedImage.url)
      ? [uploadedFeaturedImage]
      : []),
  ];
  const mediaImages = [
    ...referencedImages,
    ...pendingImageDeletes.filter(
      (pending) => !referencedImages.some((image) => image.url === pending.url),
    ),
  ];
  const availableUploadedFonts = getAvailableUploadedFonts(post.body, uploadedFonts);

  return (
    <main className="admin-page">
      <div className="admin-topbar">
        <a className="logo" href="/">Mowarson <span>Developer</span></a>
        <div className="admin-account">
          <span>Signed in as {session.user?.name || "blog editor"}</span>
          <button className="text-button" type="button" onClick={() => signOut({ callbackUrl: "/admin" })}>
            Sign out
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="admin-tabs">
        <button
          className={`admin-tab${activeTab === "articles" ? " is-active" : ""}`}
          onClick={() => setActiveTab("articles")}
        >
          ✍️ Articles
        </button>
        <button
          className={`admin-tab${activeTab === "glossary" ? " is-active" : ""}`}
          onClick={() => setActiveTab("glossary")}
        >
          📖 Glossary
        </button>
        <button
          className={`admin-tab${activeTab === "kanban" ? " is-active" : ""}`}
          onClick={() => setActiveTab("kanban")}
        >
          📋 Kanban Board
        </button>
      </div>

      {/* Articles Tab */}
      {activeTab === "articles" && (
        <div className="admin-main">
          <div className="admin-heading">
            <div>
              <p className="eyebrow"><span className="eyebrow-dot" /> Writing dashboard</p>
              <h1>Your articles</h1>
              <p>Write a post, save a draft, or publish it to your blog.</p>
            </div>
            <button className="button" type="button" onClick={startNewPost}>
              + New article
            </button>
          </div>

          {error && <p className="admin-alert is-error" role="alert">{error}</p>}
          {message && <p className="admin-alert is-success" role="status">{message}</p>}

          <section className="admin-card" aria-labelledby="article-list-heading">
            <div className="admin-card-heading">
              <h2 id="article-list-heading">Posts in your GitHub repository</h2>
              <button className="text-button" type="button" onClick={() => void loadPosts()} disabled={loadingPosts}>
                {loadingPosts ? "Refreshing…" : "Refresh"}
              </button>
            </div>
            {loadingPosts ? (
              <p className="admin-empty">Loading your articles…</p>
            ) : posts.length ? (
              <div className="admin-post-list">
                {posts.map((item) => (
                  <article className="admin-post-row" key={item.slug}>
                    <div>
                      <span className={`status-pill${item.draft ? " is-draft" : " is-published"}`}>
                        {item.draft ? "Draft" : "Published"}
                      </span>
                      <h3>{item.title}</h3>
                      <p>{item.excerpt}</p>
                    </div>
                    <div className="admin-post-actions">
                      <button
                        className="button button-outline"
                        type="button"
                        onClick={() => editPost(item)}
                        disabled={Boolean(deletingSlug)}
                      >
                        Edit
                      </button>
                      <button
                        className="button button-danger"
                        type="button"
                        onClick={() => void deletePost(item)}
                        disabled={saving || Boolean(deletingSlug)}
                      >
                        {deletingSlug === item.slug ? "Deleting…" : "Delete"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="admin-empty">
                No dashboard articles yet. Choose <strong>New article</strong> to start writing.
              </p>
            )}
          </section>

          {showEditor && (
            <section className="admin-card admin-editor" aria-labelledby="editor-heading">
              <div className="admin-card-heading">
                <div>
                  <p className="eyebrow"><span className="eyebrow-dot" /> Article editor</p>
                  <h2 id="editor-heading">{editing ? "Edit article" : "Write a new article"}</h2>
                </div>
                <button className="text-button" type="button" onClick={() => setShowEditor(false)}>
                  Close
                </button>
              </div>
              <div className="admin-form-grid">
                <label>
                  Title (H1)
                  <input
                    required
                    maxLength={65}
                    placeholder="One clear promise, up to 65 characters"
                    value={post.title}
                    onChange={(event) =>
                      setPost({
                        ...post,
                        title: event.target.value,
                        slug: editing
                          ? post.slug
                          : buildPrefixedSlug(event.target.value, post.category),
                      })
                    }
                  />
                </label>
                <label>
                  Article URL (auto-prefixed by topic)
                  <input
                    required
                    value={post.slug}
                    disabled={editing}
                    onChange={(event) => setPost({ ...post, slug: slugFromTitle(event.target.value) })}
                  />
                </label>
                <label className="form-wide">
                  Short summary
                  <textarea
                    required
                    rows={2}
                    maxLength={300}
                    placeholder="A concise summary for article cards"
                    value={post.excerpt}
                    onChange={(event) => setPost({ ...post, excerpt: event.target.value })}
                  />
                </label>
                <label>
                  Meta title
                  <input
                    maxLength={60}
                    placeholder="Search result title (60 characters max)"
                    value={post.metaTitle ?? ""}
                    onChange={(event) =>
                      setPost({ ...post, metaTitle: event.target.value })
                    }
                  />
                </label>
                <label className="form-wide">
                  Meta description
                  <textarea
                    rows={2}
                    maxLength={155}
                    placeholder="Benefit-led search description (aim for 140–155 characters)"
                    value={post.metaDescription ?? ""}
                    onChange={(event) =>
                      setPost({ ...post, metaDescription: event.target.value })
                    }
                  />
                  <span className="media-help">
                    {(post.metaDescription ?? "").length}/155 characters · aim for 140–155
                  </span>
                </label>
                <label>
                  Featured image URL
                  <input
                    type="text"
                    maxLength={2048}
                    placeholder="/blog-media/... or https://example.com/image.jpg"
                    value={post.featuredImage ?? ""}
                    onChange={(event) =>
                      setPost({ ...post, featuredImage: event.target.value })
                    }
                  />
                  <span className="media-help">
                    Upload a separate featured image below or paste an HTTPS image
                    URL. This image is not inserted into the article body.
                  </span>
                </label>
                <label>
                  Featured image alt text
                  <input
                    maxLength={125}
                    placeholder="Describe the image's meaning (125 characters max)"
                    value={post.featuredImageAlt ?? ""}
                    onChange={(event) =>
                      setPost({ ...post, featuredImageAlt: event.target.value })
                    }
                  />
                </label>
                <div className="form-wide featured-image-upload">
                  <label>
                    Choose cover / featured image
                    <input
                      ref={featuredImageFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      disabled={uploadingFeaturedImage}
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null;
                        setFeaturedImageStatus("");
                        if (!file) {
                          setSelectedFeaturedImage(null);
                          setFeaturedImageError("");
                          return;
                        }
                        const validationError = validateArticleImageFile(file);
                        if (validationError) {
                          setSelectedFeaturedImage(null);
                          setFeaturedImageError(validationError);
                          setError(validationError);
                          return;
                        }
                        setSelectedFeaturedImage(file);
                        setFeaturedImageError("");
                        setError("");
                      }}
                    />
                  </label>
                  {selectedFeaturedImage && (
                    <span className="media-help">
                      Selected: {selectedFeaturedImage.name}
                    </span>
                  )}
                  <button
                    type="button"
                    className="kb-chip featured-image-upload-btn"
                    disabled={uploadingFeaturedImage || !selectedFeaturedImage}
                    onClick={() => void uploadFeaturedImage()}
                  >
                    {uploadingFeaturedImage
                      ? "Uploading featured image…"
                      : "Upload featured image"}
                  </button>
                  {featuredImageError && (
                    <p className="structured-image-error" role="alert">
                      {featuredImageError}
                    </p>
                  )}
                  {featuredImageStatus && (
                    <p className="featured-image-status" role="status">
                      {featuredImageStatus}
                    </p>
                  )}
                  <span className="media-help">
                    JPEG, PNG, WebP, or GIF; max 8 MB. A 1200 × 630 landscape crop is
                    recommended. Add alt text above before publishing.
                  </span>
                </div>
                {post.featuredImage && (
                  <div className="form-wide featured-image-preview">
                    <img
                      src={resolveImagePreviewSrc(post.featuredImage)}
                      alt={post.featuredImageAlt ?? ""}
                      width={240}
                      height={126}
                      onError={() => {
                        if (post.featuredImage) {
                          handleImagePreviewError(post.featuredImage);
                        }
                      }}
                    />
                    <span>Featured image preview — separate from article content.</span>
                    <button
                      type="button"
                      className="text-button"
                      disabled={saving || uploadingFeaturedImage}
                      onClick={() => {
                        setPost((current) => ({ ...current, featuredImage: "" }));
                        setFeaturedImageStatus("");
                        setFeaturedImageError("");
                      }}
                    >
                      Remove
                    </button>
                  </div>
                )}
                <label>
                  Topic
                  <select
                    value={post.category}
                    onChange={(event) => {
                      const nextCategory = event.target.value as PostCategory;
                      setPost({
                        ...post,
                        category: nextCategory,
                        slug:
                          !editing && post.title
                            ? buildPrefixedSlug(post.title, nextCategory)
                            : post.slug,
                      });
                    }}
                  >
                    {Object.entries(CATEGORY_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label} ({meta.slugPrefix})
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Post Format
                  <select
                    value={post.format ?? "guide"}
                    onChange={(event) =>
                      setPost({ ...post, format: event.target.value as PostFormat })
                    }
                  >
                    {Object.entries(FORMAT_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Post Code (e.g. {CATEGORY_META[post.category]?.codePrefix}-01)
                  <input
                    maxLength={20}
                    placeholder={`${CATEGORY_META[post.category]?.codePrefix}-01`}
                    value={post.postCode ?? ""}
                    onChange={(event) =>
                      setPost({ ...post, postCode: event.target.value.toUpperCase() })
                    }
                  />
                </label>
                <label>
                  Series name (optional)
                  <input
                    maxLength={80}
                    placeholder="e.g. Technical SEO Basics"
                    value={post.series ?? ""}
                    onChange={(event) => setPost({ ...post, series: event.target.value })}
                  />
                </label>
                <label>
                  Series part # (optional)
                  <input
                    type="number"
                    min={1}
                    max={99}
                    placeholder="1"
                    value={post.seriesOrder ?? ""}
                    onChange={(event) =>
                      setPost({
                        ...post,
                        seriesOrder: event.target.value
                          ? Number(event.target.value)
                          : undefined,
                      })
                    }
                  />
                </label>
                <label>
                  Publish date
                  <input
                    type="date"
                    required
                    value={post.date}
                    onChange={(event) => setPost({ ...post, date: event.target.value })}
                  />
                </label>
                <label>
                  Reading time (minutes)
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={post.readingTime}
                    onChange={(event) => setPost({ ...post, readingTime: Number(event.target.value) })}
                  />
                </label>
              </div>
              <div className="editor-toolbar">
                <div className="editor-toolbar-group">
                  <button
                    type="button"
                    className={`editor-mode-btn${!editorPreview && structuredEditor ? " is-active" : ""}`}
                    onClick={() => {
                      setEditorPreview(false);
                      setStructuredEditor(true);
                    }}
                  >
                    Blocks
                  </button>
                  <button
                    type="button"
                    className={`editor-mode-btn${!editorPreview && !structuredEditor ? " is-active" : ""}`}
                    onClick={() => {
                      setEditorPreview(false);
                      setStructuredEditor(false);
                    }}
                  >
                    Markdown
                  </button>
                  <button
                    type="button"
                    className={`editor-mode-btn${editorPreview ? " is-active" : ""}`}
                    onClick={() => setEditorPreview(true)}
                  >
                    Live Preview
                  </button>
                  {structuredEditor && !editorPreview && (
                    <button
                      type="button"
                      className={`editor-mode-btn${templateGuideOpen ? " is-active" : ""}`}
                      aria-expanded={templateGuideOpen}
                      aria-controls="blog-post-template-guide"
                      onClick={() => setTemplateGuideOpen((open) => !open)}
                    >
                      {templateGuideOpen ? "Hide template guide" : "15-element template"}
                    </button>
                  )}
                </div>
              </div>
              {structuredEditor && !editorPreview && templateGuideOpen && (
                <section
                  className="post-template-guide"
                  id="blog-post-template-guide"
                  aria-labelledby="post-template-guide-heading"
                >
                  <div className="post-template-guide-heading">
                    <div>
                      <p className="eyebrow"><span className="eyebrow-dot" /> Separate writing reference</p>
                      <h3 id="post-template-guide-heading">The 15 elements of a complete post</h3>
                      <p>
                        The writing area starts with editable prompts. Replace every
                        prompt before publishing; the public article only contains
                        the finished post.
                      </p>
                    </div>
                  </div>
                  <ol className="post-template-guide-list">
                    {BLOG_POST_TEMPLATE_ELEMENTS.map((element) => (
                      <li key={element.number}>
                        <span className="post-template-number">{element.number}</span>
                        <div>
                          <div className="post-template-item-heading">
                            <strong>{element.title}</strong>
                            <span>{element.badge}</span>
                          </div>
                          <p>{element.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {editorPreview ? (
                <div className="editor-preview post-content">
                  <ArticleMarkdown content={post.body} />
                </div>
              ) : structuredEditor ? (
                <>
                  {mediaImages.length > 0 && (
                    <div className="media-photo-list" role="group" aria-label="Uploaded post images">
                      <strong>Uploaded images used by this post</strong>
                      {mediaImages.map((image) => {
                        const retrying = pendingImageDeletes.some(
                          (pending) => pending.url === image.url,
                        );
                        return (
                          <div className="media-photo-item" key={image.url}>
                            <img
                              src={resolveImagePreviewSrc(image.url)}
                              alt={image.alt}
                              width={42}
                              height={42}
                              loading="lazy"
                              decoding="async"
                              onError={() => handleImagePreviewError(image.url)}
                            />
                            <span>{image.alt || "Uploaded photo"}</span>
                            <button
                              type="button"
                              className="media-photo-delete"
                              disabled={saving || deletingImageUrl === image.url}
                              onClick={() => void deleteArticleImage(image)}
                            >
                              {deletingImageUrl === image.url
                                ? "Deleting…"
                                : retrying
                                  ? "Retry delete"
                                  : "Delete"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <StructuredArticleEditor
                    body={post.body}
                    format={post.format ?? "guide"}
                    uploadedFonts={availableUploadedFonts}
                    onUploadFont={uploadFont}
                    uploadingFont={uploadingFont}
                    onBodyChange={(body) =>
                      setPost((current) => ({ ...current, body }))
                    }
                  />
                </>
              ) : (
                <label className="markdown-label">
                  Markdown source
                  <textarea
                    className="markdown-editor"
                    required
                    value={post.body}
                    onChange={(event) =>
                      setPost({ ...post, body: event.target.value })
                    }
                  />
                </label>
              )}
              <div className="admin-editor-actions">
                <button
                  className="button button-outline"
                  type="button"
                  disabled={saving || uploadingFeaturedImage}
                  onClick={() => void savePost(true)}
                >
                  {saving ? "Saving…" : "Save draft"}
                </button>
                <button
                  className="button"
                  type="button"
                  disabled={saving || uploadingFeaturedImage}
                  onClick={() => void savePost(false)}
                >
                  {saving ? "Publishing…" : "Publish article"}
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {activeTab === "glossary" && <AdminGlossary />}

      {/* Kanban Tab */}
      {activeTab === "kanban" && (
        <div className="admin-main admin-main-wide">
          {session.user?.isAdmin ? (
            <KanbanBoard articleSlugs={posts.map((p) => p.slug)} />
          ) : (
            <section className="admin-login">
              <p className="eyebrow"><span className="eyebrow-dot" /> Session refresh required</p>
              <h1>Refresh your admin sign-in</h1>
              <p>
                Your current GitHub session was created before admin verification was enabled.
                Sign in again once to verify your admin account and unlock the Kanban board.
              </p>
              <button
                className="button"
                type="button"
                onClick={() => {
                  void signOut({ redirect: false }).then(() => signIn("github"));
                }}
              >
                Refresh GitHub session <span aria-hidden="true">↗</span>
              </button>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
