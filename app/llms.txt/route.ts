import { getPublishedPosts } from "@/lib/posts";
import { getSiteUrl, siteDescription, siteName } from "@/lib/seo";

export const dynamic = "force-static";

export async function GET() {
  const siteUrl = getSiteUrl();
  const posts = await getPublishedPosts();
  const articleLinks = posts
    .map(
      (post) =>
        `- [${post.title}](${siteUrl}/articles/${post.slug}): ${post.excerpt.replace(/\s+/g, " ").trim()}`,
    )
    .join("\n");

  const content = `# ${siteName}

> ${siteDescription}

## About

The journal shares practical guidance on web design and SEO to help businesses improve online visibility, earn trust, and win clients.

## Articles

${articleLinks}

## Site resources

- [Home](${siteUrl}/)
- [XML sitemap](${siteUrl}/sitemap.xml)
`;

  return new Response(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
