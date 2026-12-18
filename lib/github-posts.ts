import "server-only";
import { randomUUID } from "node:crypto";
import matter from "gray-matter";
import {
  parsePost,
  postCategories,
  postFormats,
  type BlogPost,
  type PostCategory,
  type PostFormat,
} from "@/lib/posts";
import {
  parseGlossaryTerm,
  type GlossaryTerm,
  type GlossaryTermInput,
} from "@/lib/glossary";
import { getUnfilledBlogPostPrompts } from "@/lib/blog-post-template";

interface GitHubFile {
  name: string;
  path: string;
  type: string;
  content?: string;
  sha?: string;
}

export interface PostInput {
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

class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function config() {
  const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, GITHUB_BRANCH } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO || !GITHUB_BRANCH) {
    throw new Error(
      "GitHub publishing is not configured. Set GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, and GITHUB_BRANCH.",
    );
  }
  return { token: GITHUB_TOKEN, owner: GITHUB_OWNER, repo: GITHUB_REPO, branch: GITHUB_BRANCH };
}

function apiUrl(filePath: string) {
  const { owner, repo } = config();
  const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
  return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;
}

async function requestGitHub(
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const { token } = config();
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...init.headers,
    },
  });
  if (!response.ok && response.status !== 404) {
    throw new GitHubError(
      `GitHub could not complete the request (HTTP ${response.status}). Check the repository and token permissions.`,
      response.status,
    );
  }
  return response;
}

function decodeFile(file: GitHubFile): string {
  if (typeof file.content !== "string") {
    throw new Error(`GitHub did not return content for ${file.path}.`);
  }
  return Buffer.from(file.content, "base64").toString("utf8");
}

export async function listRepositoryPosts(): Promise<BlogPost[]> {
  const { branch } = config();
  const response = await requestGitHub(
    `${apiUrl("content/posts")}?ref=${encodeURIComponent(branch)}`,
  );
  if (response.status === 404) {
    throw new GitHubError(
      "GitHub could not find the posts folder. Verify the configured repository and that the content/posts folder has been pushed.",
      404,
    );
  }
  const files = (await response.json()) as GitHubFile[];
  if (!Array.isArray(files)) {
    throw new Error("GitHub returned an unexpected post-list response.");
  }
  const posts = await Promise.all(
    files
      .filter((file) => file.type === "file" && file.name.endsWith(".md"))
      .map(async (file) => {
        const fileResponse = await requestGitHub(
          `${apiUrl(file.path)}?ref=${encodeURIComponent(branch)}`,
        );
        if (!fileResponse.ok) {
          throw new GitHubError(`Could not read ${file.path} from GitHub.`, fileResponse.status);
        }
        const contents = (await fileResponse.json()) as GitHubFile;
        return parsePost(decodeFile(contents), file.name.slice(0, -3));
      }),
  );
  return posts.sort((left, right) => right.date.localeCompare(left.date));
}

