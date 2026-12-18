import { extractArticleText } from "@/lib/article-markdown-text";
import { extractMarkdownTables, extractTableLinks } from "@/lib/article-tables";
import { extractHeadings } from "@/lib/blog-taxonomy";
import { getPublishedGlossaryTerms } from "@/lib/glossary";
import { getPublishedPosts } from "@/lib/posts";
import { getSiteUrl, siteDescription, siteName } from "@/lib/seo";

export const dynamic = "force-static";

function formatTableSummary(markdown: string, siteUrl: string): string {
  const tables = extractMarkdownTables(markdown);
  if (tables.length === 0) return "";
  const labels = tables.map(({ heading, table }, index) => {
    const columns = table.headers
      .map((header) => extractArticleText(header))
      .filter(Boolean)
      .join(" | ");
    const links = extractTableLinks(table)
      .slice(0, 4)
      .map((link) => {
        const href = link.url.startsWith("/") ? `${siteUrl}${link.url}` : link.url;
        return link.text ? `${link.text} (${href})` : href;
      });
    const baseLabel = heading ? `${heading} (${columns})` : `Table ${index + 1} (${columns})`;
    return links.length > 0 ? `${baseLabel}; refs: ${links.join(", ")}` : baseLabel;
  });
  return ` [Data tables: ${labels.join("; ")}]`;
}

function formatSectionSummary(markdown: string): string {
  const headings = extractHeadings(markdown);
  if (headings.length === 0) return "";
  return ` [Sections: ${headings.map((heading) => heading.text).join(" > ")}]`;
}

export async function GET() {
  const siteUrl = getSiteUrl();
  const [posts, glossaryTerms] = await Promise.all([
    getPublishedPosts(),
    getPublishedGlossaryTerms(),
  ]);
  const articleLinks = posts
    .map(
      (post) =>
        `- [${post.title}](${siteUrl}/articles/${post.slug}): ${post.excerpt.replace(/\s+/g, " ").trim()}${formatSectionSummary(post.body)}${formatTableSummary(post.body, siteUrl)}`,
    )
    .join("\n");
  const glossaryLinks = glossaryTerms
    .map(
      (term) =>
        `- [${term.term}](${siteUrl}/glossary/${term.slug}): ${term.description.replace(/\s+/g, " ").trim()}${formatTableSummary(term.body, siteUrl)}`,
    )
    .join("\n");

  const content = `# ${siteName}

> ${siteDescription}

## About

The journal (MowarsonDeveloper / Mowarson Developer) shares practical guidance on web design and SEO to help ambitious business founders and entrepreneurs in North-East India improve online visibility, earn trust, and win clients. Articles include structured guides, data tables, visual infographics, and linked technical glossary definitions.

## Articles

${articleLinks}
${glossaryLinks ? `\n## Technical glossary\n\n${glossaryLinks}\n` : ""}
## Site resources

- [Home](${siteUrl}/)
- [Technical glossary](${siteUrl}/glossary)
- [XML sitemap](${siteUrl}/sitemap.xml)
`;

  return new Response(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
