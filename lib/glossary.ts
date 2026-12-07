import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";

export interface GlossaryTerm {
  slug: string;
  term: string;
  description: string;
  updated: string;
  draft: boolean;
  body: string;
}

export interface GlossaryTermInput {
  slug: string;
  term: string;
  description: string;
  updated: string;
  draft: boolean;
  body: string;
}

const glossaryDirectory = path.join(process.cwd(), "content", "glossary");

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseGlossaryTerm(source: string, slug: string): GlossaryTerm {
  const { data, content } = matter(source);
  if (
    typeof data.term !== "string" ||
    !data.term.trim() ||
    data.term.length > 100 ||
    typeof data.description !== "string" ||
    !data.description.trim() ||
    data.description.length > 300 ||
    typeof data.updated !== "string" ||
    !isValidDate(data.updated)
  ) {
    throw new Error(`Glossary term "${slug}" has missing or invalid frontmatter.`);
  }

  const body = content.trim();
  if (!body) {
    throw new Error(`Glossary term "${slug}" has no definition.`);
  }

  return {
    slug,
    term: data.term.trim(),
    description: data.description.trim(),
    updated: data.updated,
    draft: data.draft === true,
    body,
  };
}

export async function getPublishedGlossaryTerms(): Promise<GlossaryTerm[]> {
  let filenames: string[];
  try {
    filenames = await readdir(glossaryDirectory);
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

  const terms = await Promise.all(
    filenames
      .filter((filename) => filename.endsWith(".md"))
      .map(async (filename) => {
        const slug = filename.slice(0, -3);
        const source = await readFile(path.join(glossaryDirectory, filename), "utf8");
        return parseGlossaryTerm(source, slug);
      }),
  );

  return terms
    .filter((term) => !term.draft)
    .sort((left, right) => left.term.localeCompare(right.term, "en", { sensitivity: "base" }));
}

export async function getPublishedGlossaryTerm(
  slug: string,
): Promise<GlossaryTerm | null> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return null;
  }

  try {
    const source = await readFile(path.join(glossaryDirectory, `${slug}.md`), "utf8");
    const term = parseGlossaryTerm(source, slug);
    return term.draft ? null : term;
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

export function extractReferencedGlossarySlugs(markdown: string): string[] {
  const slugs = new Set<string>();
  const pattern =
    /\]\((?:https?:\/\/[^)\s]+)?\/glossary\/([a-z0-9]+(?:-[a-z0-9]+)*)(?:[?#][^)\s]*)?\)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(markdown)) !== null) {
    slugs.add(match[1].toLowerCase());
  }
  return Array.from(slugs);
}