export function validatePostInput(value: unknown): PostInput {
  if (!value || typeof value !== "object") {
    throw new Error("Post data is required.");
  }
  const post = value as Record<string, unknown>;
  if (
    typeof post.slug !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug) ||
    post.slug.length > 80
  ) {
    throw new Error("Use a short lowercase slug with letters, numbers, and hyphens.");
  }
  if (typeof post.title !== "string" || !post.title.trim() || post.title.length > 65) {
    throw new Error("Enter a title between 1 and 65 characters.");
  }
  if (
    typeof post.excerpt !== "string" ||
    !post.excerpt.trim() ||
    post.excerpt.length > 300
  ) {
    throw new Error("Enter an article summary between 1 and 300 characters.");
  }
  for (const field of ["metaTitle", "metaDescription", "featuredImage", "featuredImageAlt"]) {
    if (post[field] !== undefined && typeof post[field] !== "string") {
      throw new Error(`${field} must be a string.`);
    }
  }
  const metaTitle =
    typeof post.metaTitle === "string" ? post.metaTitle.trim() : "";
  if (metaTitle.length > 60) {
    throw new Error("Keep the meta title at 60 characters or fewer.");
  }
  const metaDescription =
    typeof post.metaDescription === "string" ? post.metaDescription.trim() : "";
  if (metaDescription.length > 155) {
    throw new Error("Keep the meta description at 155 characters or fewer.");
  }
  const featuredImage =
    typeof post.featuredImage === "string" ? post.featuredImage.trim() : "";
  const featuredImageAlt =
    typeof post.featuredImageAlt === "string" ? post.featuredImageAlt.trim() : "";
  if (featuredImage.length > 2048) {
    throw new Error("The featured image URL must be 2,048 characters or fewer.");
  }
  if (
    featuredImage &&
    !(
      (featuredImage.startsWith("/") && !featuredImage.startsWith("//")) ||
      (/^https:\/\//i.test(featuredImage) && URL.canParse(featuredImage))
    )
  ) {
    throw new Error("Use a site-relative path or a valid HTTPS URL for the featured image.");
  }
  if (featuredImageAlt.length > 125) {
    throw new Error("Keep featured image alt text at 125 characters or fewer.");
  }
  if (
    typeof post.category !== "string" ||
    !postCategories.includes(post.category as PostCategory)
  ) {
    throw new Error("Choose a valid article category.");
  }
  if (typeof post.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(post.date)) {
    throw new Error("Enter a publication date in YYYY-MM-DD format.");
  }
  const date = new Date(`${post.date}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== post.date) {
    throw new Error("Enter a valid publication date.");
  }
  const readingTime = Number(post.readingTime);
  if (!Number.isInteger(readingTime) || readingTime < 1 || readingTime > 120) {
    throw new Error("Reading time must be between 1 and 120 minutes.");
  }
  if (typeof post.draft !== "boolean") {
    throw new Error("Choose whether the article is a draft or published.");
  }
  if (!post.draft && Boolean(featuredImage) !== Boolean(featuredImageAlt)) {
    throw new Error("Add both a featured image and its alt text, or leave both empty.");
  }
  if (!post.draft && typeof post.body === "string") {
    const prompts = getUnfilledBlogPostPrompts(post.body);
    if (prompts.length) {
      throw new Error(
        `Replace the remaining writing prompts before publishing (${prompts.length} left).`,
      );
    }
  }
  if (typeof post.body !== "string" || !post.body.trim() || post.body.length > 200_000) {
    throw new Error("Article content is required and must be under 200,000 characters.");
  }
  const format =
    typeof post.format === "string" &&
    (postFormats as readonly string[]).includes(post.format)
      ? (post.format as PostFormat)
      : undefined;
  const postCode =
    typeof post.postCode === "string" && post.postCode.trim()
      ? post.postCode.trim().toUpperCase().slice(0, 20)
      : undefined;
  const series =
    typeof post.series === "string" && post.series.trim()
      ? post.series.trim().slice(0, 80)
      : undefined;
  const seriesOrder =
    post.seriesOrder !== undefined &&
    post.seriesOrder !== "" &&
    Number.isInteger(Number(post.seriesOrder)) &&
    Number(post.seriesOrder) > 0
      ? Number(post.seriesOrder)
      : undefined;

  return {
    slug: post.slug,
    title: post.title.trim(),
    excerpt: post.excerpt.trim(),
    ...(metaTitle ? { metaTitle } : {}),
    ...(metaDescription ? { metaDescription } : {}),
    ...(featuredImage ? { featuredImage } : {}),
    ...(featuredImageAlt ? { featuredImageAlt } : {}),
    category: post.category as PostCategory,
    ...(format ? { format } : {}),
    ...(postCode ? { postCode } : {}),
    ...(series ? { series } : {}),
    ...(seriesOrder ? { seriesOrder } : {}),
    date: post.date,
    readingTime,
    draft: post.draft,
    body: post.body.trim(),
  };
}

export async function saveRepositoryPost(
  post: PostInput,
  update: boolean,
): Promise<void> {
  const { branch } = config();
  const filePath = `content/posts/${post.slug}.md`;
  const fileUrl = `${apiUrl(filePath)}?ref=${encodeURIComponent(branch)}`;
  const existingResponse = await requestGitHub(fileUrl);
  let sha: string | undefined;

  if (update) {
    if (existingResponse.status === 404) {
      throw new GitHubError("That article no longer exists in the repository.", 404);
    }
    const existing = (await existingResponse.json()) as GitHubFile;
    sha = existing.sha;
    if (!sha) {
      throw new Error("GitHub did not return the existing article's file hash.");
    }
  } else if (existingResponse.status !== 404) {
    throw new GitHubError("That article slug is already in use.", 409);
  }

  const frontmatter: Record<string, unknown> = {
    title: post.title,
    excerpt: post.excerpt,
    category: post.category,
    date: post.date,
    readingTime: post.readingTime,
    draft: post.draft,
  };
  if (post.metaTitle) frontmatter.metaTitle = post.metaTitle;
  if (post.metaDescription) frontmatter.metaDescription = post.metaDescription;
  if (post.featuredImage) frontmatter.featuredImage = post.featuredImage;
  if (post.featuredImageAlt) frontmatter.featuredImageAlt = post.featuredImageAlt;
  if (post.format) frontmatter.format = post.format;
  if (post.postCode) frontmatter.postCode = post.postCode;
  if (post.series) frontmatter.series = post.series;
  if (post.seriesOrder) frontmatter.seriesOrder = post.seriesOrder;

  const source = matter.stringify(post.body, frontmatter);
  const payload = {
    message: `${post.draft ? "Save draft" : "Publish"}: ${post.title}`,
    content: Buffer.from(source, "utf8").toString("base64"),
    branch,
    ...(sha ? { sha } : {}),
  };
  const response = await requestGitHub(apiUrl(filePath), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new GitHubError("GitHub rejected the article update.", response.status);
  }
}

async function readGitHubErrorMessage(response: Response): Promise<string | null> {
  try {
    const payload = (await response.json()) as { message?: unknown };
    if (typeof payload?.message === "string" && payload.message.trim()) {
      return payload.message.trim();
    }
  } catch {
    // Ignore non-JSON error bodies from GitHub.
  }
  return null;
}

type SupportedImageMime = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

const IMAGE_MIME_EXTENSIONS: Record<SupportedImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const EXTENSION_IMAGE_MIMES: Record<string, SupportedImageMime> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

function detectImageMimeFromBytes(bytes: Buffer): SupportedImageMime | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    )
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  if (
    bytes.toString("ascii", 0, 6) === "GIF87a" ||
    bytes.toString("ascii", 0, 6) === "GIF89a"
  ) {
    return "image/gif";
  }
  return null;
}

function normalizeImageMime(contentType: string): SupportedImageMime | "unknown" | null {
  const normalized = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!normalized || normalized === "application/octet-stream") {
    return "unknown";
  }
  if (normalized === "image/jpeg" || normalized === "image/jpg" || normalized === "image/pjpeg") {
    return "image/jpeg";
  }
  if (normalized === "image/png" || normalized === "image/x-png") {
    return "image/png";
  }
  if (normalized === "image/webp") {
    return "image/webp";
  }
  if (normalized === "image/gif") {
    return "image/gif";
  }
  return null;
}

export async function uploadRepositoryImage(contentType: string, bytes: Buffer): Promise<string> {
  if (bytes.length > 8 * 1024 * 1024) {
    throw new GitHubError("Images must be 8 MB or smaller.", 400);
  }

  const declaredMime = normalizeImageMime(contentType);
  if (declaredMime === null) {
    throw new GitHubError("Choose a JPEG, PNG, WebP, or GIF image.", 400);
  }

  const detectedMime = detectImageMimeFromBytes(bytes);
  if (!detectedMime) {
    throw new GitHubError("The selected file is not a valid JPEG, PNG, WebP, or GIF image.", 400);
  }

  if (declaredMime !== "unknown" && declaredMime !== detectedMime) {
    throw new GitHubError("The selected file does not match its image format.", 400);
  }

  const extension = IMAGE_MIME_EXTENSIONS[detectedMime];
  const filePath = `public/blog-media/${randomUUID()}.${extension}`;
  const response = await requestGitHub(apiUrl(filePath), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Add article image",
      content: bytes.toString("base64"),
      branch: config().branch,
    }),
  });
  if (!response.ok) {
    const details = await readGitHubErrorMessage(response);
    throw new GitHubError(
      details
        ? `GitHub could not save the article image: ${details}`
        : "GitHub could not save the article image.",
      response.status,
    );
  }

  return `/${filePath.replace(/^public\//, "")}`;
}

export async function readRepositoryImage(
  publicUrl: string,
): Promise<{ bytes: Buffer; contentType: SupportedImageMime } | null> {
  const match = publicUrl.match(
    /^\/blog-media\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp|gif)$/,
  );
  if (!match) {
    throw new GitHubError("The uploaded image path is invalid.", 400);
  }

  const { branch } = config();
  const filePath = `public${publicUrl}`;
  const response = await requestGitHub(
    `${apiUrl(filePath)}?ref=${encodeURIComponent(branch)}`,
    {
      headers: {
        Accept: "application/vnd.github.raw+json",
      },
    },
  );
  if (response.status === 404) {
    return null;
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  const contentType = EXTENSION_IMAGE_MIMES[match[2]] ?? "image/png";
  return { bytes, contentType };
}

export async function uploadRepositoryFont(
  bytes: Buffer,
): Promise<{ id: string; url: string }> {
  if (bytes.length > 8 * 1024 * 1024) {
    throw new GitHubError("Font files must be 8 MB or smaller.", 400);
  }

  const signature = bytes.toString("ascii", 0, 4);
  const extension =
    signature === "wOF2"
      ? "woff2"
      : signature === "wOFF"
        ? "woff"
        : signature === "OTTO"
          ? "otf"
          : signature === "true" ||
              (bytes.length >= 4 &&
                bytes[0] === 0 &&
                bytes[1] === 1 &&
                bytes[2] === 0 &&
                bytes[3] === 0)
            ? "ttf"
            : null;
  if (!extension) {
    throw new GitHubError("Choose a valid WOFF2, WOFF, TTF, or OTF font file.", 400);
  }

  const id = randomUUID();
  const filePath = `public/article-fonts/${id}.${extension}`;
  const response = await requestGitHub(apiUrl(filePath), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Add custom article font",
      content: bytes.toString("base64"),
      branch: config().branch,
    }),
  });
  if (!response.ok) {
    throw new GitHubError("GitHub could not save the custom font.", response.status);
  }

  return { id, url: `/${filePath.replace(/^public\//, "")}` };
}

