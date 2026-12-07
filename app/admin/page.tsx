"use client";

import { signIn, signOut, useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { getVideoEmbedUrl, uploadArticleImage } from "@/lib/article-media";
import {
  CATEGORY_META,
  FORMAT_LABELS,
  INFOGRAPHIC_SNIPPETS,
  buildPrefixedSlug,
  type PostCategory,
  type PostFormat,
} from "@/lib/blog-taxonomy";
import {
  BLOG_POST_BODY_TEMPLATE,
  BLOG_POST_TEMPLATE_ELEMENTS,
} from "@/lib/blog-post-template";
import {
  ARTICLE_FONT_FAMILIES,
  createCustomFontValue,
  getArticleFontStack,
} from "@/lib/article-text-styles";
import { ArticleMarkdown } from "../components/article-markdown-client";
import { InfographicEditor } from "../components/infographic-editor";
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

function isUploadedArticleImageUrl(url: string): boolean {
  return /^\/blog-media\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|gif)$/.test(
    url,
  );
}

type TextBoxShape = "rounded" | "square" | "pill";

interface TextStyleDirectiveRange {
  start: number;
  end: number;
  contentStart: number;
  contentEnd: number;
  attributes: string;
}

function findTextStyleDirectiveRange(
  body: string,
  selectionStart: number,
  selectionEnd: number,
): TextStyleDirectiveRange | null {
  const start = body.lastIndexOf(":text[", selectionStart);
  if (start < 0) return null;

  const contentStart = start + ":text[".length;
  let depth = 1;
  let escaped = false;
  let contentEnd = -1;

  for (let index = contentStart; index < body.length; index += 1) {
    const character = body[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (character === "\\") {
      escaped = true;
      continue;
    }
    if (character === "[") depth += 1;
    if (character === "]") {
      depth -= 1;
      if (depth === 0) {
        contentEnd = index;
        break;
      }
    }
  }

  if (
    contentEnd < 0 ||
    selectionStart < contentStart ||
    selectionEnd > contentEnd ||
    body[contentEnd + 1] !== "{"
  ) {
    return null;
  }

  const attributesEnd = body.indexOf("}", contentEnd + 2);
  if (attributesEnd < 0) return null;

  return {
    start,
    end: attributesEnd + 1,
    contentStart,
    contentEnd,
    attributes: body.slice(contentEnd + 2, attributesEnd),
  };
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

type ActiveTab = "articles" | "kanban";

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
  const [textFont, setTextFont] = useState("system");
  const [customFont, setCustomFont] = useState("");
  const [textSize, setTextSize] = useState(18);
  const [textColor, setTextColor] = useState("#1d4ed8");
  const [textWeight, setTextWeight] = useState(400);
  const [textItalic, setTextItalic] = useState(false);
  const [textBackgroundEnabled, setTextBackgroundEnabled] = useState(false);
  const [textBackgroundColor, setTextBackgroundColor] = useState("#dbeafe");
  const [textBoxShape, setTextBoxShape] = useState<TextBoxShape>("rounded");
  const [selectedTextRange, setSelectedTextRange] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const selectedTextRangeRef = useRef<{ start: number; end: number } | null>(null);
  const [uploadedFonts, setUploadedFonts] = useState<UploadedArticleFont[]>([]);
  const [fontName, setFontName] = useState("");
  const [selectedFontFile, setSelectedFontFile] = useState<File | null>(null);
  const [uploadingFont, setUploadingFont] = useState(false);
  const [imageAlt, setImageAlt] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [selectedFeaturedImage, setSelectedFeaturedImage] = useState<File | null>(null);
  const [uploadingFeaturedImage, setUploadingFeaturedImage] = useState(false);
  const [pendingImageDeletes, setPendingImageDeletes] = useState<UploadedArticleImage[]>([]);
  const [deletingImageUrl, setDeletingImageUrl] = useState<string | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const featuredImageFileInputRef = useRef<HTMLInputElement>(null);
  const fontFileInputRef = useRef<HTMLInputElement>(null);
  const markdownEditorRef = useRef<HTMLTextAreaElement>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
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

  function startNewPost() {
    setPost(emptyPost());
    setEditing(false);
    setShowEditor(true);
    setEditorPreview(false);
    setStructuredEditor(true);
    setImageAlt("");
    setSelectedImage(null);
    setSelectedFeaturedImage(null);
    selectedTextRangeRef.current = null;
    setSelectedTextRange(null);
    if (imageFileInputRef.current) imageFileInputRef.current.value = "";
    if (featuredImageFileInputRef.current) featuredImageFileInputRef.current.value = "";
    setVideoUrl("");
    setVideoTitle("");
    setMessage("");
    setError("");
  }

  function editPost(selected: AdminPost) {
    setPost({ ...selected });
    setEditing(true);
    setShowEditor(true);
    setEditorPreview(false);
    setStructuredEditor(true);
    setImageAlt("");
    setSelectedImage(null);
    setSelectedFeaturedImage(null);
    selectedTextRangeRef.current = null;
    setSelectedTextRange(null);
    if (imageFileInputRef.current) imageFileInputRef.current.value = "";
    if (featuredImageFileInputRef.current) featuredImageFileInputRef.current.value = "";
    setVideoUrl("");
    setVideoTitle("");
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

  function appendToArticle(markdown: string) {
    setPost((current) => ({
      ...current,
      body: `${current.body.trimEnd()}\n\n${markdown}\n`,
    }));
  }

  function rememberTextSelection(textarea: HTMLTextAreaElement) {
    const { selectionStart, selectionEnd } = textarea;
    const range =
      selectionStart < selectionEnd
        ? { start: selectionStart, end: selectionEnd }
        : null;
    selectedTextRangeRef.current = range;
    setSelectedTextRange(range);
  }

  function preserveEditorSelection() {
    const textarea = markdownEditorRef.current;
    if (textarea && textarea.selectionStart < textarea.selectionEnd) {
      rememberTextSelection(textarea);
    }
  }

  function applyTextStyle() {
    const textarea = markdownEditorRef.current;
    if (editorPreview || structuredEditor || !textarea) {
      setError("Switch to Markdown mode to select and style text.");
      return;
    }

    const range =
      selectedTextRangeRef.current ?? selectedTextRange ?? {
        start: textarea.selectionStart,
        end: textarea.selectionEnd,
      };
    const { start: selectionStart, end: selectionEnd } = range;
    if (selectionStart === selectionEnd) {
      setError("Select the text you want to style in the article editor.");
      return;
    }

    const selectedText = post.body.slice(selectionStart, selectionEnd);
    if (!selectedText.trim()) {
      setError("Select some text before applying styles.");
      return;
    }
    if (/\r?\n\s*\r?\n/.test(selectedText)) {
      setError("Apply styles to one paragraph at a time.");
      return;
    }

    const availableFonts = getAvailableUploadedFonts(post.body, uploadedFonts);
    const uploadedFont = availableFonts.find(
      (font) => textFont === `uploaded:${font.id}`,
    );
    const fontValue =
      textFont === "custom"
        ? createCustomFontValue(customFont)
        : textFont === "upload"
          ? null
          : textFont.startsWith("uploaded:")
            ? uploadedFont
              ? textFont
              : null
            : textFont;
    if (!fontValue) {
      setError(
        textFont === "upload"
          ? "Upload a font file before applying it."
          : "Enter a valid custom font name or upload the font file.",
      );
      return;
    }
    if (!Number.isInteger(textSize) || textSize < 8 || textSize > 72) {
      setError("Choose a font size between 8 and 72 pixels.");
      return;
    }

    const escapedText = selectedText
      .replace(/\\/g, "\\\\")
      .replace(/\]/g, "\\]");
    const uploadedFontAttributes = uploadedFont
      ? ` fontUrl="${uploadedFont.url}" fontName="${encodeURIComponent(uploadedFont.name)}"`
      : "";
    const boxAttributes = textBackgroundEnabled
      ? ` background="${textBackgroundColor}" shape="${textBoxShape}"`
      : "";
    const styleAttributes = `font="${fontValue}"${uploadedFontAttributes} size="${textSize}" color="${textColor}" weight="${textWeight}" italic="${textItalic}"${boxAttributes}`;
    const styledText = `:text[${escapedText}]{${styleAttributes}}`;
    const existingDirective = findTextStyleDirectiveRange(
      post.body,
      selectionStart,
      selectionEnd,
    );
    let replaceStart = selectionStart;
    let replaceEnd = selectionEnd;
    let replacement = styledText;

    if (existingDirective) {
      const before = post.body.slice(existingDirective.contentStart, selectionStart);
      const after = post.body.slice(selectionEnd, existingDirective.contentEnd);
      const preservedBefore = before
        ? `:text[${before}]{${existingDirective.attributes}}`
        : "";
      const preservedAfter = after
        ? `:text[${after}]{${existingDirective.attributes}}`
        : "";
      replaceStart = existingDirective.start;
      replaceEnd = existingDirective.end;
      replacement = `${preservedBefore}${styledText}${preservedAfter}`;
    }
    const body =
      post.body.slice(0, replaceStart) +
      replacement +
      post.body.slice(replaceEnd);
    setPost({ ...post, body });
    selectedTextRangeRef.current = null;
    setSelectedTextRange(null);
    setError("");
    setEditorPreview(true);
    setMessage("Formatting applied in Live Preview. Save the article to keep this change.");
  }

  async function uploadFont() {
    if (!selectedFontFile) {
      setError("Choose a font file to upload.");
      return;
    }
    if (!fontName.trim()) {
      setError("Enter a name for this font.");
      return;
    }

    setUploadingFont(true);
    setError("");
    setMessage("");
    try {
      const formData = new FormData();
      formData.set("file", selectedFontFile);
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

      const uploadedFont = { id: result.id, name: fontName.trim(), url: result.url };
      setUploadedFonts((current) =>
        current.some((font) => font.id === uploadedFont.id)
          ? current
          : [...current, uploadedFont],
      );
      setTextFont(`uploaded:${uploadedFont.id}`);
      setSelectedFontFile(null);
      setFontName("");
      if (fontFileInputRef.current) fontFileInputRef.current.value = "";
      setMessage("Font uploaded. Select text and apply it to use the font.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The font could not be uploaded.");
    } finally {
      setUploadingFont(false);
    }
  }

  async function uploadImage() {
    if (!selectedImage) {
      setError("Choose a photo to upload.");
      return;
    }
    if (!imageAlt.trim()) {
      setError("Add a short image description before uploading.");
      return;
    }

    setUploadingImage(true);
    setError("");
    setMessage("");
    try {
      const uploadedImage = await uploadArticleImage(selectedImage);
      const safeAlt = imageAlt
        .trim()
        .replace(/\\/g, "\\\\")
        .replace(/\[/g, "\\[")
        .replace(/\]/g, "\\]");
      appendToArticle(
        `![${safeAlt}](${uploadedImage.url} "dimensions=${uploadedImage.width}x${uploadedImage.height}")`,
      );
      setMessage("Image uploaded and added to your article.");
      setImageAlt("");
      setSelectedImage(null);
      if (imageFileInputRef.current) imageFileInputRef.current.value = "";
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The image could not be uploaded.");
    } finally {
      setUploadingImage(false);
    }
  }

  async function uploadFeaturedImage() {
    if (!selectedFeaturedImage) {
      setError("Choose a featured image to upload.");
      return;
    }
    if (!post.featuredImageAlt?.trim()) {
      setError("Add alt text for the featured image before uploading.");
      return;
    }

    setUploadingFeaturedImage(true);
    setError("");
    setMessage("");
    try {
      const formData = new FormData();
      formData.set("file", selectedFeaturedImage);
      const response = await fetch("/api/admin/media", {
        method: "POST",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "The featured image could not be uploaded.");
      }
      if (typeof result.url !== "string" || !isUploadedArticleImageUrl(result.url)) {
        throw new Error("The featured image upload returned an invalid file path.");
      }

      setPost((current) => ({ ...current, featuredImage: result.url }));
      setSelectedFeaturedImage(null);
      if (featuredImageFileInputRef.current) {
        featuredImageFileInputRef.current.value = "";
      }
      setMessage(
        "Featured image uploaded separately; it has not been inserted into the article content.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The featured image could not be uploaded.",
      );
    } finally {
      setUploadingFeaturedImage(false);
    }
  }

  function insertVideo() {
    if (!getVideoEmbedUrl(videoUrl)) {
      setError("Enter a valid YouTube or Vimeo video URL.");
      return;
    }
    const block = `\`\`\`video\n${JSON.stringify({
      url: videoUrl.trim(),
      ...(videoTitle.trim() ? { title: videoTitle.trim() } : {}),
    }, null, 2)}\n\`\`\``;
    appendToArticle(block);
    setVideoUrl("");
    setVideoTitle("");
    setError("");
    setMessage("Video embed added to your article.");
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
  const selectedStyleText = selectedTextRange
    ? post.body.slice(selectedTextRange.start, selectedTextRange.end).trim()
    : "";
  const previewFontValue =
    textFont === "custom"
      ? createCustomFontValue(customFont) ?? "system"
      : textFont;
  const previewFont = availableUploadedFonts.find(
    (font) => textFont === `uploaded:${font.id}`,
  );
  const textStylePreview: CSSProperties = {
    fontFamily: getArticleFontStack(previewFontValue) ?? undefined,
    fontSize: `${textSize}px`,
    fontWeight: textWeight,
    fontStyle: textItalic ? "italic" : "normal",
    color: textColor,
    fontSynthesis: "weight style",
    ...(textBackgroundEnabled
      ? {
          backgroundColor: textBackgroundColor,
          borderRadius:
            textBoxShape === "pill"
              ? "999px"
              : textBoxShape === "rounded"
                ? "0.55rem"
                : "0",
          padding: "0.12em 0.38em",
        }
      : {}),
  };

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
                    Upload featured image
                    <input
                      ref={featuredImageFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      disabled={uploadingFeaturedImage}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) {
                          setSelectedFeaturedImage(file);
                          setError("");
                        }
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
                    className="kb-chip"
                    disabled={
                      uploadingFeaturedImage ||
                      !selectedFeaturedImage ||
                      !post.featuredImageAlt?.trim()
                    }
                    onClick={() => void uploadFeaturedImage()}
                  >
                    {uploadingFeaturedImage
                      ? "Uploading featured image…"
                      : "Upload featured image"}
                  </button>
                  <span className="media-help">
                    Add featured image alt text above before uploading. JPEG, PNG, WebP,
                    or GIF; max 8 MB. A 1200 × 630 landscape crop is recommended.
                  </span>
                </div>
                {post.featuredImage && (
                  <div className="form-wide featured-image-preview">
                    <img
                      src={post.featuredImage}
                      alt={post.featuredImageAlt ?? ""}
                      width={240}
                      height={126}
                    />
                    <span>Featured image preview — separate from article content.</span>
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
                  <button
                    type="button"
                    className={`editor-mode-btn${templateGuideOpen ? " is-active" : ""}`}
                    aria-expanded={templateGuideOpen}
                    aria-controls="blog-post-template-guide"
                    onClick={() => setTemplateGuideOpen((open) => !open)}
                  >
                    {templateGuideOpen ? "Hide template guide" : "15-element template"}
                  </button>
                </div>
                <div
                  className={`editor-toolbar-group text-style-controls${structuredEditor ? " is-hidden" : ""}`}
                  onMouseDownCapture={preserveEditorSelection}
                >
                  <label className="media-input-label">
                    Font face
                    <select
                      value={textFont}
                      onChange={(event) => setTextFont(event.target.value)}
                    >
                      {ARTICLE_FONT_FAMILIES.map((font) => (
                        <option key={font.value} value={font.value}>
                          {font.label}
                        </option>
                      ))}
                      {availableUploadedFonts.map((font) => (
                        <option key={font.id} value={`uploaded:${font.id}`}>
                          {font.name} (uploaded)
                        </option>
                      ))}
                      <option value="custom">Use an installed font…</option>
                      <option value="upload">Upload a font file…</option>
                    </select>
                  </label>
                  {textFont === "custom" && (
                    <label className="media-input-label">
                      Installed font name
                      <input
                        value={customFont}
                        maxLength={50}
                        placeholder="e.g. Aptos (readers need it installed)"
                        onChange={(event) => setCustomFont(event.target.value)}
                      />
                    </label>
                  )}
                  {textFont === "upload" && (
                    <>
                      <label className="media-input-label">
                        Font name
                        <input
                          value={fontName}
                          maxLength={60}
                          placeholder="e.g. My Brand Font"
                          onChange={(event) => setFontName(event.target.value)}
                        />
                      </label>
                      <label className="media-input-label">
                        Choose font file
                        <input
                          ref={fontFileInputRef}
                          type="file"
                          accept=".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf"
                          disabled={uploadingFont}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) {
                              setSelectedFontFile(file);
                              setError("");
                            }
                          }}
                        />
                      </label>
                      <span className="media-help">WOFF2, WOFF, TTF, or OTF; max 8 MB</span>
                      {selectedFontFile && (
                        <span className="media-help">{selectedFontFile.name}</span>
                      )}
                      <button
                        type="button"
                        className="kb-chip"
                        disabled={uploadingFont || !fontName.trim() || !selectedFontFile}
                        onClick={() => void uploadFont()}
                      >
                        {uploadingFont ? "Uploading font…" : "Upload font"}
                      </button>
                    </>
                  )}
                  <label className="media-input-label">
                    Size (px)
                    <input
                      type="number"
                      min={8}
                      max={72}
                      value={textSize}
                      onChange={(event) => setTextSize(Number(event.target.value))}
                    />
                  </label>
                  <label className="media-input-label">
                    Weight
                    <select
                      value={textWeight}
                      onChange={(event) => setTextWeight(Number(event.target.value))}
                    >
                      <option value={100}>Thin (100)</option>
                      <option value={200}>Extra-light (200)</option>
                      <option value={300}>Light (300)</option>
                      <option value={400}>Normal (400)</option>
                      <option value={500}>Medium (500)</option>
                      <option value={600}>Semi-bold (600)</option>
                      <option value={700}>Bold (700)</option>
                      <option value={800}>Extra-bold (800)</option>
                      <option value={900}>Black (900)</option>
                    </select>
                  </label>
                  <label className="media-input-label">
                    Text color
                    <input
                      type="color"
                      value={textColor}
                      onChange={(event) => setTextColor(event.target.value)}
                    />
                  </label>
                  <label className="media-italic-toggle">
                    <input
                      type="checkbox"
                      checked={textItalic}
                      onChange={(event) => setTextItalic(event.target.checked)}
                    />
                    Italic
                  </label>
                  <label className="media-italic-toggle">
                    <input
                      type="checkbox"
                      checked={textBackgroundEnabled}
                      onChange={(event) =>
                        setTextBackgroundEnabled(event.target.checked)
                      }
                    />
                    Background box
                  </label>
                  {textBackgroundEnabled && (
                    <>
                      <label className="media-input-label">
                        Background color
                        <input
                          type="color"
                          value={textBackgroundColor}
                          onChange={(event) =>
                            setTextBackgroundColor(event.target.value)
                          }
                        />
                      </label>
                      <label className="media-input-label">
                        Box shape
                        <select
                          value={textBoxShape}
                          onChange={(event) =>
                            setTextBoxShape(event.target.value as TextBoxShape)
                          }
                        >
                          <option value="rounded">Rounded</option>
                          <option value="square">Square</option>
                          <option value="pill">Pill</option>
                        </select>
                      </label>
                    </>
                  )}
                  <button
                    type="button"
                    className="kb-chip"
                    disabled={editorPreview || structuredEditor}
                    onClick={applyTextStyle}
                  >
                    Apply / update selection
                  </button>
                  <span className="media-help">
                    Select text in Markdown mode. Select styled text again to update it.
                  </span>
                  {previewFont && (
                    <style>
                      {`@font-face{font-family:"article-font-${previewFont.id}";src:url("${previewFont.url}");font-weight:400;font-display:swap;}`}
                    </style>
                  )}
                  <div className="text-style-preview" aria-live="polite">
                    <div className="text-style-preview-heading">
                      <div>
                        <strong>Live style preview</strong>
                        <span>Change the controls to compare options before applying.</span>
                      </div>
                      <span className="text-style-preview-size">{textSize}px</span>
                    </div>
                    <div className="text-style-preview-swatch">
                      <span style={textStylePreview}>
                        {selectedStyleText ||
                          "Select a phrase in Markdown mode to preview your formatting."}
                      </span>
                    </div>
                  </div>
                </div>
                {!structuredEditor && (
                  <>
                    <div className="editor-toolbar-group">
                      <label className="media-input-label">
                        Image description (required)
                        <input
                          value={imageAlt}
                          maxLength={200}
                          placeholder="Describe the image"
                          onChange={(event) => setImageAlt(event.target.value)}
                        />
                      </label>
                      <label className="media-input-label media-file-label">
                        Choose photo
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/gif"
                          ref={imageFileInputRef}
                          disabled={uploadingImage}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) {
                              setSelectedImage(file);
                              setError("");
                            }
                          }}
                        />
                      </label>
                      {selectedImage && (
                        <span className="media-help">Selected: {selectedImage.name}</span>
                      )}
                      <button
                        type="button"
                        className="kb-chip"
                        disabled={uploadingImage || !selectedImage || !imageAlt.trim()}
                        onClick={() => void uploadImage()}
                      >
                        {uploadingImage ? "Uploading…" : "Upload & insert photo"}
                      </button>
                      <span className="media-help">
                        Choose a photo and add its description, then upload it into the article.
                      </span>
                      <span className="media-help">JPEG, PNG, WebP, or GIF; max 8 MB</span>
                    </div>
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
                                src={image.url}
                                alt={image.alt}
                                width={42}
                                height={42}
                                loading="lazy"
                                decoding="async"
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
                    <div className="editor-toolbar-group">
                      <label className="media-input-label">
                        YouTube or Vimeo URL
                        <input
                          type="url"
                          value={videoUrl}
                          placeholder="https://youtu.be/…"
                          onChange={(event) => setVideoUrl(event.target.value)}
                        />
                      </label>
                      <label className="media-input-label">
                        Video title (optional)
                        <input
                          value={videoTitle}
                          maxLength={160}
                          placeholder="Describe the video"
                          onChange={(event) => setVideoTitle(event.target.value)}
                        />
                      </label>
                      <button
                        type="button"
                        className="kb-chip"
                        disabled={!videoUrl.trim()}
                        onClick={insertVideo}
                      >
                        + Embed video
                      </button>
                    </div>
                  </>
                )}
                <div className="editor-toolbar-group">
                  <button
                    type="button"
                    className="kb-chip"
                    onClick={() =>
                      setPost({ ...post, body: `${post.body}\n\n${INFOGRAPHIC_SNIPPETS.callout}` })
                    }
                  >
                    + Callout
                  </button>
                </div>
              </div>
              {templateGuideOpen && (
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
              <InfographicEditor
                body={post.body}
                format={post.format ?? "guide"}
                onBodyChange={(body) => setPost((current) => ({ ...current, body }))}
              />
              {editorPreview ? (
                <div className="editor-preview post-content">
                  <ArticleMarkdown content={post.body} />
                </div>
              ) : structuredEditor ? (
                <StructuredArticleEditor
                  body={post.body}
                  onBodyChange={(body) =>
                    setPost((current) => ({ ...current, body }))
                  }
                />
              ) : (
                <label className="markdown-label">
                  Markdown source <span>Advanced editing for Markdown, photos, YouTube/Vimeo embeds, callouts, and infographics.</span>
                  <textarea
                    className="markdown-editor"
                    ref={markdownEditorRef}
                    required
                    value={post.body}
                    onSelect={(event) => rememberTextSelection(event.currentTarget)}
                    onKeyUp={(event) => rememberTextSelection(event.currentTarget)}
                    onMouseUp={(event) => rememberTextSelection(event.currentTarget)}
                    onBlur={(event) => {
                      if (event.currentTarget.selectionStart < event.currentTarget.selectionEnd) {
                        rememberTextSelection(event.currentTarget);
                      }
                    }}
                    onChange={(event) => {
                      setPost({ ...post, body: event.target.value });
                      selectedTextRangeRef.current = null;
                      setSelectedTextRange(null);
                    }}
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
