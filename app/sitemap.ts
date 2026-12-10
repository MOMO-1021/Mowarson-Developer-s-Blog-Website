import type { MetadataRoute } from "next";
import { getPublishedGlossaryTerms } from "@/lib/glossary";
import { getPublishedPosts } from "@/lib/posts";
import { getSiteUrl } from "@/lib/seo";

// Cache the sitemap at build time; revalidate every 24 hours.
export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [posts, glossaryTerms] = await Promise.all([
    getPublishedPosts(),
    getPublishedGlossaryTerms(),
  ]);
  const siteUrl = getSiteUrl();
  const glossaryLastModified = glossaryTerms.reduce(
    (latest, term) => {
      const updated = new Date(`${term.updated}T00:00:00Z`);
      return updated > latest ? updated : latest;
    },
    new Date(0),
  );

  const latestPostDate = posts.reduce(
    (latest, post) => {
      const postDate = new Date(`${post.date}T00:00:00Z`);
      return postDate > latest ? postDate : latest;
    },
    new Date("2026-12-10T00:00:00Z"),
  );

  // Only include publicly crawlable pages (not /auth, /admin, /api).
  return [
    {
      url: `${siteUrl}/`,
      lastModified: latestPostDate,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${siteUrl}/glossary`,
      lastModified:
        glossaryLastModified.getTime() > 0 ? glossaryLastModified : new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    ...posts.map((post) => ({
      url: `${siteUrl}/articles/${post.slug}`,
      lastModified: new Date(`${post.date}T00:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.8,
      ...(post.featuredImage
        ? {
            images: [
              post.featuredImage.startsWith("/")
                ? `${siteUrl}${post.featuredImage}`
                : post.featuredImage,
            ],
          }
        : {}),
    })),
    ...glossaryTerms.map((term) => ({
      url: `${siteUrl}/glossary/${term.slug}`,
      lastModified: new Date(`${term.updated}T00:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