export async function deleteRepositoryImage(publicUrl: string): Promise<void> {
  const match = publicUrl.match(
    /^\/blog-media\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp|gif)$/,
  );
  if (!match) {
    throw new GitHubError("The uploaded image path is invalid.", 400);
  }

  const { branch } = config();
  const filePath = `public${publicUrl}`;
  const fileUrl = `${apiUrl(filePath)}?ref=${encodeURIComponent(branch)}`;
  const fileResponse = await requestGitHub(fileUrl);
  if (fileResponse.status === 404) {
    return;
  }

  const file = (await fileResponse.json()) as GitHubFile;
  if (!file.sha) {
    throw new Error("GitHub did not return the image's file hash.");
  }

  const response = await requestGitHub(apiUrl(filePath), {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Delete article image",
      sha: file.sha,
      branch,
    }),
  });
  if (!response.ok) {
    throw new GitHubError("GitHub rejected the image deletion.", response.status);
  }
}

export async function deleteRepositoryPost(slug: string): Promise<void> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    throw new Error("The article slug is invalid.");
  }

  const { branch } = config();
  const filePath = `content/posts/${slug}.md`;
  const fileUrl = `${apiUrl(filePath)}?ref=${encodeURIComponent(branch)}`;
  const fileResponse = await requestGitHub(fileUrl);
  if (fileResponse.status === 404) {
    throw new GitHubError("That article no longer exists in the repository.", 404);
  }

  const file = (await fileResponse.json()) as GitHubFile;
  if (!file.sha) {
    throw new Error("GitHub did not return the article's file hash.");
  }

  const response = await requestGitHub(apiUrl(filePath), {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `Delete blog post: ${slug}`,
      sha: file.sha,
      branch,
    }),
  });
  if (!response.ok) {
    throw new GitHubError("GitHub rejected the article deletion.", response.status);
  }
}

