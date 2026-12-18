import type { BlogPost } from "@/lib/posts";
import type { GlossaryTerm } from "@/lib/glossary";
import { extractArticleText } from "@/lib/article-markdown-text";
import { extractMarkdownTables, extractTableLinks } from "@/lib/article-tables";
import { CATEGORY_META, FORMAT_LABELS, postCategories } from "@/lib/blog-taxonomy";

const defaultSiteUrl =
  "https://mowarsondeveloper-blog-website.netlify.app";

export function getSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || defaultSiteUrl
  );
}

export const siteName = "The Mowarson Developer Journal";
export const siteDescription =
  "Practical advice on web design and SEO to help ambitious business founders and entrepreneurs in North-East India get discovered, earn trust, and win clients.";

function articleWordCount(post: BlogPost): number {
  return extractArticleText(post.body).split(/\s+/).filter(Boolean).length;
}

function resolveSeoUrl(url: string, siteUrl: string): string | null {
  if (url.startsWith("/") && !url.startsWith("//")) {
    return `${siteUrl}${url}`;
  }
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  return null;
}

function buildTableSchemaParts(markdown: string, pageUrl: string) {
  const siteUrl = getSiteUrl();

  return extractMarkdownTables(markdown).map(({ heading, table }, index) => {
    const cleanHeaders = table.headers
      .map((header) => extractArticleText(header))
      .filter(Boolean);
    const name = heading
      ? `${heading} — Data Table`
      : `Data Table ${index + 1}`;
    const columnSummary =
      cleanHeaders.length > 0 ? cleanHeaders.join(", ") : `${table.headers.length} columns`;

    const tableLinks = extractTableLinks(table);
    const mentions: Array<Record<string, unknown>> = [];
    const citations: Array<{ "@type": "CreativeWork"; name: string; url: string }> = [];

    for (const link of tableLinks) {
      const resolvedUrl = resolveSeoUrl(link.url, siteUrl);
      if (!resolvedUrl) continue;
      const glossaryMatch = resolvedUrl.match(
        new RegExp(`^${siteUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/glossary/([a-z0-9]+(?:-[a-z0-9]+)*)(?:[?#].*)?$`, "i"),
      );
      if (glossaryMatch) {
        const slug = glossaryMatch[1].toLowerCase();
        mentions.push({
          "@type": "DefinedTerm",
          "@id": `${glossaryUrl(slug)}#term`,
          name: link.text || slug,
          url: glossaryUrl(slug),
        });
      } else {
        mentions.push({
          "@type": "WebPage",
          name: link.text || resolvedUrl,
          url: resolvedUrl,
        });
      }

      if (!resolvedUrl.startsWith(siteUrl)) {
        citations.push({
          "@type": "CreativeWork",
          name: link.text || resolvedUrl,
          url: resolvedUrl,
        });
      }
    }

    return {
      "@type": "Table",
      "@id": `${pageUrl}#table-${index + 1}`,
      name,
      description: `Structured data table covering ${columnSummary} (${table.rows.length} ${table.rows.length === 1 ? "row" : "rows"}).`,
      isAccessibleForFree: true,
      ...(cleanHeaders.length > 0
        ? {
            about: cleanHeaders.map((header) => ({
              "@type": "Thing",
              name: header,
            })),
          }
        : {}),
      ...(mentions.length > 0 ? { mentions } : {}),
      ...(citations.length > 0 ? { citation: citations } : {}),
    };
  });
}

export function createBreadcrumbSchema(
  items: Array<{ name: string; url: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

const brandOrganization = {
  "@type": "Organization",
  name: "Mowarson Developer",
  description:
    "Mowarson Developer helps ambitious business founders and entrepreneurs in North-East India improve online visibility so prospective customers can discover them, build trust, and become paying clients through SEO-optimized websites and monthly SEO packages, including Local Business SEO, Technical SEO, and SEO blogging.",
  url: "https://mowarsondeveloper.netlify.app/",
  logo: {
    "@type": "ImageObject",
    url: "https://mowarsondeveloper.netlify.app/assets/favicon.png",
  },
  areaServed: [
    { "@type": "Place", name: "North-East India" },
    { "@type": "Country", name: "India" },
  ],
  knowsAbout: postCategories.map((category) => CATEGORY_META[category].label),
  sameAs: [
    "https://www.linkedin.com/in/mowarson-developer-298404302/",
    "https://www.instagram.com/mowarson_developer/",
    "https://www.facebook.com/profile.php?id=61596554436022",
    "https://x.com/MowarsonDev",
    "https://www.threads.com/@mowarson_developer",
  ],
};

function brandSchema() {
  return {
    ...brandOrganization,
    "@id": `${getSiteUrl()}/#organization`,
  };
}

function articleUrl(slug: string): string {
  return `${getSiteUrl()}/articles/${slug}`;
}

function glossaryUrl(slug?: string): string {
  return `${getSiteUrl()}/glossary${slug ? `/${slug}` : ""}`;
}

export function createWebsiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${getSiteUrl()}/#website`,
    name: siteName,
    description: siteDescription,
    url: getSiteUrl(),
    inLanguage: "en-IN",
    publisher: brandSchema(),
  };
}

