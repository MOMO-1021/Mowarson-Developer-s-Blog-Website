import { extractArticleText } from "./article-markdown-text";

export const postCategories = [
  "web-design",
  "search-engine-optimization",
  "technical-seo",
  "local-seo",
  "on-page-seo",
  "keyword-research",
  "search-intent",
  "content-seo-copywriting",
  "off-page-seo",
  "analytics-reporting",
  "geo",
  "aeo",
] as const;

export type PostCategory = (typeof postCategories)[number];

const legacyCategoryMap: Record<string, PostCategory> = {
  growth: "analytics-reporting",
  strategy: "web-design",
  "brand-positioning": "content-seo-copywriting",
};

export function normalizePostCategory(value: unknown): PostCategory | null {
  if (typeof value !== "string") return null;
  if ((postCategories as readonly string[]).includes(value)) {
    return value as PostCategory;
  }
  return Object.prototype.hasOwnProperty.call(legacyCategoryMap, value)
    ? legacyCategoryMap[value]
    : null;
}

export const postFormats = [
  "guide",
  "playbook",
  "case-study",
  "field-note",
  "checklist",
] as const;

export type PostFormat = (typeof postFormats)[number];

export const CATEGORY_META: Record<
  PostCategory,
  { label: string; slugPrefix: string; codePrefix: string; description: string }
> = {
  "web-design": {
    label: "Web Design",
    slugPrefix: "wd-",
    codePrefix: "WD",
    description: "SEO-friendly websites, user experience, and conversion-focused design.",
  },
  "search-engine-optimization": {
    label: "Search Engine Optimization",
    slugPrefix: "seo-",
    codePrefix: "SEO",
    description: "SEO strategy and practical ways to improve organic search visibility.",
  },
  "technical-seo": {
    label: "Technical SEO",
    slugPrefix: "tseo-",
    codePrefix: "TSEO",
    description: "Crawlability, indexing, site performance, and technical health.",
  },
  "local-seo": {
    label: "Local SEO",
    slugPrefix: "lseo-",
    codePrefix: "LSEO",
    description: "Help local businesses become visible to nearby customers.",
  },
  "on-page-seo": {
    label: "On-Page SEO",
    slugPrefix: "onpage-",
    codePrefix: "OPS",
    description: "Optimize page content, structure, and on-page signals.",
  },
  "keyword-research": {
    label: "Keyword Research",
    slugPrefix: "kr-",
    codePrefix: "KR",
    description: "Find relevant search terms and opportunities for your audience.",
  },
  "search-intent": {
    label: "Search Intent",
    slugPrefix: "si-",
    codePrefix: "SI",
    description: "Understand what searchers need and match content to their goals.",
  },
  "content-seo-copywriting": {
    label: "Content and SEO Copywriting",
    slugPrefix: "content-",
    codePrefix: "CSC",
    description: "Create useful, persuasive content that serves readers and search.",
  },
  "off-page-seo": {
    label: "Off-Page SEO",
    slugPrefix: "offpage-",
    codePrefix: "OFF",
    description: "Build authority and trust beyond your website.",
  },
  "analytics-reporting": {
    label: "Analytics & Reporting",
    slugPrefix: "ar-",
    codePrefix: "AR",
    description: "Measure search performance and turn data into practical actions.",
  },
  geo: {
    label: "GEO",
    slugPrefix: "geo-",
    codePrefix: "GEO",
    description: "Improve visibility in generative AI search experiences.",
  },
  aeo: {
    label: "AEO",
    slugPrefix: "aeo-",
    codePrefix: "AEO",
    description: "Structure content to earn visibility in answer engines.",
  },
};

export const FORMAT_LABELS: Record<PostFormat, string> = {
  guide: "Guide",
  playbook: "Playbook",
  "case-study": "Case Study",
  "field-note": "Field Note",
  checklist: "Checklist",
};

export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export function headingToId(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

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

export function buildPrefixedSlug(title: string, category: PostCategory): string {
  const prefix = CATEGORY_META[category]?.slugPrefix ?? "";
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (!base) return "";
  const cleanBase = base.startsWith(prefix) ? base.slice(prefix.length) : base;
  return `${prefix}${cleanBase}`.slice(0, 80).replace(/-$/, "");
}