export async function listRepositoryGlossaryTerms(): Promise<GlossaryTerm[]> {
  const { branch } = config();
  const response = await requestGitHub(
    `${apiUrl("content/glossary")}?ref=${encodeURIComponent(branch)}`,
  );
  if (response.status === 404) {
    return [];
  }

  const files = (await response.json()) as GitHubFile[];
  if (!Array.isArray(files)) {
    throw new Error("GitHub returned an unexpected glossary-list response.");
  }
  const terms = await Promise.all(
    files
      .filter((file) => file.type === "file" && file.name.endsWith(".md"))
      .map(async (file) => {
        const fileResponse = await requestGitHub(
          `${apiUrl(file.path)}?ref=${encodeURIComponent(branch)}`,
        );
        if (!fileResponse.ok) {
          throw new GitHubError(`Could not read ${file.path} from GitHub.`, fileResponse.status);
        }
        const contents = (await fileResponse.json()) as GitHubFile;
        return parseGlossaryTerm(decodeFile(contents), file.name.slice(0, -3));
      }),
  );
  return terms.sort((left, right) =>
    left.term.localeCompare(right.term, "en", { sensitivity: "base" }),
  );
}

export function validateGlossaryTermInput(value: unknown): GlossaryTermInput {
  if (!value || typeof value !== "object") {
    throw new Error("Glossary term data is required.");
  }
  const entry = value as Record<string, unknown>;
  if (
    typeof entry.slug !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.slug) ||
    entry.slug.length > 80
  ) {
    throw new Error("Use a short lowercase slug with letters, numbers, and hyphens.");
  }
  if (typeof entry.term !== "string" || !entry.term.trim() || entry.term.trim().length > 100) {
    throw new Error("Enter a term between 1 and 100 characters.");
  }
  if (
    typeof entry.description !== "string" ||
    !entry.description.trim() ||
    entry.description.trim().length > 300
  ) {
    throw new Error("Enter a short definition between 1 and 300 characters.");
  }
  if (
    typeof entry.body !== "string" ||
    !entry.body.trim() ||
    entry.body.length > 50_000
  ) {
    throw new Error("A full definition is required and must be under 50,000 characters.");
  }
  if (typeof entry.draft !== "boolean") {
    throw new Error("Choose whether the glossary term is a draft.");
  }

  return {
    slug: entry.slug,
    term: entry.term.trim(),
    description: entry.description.trim(),
    updated: new Date().toISOString().slice(0, 10),
    draft: entry.draft,
    body: entry.body.trim(),
  };
}