export function createGlossaryIndexSchema(terms: GlossaryTerm[]) {
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTermSet",
    "@id": `${glossaryUrl()}#defined-terms`,
    name: "Technical Glossary",
    description:
      "Plain-language definitions for technical and SEO terms used in the Mowarson Developer Journal for ambitious business founders and entrepreneurs in North-East India.",
    url: glossaryUrl(),
    inLanguage: "en-IN",
    publisher: brandSchema(),
    hasDefinedTerm: terms.map((term) => ({
      "@type": "DefinedTerm",
      "@id": `${glossaryUrl(term.slug)}#term`,
      name: term.term,
      description: term.description,
      url: glossaryUrl(term.slug),
    })),
  };
}

export function createDefinedTermSchema(term: GlossaryTerm) {
  const url = glossaryUrl(term.slug);
  const tableParts = buildTableSchemaParts(term.body, url);

  return {
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    "@id": `${url}#term`,
    name: term.term,
    description: term.description,
    url,
    inDefinedTermSet: {
      "@type": "DefinedTermSet",
      "@id": `${glossaryUrl()}#defined-terms`,
      name: "Technical Glossary",
      url: glossaryUrl(),
    },
    ...(tableParts.length > 0
      ? {
          subjectOf: {
            "@type": "WebPage",
            "@id": url,
            name: `${term.term} meaning`,
            url,
            hasPart: tableParts,
          },
        }
      : {}),
  };
}

export function createBlogSchema(posts: BlogPost[]) {
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    "@id": `${getSiteUrl()}/#blog`,
    name: siteName,
    description: siteDescription,
    url: getSiteUrl(),
    inLanguage: "en-IN",
    author: brandSchema(),
    publisher: brandSchema(),
    about: postCategories.map((category) => ({
      "@type": "Thing",
      name: CATEGORY_META[category].label,
    })),
    blogPost: posts.map((post) => {
      const url = articleUrl(post.slug);
      const tableParts = buildTableSchemaParts(post.body, url);
      return {
        "@type": "BlogPosting",
        "@id": `${url}#article`,
        headline: post.title,
        ...(post.metaTitle ? { alternativeHeadline: post.metaTitle } : {}),
        description: post.metaDescription || post.excerpt,
        ...(post.featuredImage
          ? {
              image: post.featuredImage.startsWith("/")
                ? `${getSiteUrl()}${post.featuredImage}`
                : post.featuredImage,
            }
          : {}),
        url,
        articleSection: CATEGORY_META[post.category].label,
        datePublished: post.date,
        dateModified: post.date,
        author: brandSchema(),
        wordCount: articleWordCount(post),
        ...(tableParts.length > 0 ? { hasPart: tableParts } : {}),
      };
    }),
  };
}

export function createArticleSchema(
  post: BlogPost,
  mentionedTerms: GlossaryTerm[] = [],
) {
  const url = articleUrl(post.slug);
  const siteUrl = getSiteUrl();
  const categoryLabel = CATEGORY_META[post.category].label;
  const formatLabel = post.format ? FORMAT_LABELS[post.format] : undefined;
  const tableParts = buildTableSchemaParts(post.body, url);
  const seenCitations = new Set<string>();
  const tableCitations = extractMarkdownTables(post.body)
    .flatMap(({ table }) => extractTableLinks(table))
    .flatMap((link) => {
      const resolvedUrl = resolveSeoUrl(link.url, siteUrl);
      if (!resolvedUrl || resolvedUrl.startsWith(siteUrl) || seenCitations.has(resolvedUrl)) {
        return [];
      }
      seenCitations.add(resolvedUrl);
      return [{ "@type": "CreativeWork" as const, name: link.text || resolvedUrl, url: resolvedUrl }];
    });
  const keywords = Array.from(
    new Set([
      categoryLabel,
      ...(formatLabel ? [formatLabel] : []),
      ...(post.series ? [post.series] : []),
      ...mentionedTerms.map((term) => term.term),
    ]),
  );

  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    headline: post.title,
    alternativeHeadline: post.metaTitle || undefined,
    description: post.metaDescription || post.excerpt,
    ...(post.featuredImage
      ? {
          image: post.featuredImage.startsWith("/")
            ? `${getSiteUrl()}${post.featuredImage}`
            : post.featuredImage,
        }
      : {}),
    url,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    isPartOf: {
      "@id": `${getSiteUrl()}/#blog`,
    },
    inLanguage: "en-IN",
    author: brandSchema(),
    publisher: brandSchema(),
    datePublished: post.date,
    dateModified: post.date,
    articleSection: categoryLabel,
    keywords,
    timeRequired: `PT${post.readingTime}M`,
    wordCount: articleWordCount(post),
    ...(tableParts.length > 0 ? { hasPart: tableParts } : {}),
    ...(tableCitations.length > 0 ? { citation: tableCitations } : {}),
    ...(mentionedTerms.length > 0
      ? {
          mentions: mentionedTerms.map((term) => ({
            "@type": "DefinedTerm",
            "@id": `${glossaryUrl(term.slug)}#term`,
            name: term.term,
            description: term.description,
            url: glossaryUrl(term.slug),
            inDefinedTermSet: {
              "@type": "DefinedTermSet",
              "@id": `${glossaryUrl()}#defined-terms`,
              name: "Technical Glossary",
              url: glossaryUrl(),
            },
          })),
        }
      : {}),
  };
}
