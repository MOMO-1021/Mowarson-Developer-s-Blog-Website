import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { extractArticleText } from "./article-markdown-text";
import {
  headingToId,
  normalizePostCategory,
  postFormats,
  type PostCategory,
  type PostFormat,
  type TocHeading,
} from "./blog-taxonomy";

export {
  CATEGORY_META,
  FORMAT_LABELS,
  headingToId,
  postCategories,
  postFormats,
  normalizePostCategory,
  type PostCategory,
  type PostFormat,
  type TocHeading,
} from "./blog-taxonomy";

export function extractHeadings(markdown: string): TocHeading[] {
  const headings: TocHeading[] = [];
  const lines = markdown.split(/\r?\n/);
  let inCodeFence = false;

  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;
    const match = line.match(/^(#{2,3})\s+(.+)$/);
    if (!match) continue;
    const level = match[1].length as 2 | 3;
    const text = extractArticleText(match[2]);
    const id = headingToId(text);
    if (text && id) {
      headings.push({ id, text, level });
    }
  }
  return headings;
}

export interface BlogPost {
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

const postsDirectory = path.join(process.cwd(), "content", "posts");

export function parsePost(source: string, slug: string): BlogPost {
  const { data, content } = matter(source);
  const category = normalizePostCategory(data.category);
  if (
    typeof data.title !== "string" ||
    typeof data.excerpt !== "string" ||
    !category ||
    typeof data.date !== "string"
  ) {
    throw new Error(`Post "${slug}" has missing or invalid frontmatter.`);
  }

  const readingTime = Number(data.readingTime);
  if (!Number.isInteger(readingTime) || readingTime < 1) {
    throw new Error(`Post "${slug}" must have a positive readingTime value.`);
  }

  const format =
    typeof data.format === "string" &&
    (postFormats as readonly string[]).includes(data.format)
      ? (data.format as PostFormat)
      : undefined;

  const postCode =
    typeof data.postCode === "string" && data.postCode.trim()
      ? data.postCode.trim().toUpperCase()
      : undefined;

  const series =
    typeof data.series === "string" && data.series.trim()
      ? data.series.trim()
      : undefined;

  const seriesOrder =
    data.seriesOrder !== undefined && Number.isInteger(Number(data.seriesOrder))
      ? Number(data.seriesOrder)
      : undefined;

  return {
    slug,
    title: data.title,
    excerpt: data.excerpt,
    ...(typeof data.metaTitle === "string" && data.metaTitle.trim()
      ? { metaTitle: data.metaTitle.trim() }
      : {}),
    ...(typeof data.metaDescription === "string" && data.metaDescription.trim()
      ? { metaDescription: data.metaDescription.trim() }
      : {}),
    ...(typeof data.featuredImage === "string" && data.featuredImage.trim()
      ? { featuredImage: data.featuredImage.trim() }
      : {}),
    ...(typeof data.featuredImageAlt === "string" && data.featuredImageAlt.trim()
      ? { featuredImageAlt: data.featuredImageAlt.trim() }
      : {}),
    category,
    format,
    postCode,
    series,
    seriesOrder,
    date: data.date,
    readingTime,
    draft: data.draft === true,
    body: content.trim(),
  };
}

export async function getPublishedPosts(): Promise<BlogPost[]> {
  let filenames: string[];
  try {
    filenames = await readdir(postsDirectory);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }

  const posts = await Promise.all(
    filenames
      .filter((filename) => filename.endsWith(".md"))
      .map(async (filename) => {
        const slug = filename.slice(0, -3);
        const source = await readFile(path.join(postsDirectory, filename), "utf8");
        return parsePost(source, slug);
      }),
  );

  return posts
    .filter((post) => !post.draft)
    .sort((left, right) => right.date.localeCompare(left.date));
}

export async function getPublishedPost(slug: string): Promise<BlogPost | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return null;
  }

  try {
    const source = await readFile(path.join(postsDirectory, `${slug}.md`), "utf8");
    const post = parsePost(source, slug);
    return post.draft ? null : post;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      return null;
    }
    throw error;
  }
}