export async function saveRepositoryGlossaryTerm(
  term: GlossaryTermInput,
  update: boolean,
): Promise<void> {
  const { branch } = config();
  const filePath = `content/glossary/${term.slug}.md`;
  const fileUrl = `${apiUrl(filePath)}?ref=${encodeURIComponent(branch)}`;
  const existingResponse = await requestGitHub(fileUrl);
  let sha: string | undefined;

  if (update) {
    if (existingResponse.status === 404) {
      throw new GitHubError("That glossary term no longer exists in the repository.", 404);
    }
    const existing = (await existingResponse.json()) as GitHubFile;
    sha = existing.sha;
    if (!sha) {
      throw new Error("GitHub did not return the existing glossary term's file hash.");
    }
  } else if (existingResponse.status !== 404) {
    throw new GitHubError("That glossary term slug is already in use.", 409);
  }

  const source = matter.stringify(term.body, {
    term: term.term,
    description: term.description,
    updated: term.updated,
    draft: term.draft,
  });
  const response = await requestGitHub(apiUrl(filePath), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `${term.draft ? "Save glossary draft" : "Publish glossary term"}: ${term.term}`,
      content: Buffer.from(source, "utf8").toString("base64"),
      branch,
      ...(sha ? { sha } : {}),
    }),
  });
  if (!response.ok) {
    throw new GitHubError("GitHub rejected the glossary term update.", response.status);
  }
}

export async function deleteRepositoryGlossaryTerm(slug: string): Promise<void> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    throw new Error("The glossary term slug is invalid.");
  }

  const { branch } = config();
  const filePath = `content/glossary/${slug}.md`;
  const fileUrl = `${apiUrl(filePath)}?ref=${encodeURIComponent(branch)}`;
  const fileResponse = await requestGitHub(fileUrl);
  if (fileResponse.status === 404) {
    throw new GitHubError("That glossary term no longer exists in the repository.", 404);
  }

  const file = (await fileResponse.json()) as GitHubFile;
  if (!file.sha) {
    throw new Error("GitHub did not return the glossary term's file hash.");
  }

  const response = await requestGitHub(apiUrl(filePath), {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: `Delete glossary term: ${slug}`,
      sha: file.sha,
      branch,
    }),
  });
  if (!response.ok) {
    throw new GitHubError("GitHub rejected the glossary term deletion.", response.status);
  }
}
