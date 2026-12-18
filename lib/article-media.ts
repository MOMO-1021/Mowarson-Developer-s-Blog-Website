export interface UploadedArticleImage {
  url: string;
  width: number;
  height: number;
}

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/x-png",
  "image/webp",
  "image/gif",
]);
const SUPPORTED_IMAGE_EXTENSIONS = /\.(?:jpe?g|png|webp|gif)$/i;

export function isUploadedArticleImageUrl(url: string): boolean {
  return /^\/blog-media\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|gif)$/.test(
    url,
  );
}

export function getAdminMediaFallbackUrl(url: string): string | null {
  return isUploadedArticleImageUrl(url)
    ? `/api/admin/media?url=${encodeURIComponent(url)}`
    : null;
}

export function validateArticleImageFile(file: File): string | null {
  if (file.size === 0) {
    return "The selected image file is empty.";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Images must be 8 MB or smaller.";
  }
  const normalizedType = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalizedType && normalizedType !== "application/octet-stream") {
    if (!SUPPORTED_IMAGE_TYPES.has(normalizedType)) {
      return "Choose a JPEG, PNG, WebP, or GIF image.";
    }
    return null;
  }
  if (!SUPPORTED_IMAGE_EXTENSIONS.test(file.name)) {
    return "Choose a JPEG, PNG, WebP, or GIF image.";
  }
  return null;
}

export async function postArticleImageFile(file: File): Promise<string> {
  const validationError = validateArticleImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const formData = new FormData();
  formData.set("file", file);
  const response = await fetch("/api/admin/media", {
    method: "POST",
    body: formData,
  });

  let result: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      result = await response.json();
    } catch {
      result = null;
    }
  }

  if (!response.ok) {
    if (response.status === 413) {
      throw new Error(
        "The image is too large for the server upload limit. Try compressing it under 4.5 MB.",
      );
    }
    const message =
      result &&
      typeof result === "object" &&
      "error" in result &&
      typeof result.error === "string"
        ? result.error
        : `The image could not be uploaded (HTTP ${response.status}).`;
    throw new Error(message);
  }

  if (
    !result ||
    typeof result !== "object" ||
    !("url" in result) ||
    typeof result.url !== "string" ||
    !isUploadedArticleImageUrl(result.url)
  ) {
    throw new Error("The image upload returned an invalid file path.");
  }

  return result.url;
}

export async function uploadArticleImage(file: File): Promise<UploadedArticleImage> {
  const validationError = validateArticleImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;
  bitmap.close();

  const url = await postArticleImageFile(file);
  return { url, width, height };
}

export function getVideoEmbedUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.username || url.password) return null;

  const host = url.hostname.toLowerCase();
  if (
    host === "youtu.be" ||
    host === "youtube.com" ||
    host === "www.youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtube-nocookie.com" ||
    host === "www.youtube-nocookie.com"
  ) {
    const id =
      host === "youtu.be"
        ? url.pathname.split("/").filter(Boolean)[0]
        : url.searchParams.get("v") ??
          url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)/)?.[1];
    return id && /^[\w-]{11}$/.test(id)
      ? `https://www.youtube-nocookie.com/embed/${id}`
      : null;
  }

  if (host === "vimeo.com" || host === "www.vimeo.com" || host === "player.vimeo.com") {
    const id = url.pathname.match(/\/(?:video\/)?(\d+)\/?$/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : null;
  }

  return null;
}

/**
 * Extracts unique Markdown image URLs from article content (excluding fenced code blocks).
 */
export function extractMarkdownImageUrls(markdown: string): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const lines = markdown.split(/\r?\n/);
  let inCodeFence = false;

  for (const line of lines) {
    if (/^ {0,3}```/.test(line)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    const matches = line.matchAll(/!\[[^\]]*\]\((\S+?)(?:\s+"(?:\\.|[^"\\])*")?\)/g);
    for (const match of matches) {
      const url = match[1];
      if (!url || seen.has(url)) continue;
      seen.add(url);
      urls.push(url);
    }
  }

  return urls;
}
