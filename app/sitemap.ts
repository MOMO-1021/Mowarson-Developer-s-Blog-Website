import type { MetadataRoute } from "next";
import { extractMarkdownImageUrls } from "@/lib/article-media";
import { getPublishedGlossaryTerms } from "@/lib/glossary";
import { getPublishedPosts } from "@/lib/posts";
import {
  getArticleSocialImageUrl,
  getGlossarySocialImageUrl,
  getSiteSocialImageUrl,
  getSiteUrl,
} from "@/lib/seo";

// Cache the sitemap at build time; revalidate every 24 hours.
export const revalidate = 86400;

function toAbsoluteUrl(siteUrl: string, candidate: string): string | null {
  if (candidate.startsWith("/") && !candidate.startsWith("//")) {
    return `${siteUrl}${candidate}`;
  }
  if (/^https?:\/\//i.test(candidate)) {
    return candidate;
  }
  return null;
}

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
    new Date("2026-12-18T00:00:00Z"),
  );

  // Only include publicly crawlable pages (not /auth, /admin, /api).
  return [
    {
      url: `${siteUrl}/`,
      lastModified: latestPostDate,
      changeFrequency: "weekly",
      priority: 1,
      images: [
        getSiteSocialImageUrl(),
        `${siteUrl}/assets/mowarson-developer-logo.png`,
      ],
    },
    {
      url: `${siteUrl}/glossary`,
      lastModified:
        glossaryLastModified.getTime() > 0 ? glossaryLastModified : new Date(),
      changeFrequency: "weekly",
      priority: 0.7,
    },
    ...posts.map((post) => {
      const socialImage = getArticleSocialImageUrl(post);
      const rawImages = [
        ...(post.featuredImage ? [post.featuredImage] : []),
        socialImage.url,
        ...extractMarkdownImageUrls(post.body),
      ];
      const images = Array.from(
        new Set(
          rawImages
            .map((url) => toAbsoluteUrl(siteUrl, url))
            .filter((url): url is string => Boolean(url)),
        ),
      );

      return {
        url: `${siteUrl}/articles/${post.slug}`,
        lastModified: new Date(`${post.date}T00:00:00Z`),
        changeFrequency: "monthly" as const,
        priority: 0.8,
        ...(images.length > 0 ? { images } : {}),
      };
    }),
    ...glossaryTerms.map((term) => ({
      url: `${siteUrl}/glossary/${term.slug}`,
      lastModified: new Date(`${term.updated}T00:00:00Z`),
      changeFrequency: "monthly" as const,
      priority: 0.6,
      images: [getGlossarySocialImageUrl(term.slug)],
    })),
  ];
}
