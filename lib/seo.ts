import type { BlogPost } from "@/lib/posts";
import { extractArticleText } from "@/lib/article-markdown-text";
import { CATEGORY_META, postCategories } from "@/lib/blog-taxonomy";

const defaultSiteUrl =
  "https://mowarsondeveloper-blog-website.netlify.app";

export function getSiteUrl(): string {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || defaultSiteUrl
  );
}

export const siteName = "The Mowarson Developer Journal";
export const siteDescription =
  "Practical advice on web design and SEO to help businesses get discovered, earn trust, and win clients.";

function articleWordCount(post: BlogPost): number {
  return extractArticleText(post.body).split(/\s+/).filter(Boolean).length;
}

const brandOrganization = {
  "@type": "Organization",
  name: "Mowarson Developer",
  description:
    "Mowarson Developer helps businesses improve online visibility so prospective customers can discover them, build trust, and become paying clients through SEO-optimized websites and monthly SEO packages, including Local Business SEO, Technical SEO, and SEO blogging.",
  url: "https://mowarsondeveloper.netlify.app/",
  logo: {
    "@type": "ImageObject",
    url: "https://mowarsondeveloper.netlify.app/assets/favicon.png",
  },
  knowsAbout: postCategories.map((category) => CATEGORY_META[category].label),
  sameAs: [
    "https://www.linkedin.com/in/mowarson-developer-298404302/",
    "https://www.instagram.com/mowarson_developer/",
    "https://x.com/MowarsonDev",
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

export function createWebsiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${getSiteUrl()}/#website`,
    name: siteName,
    description: siteDescription,
    url: getSiteUrl(),
    publisher: brandSchema(),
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
    author: brandSchema(),
    about: postCategories.map((category) => ({
      "@type": "Thing",
      name: CATEGORY_META[category].label,
    })),
    blogPost: posts.map((post) => ({
      "@type": "BlogPosting",
      "@id": `${articleUrl(post.slug)}#article`,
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
      url: articleUrl(post.slug),
      articleSection: CATEGORY_META[post.category].label,
      datePublished: post.date,
      dateModified: post.date,
      author: brandSchema(),
      wordCount: articleWordCount(post),
    })),
  };
}

export function createArticleSchema(post: BlogPost) {
  const url = articleUrl(post.slug);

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
    author: brandSchema(),
    datePublished: post.date,
    dateModified: post.date,
    articleSection: CATEGORY_META[post.category].label,
    timeRequired: `PT${post.readingTime}M`,
    wordCount: articleWordCount(post),
  };
}
