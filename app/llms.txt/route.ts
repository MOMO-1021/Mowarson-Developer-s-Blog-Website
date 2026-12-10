import { getPublishedGlossaryTerms } from "@/lib/glossary";
import { getPublishedPosts } from "@/lib/posts";
import { getSiteUrl, siteDescription, siteName } from "@/lib/seo";

export const dynamic = "force-static";

export async function GET() {
  const siteUrl = getSiteUrl();
  const [posts, glossaryTerms] = await Promise.all([
    getPublishedPosts(),
    getPublishedGlossaryTerms(),
  ]);
  const articleLinks = posts
    .map(
      (post) =>
        `- [${post.title}](${siteUrl}/articles/${post.slug}): ${post.excerpt.replace(/\s+/g, " ").trim()}`,
    )
    .join("\n");
  const glossaryLinks = glossaryTerms
    .map(
      (term) =>
        `- [${term.term}](${siteUrl}/glossary/${term.slug}): ${term.description.replace(/\s+/g, " ").trim()}`,
    )
    .join("\n");

  const content = `# ${siteName}

> ${siteDescription}

## About

The journal shares practical guidance on web design and SEO to help ambitious business founders and entrepreneurs in North-East India improve online visibility, earn trust, and win clients.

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
