import type { BlogPost } from "@/lib/posts";
import type { GlossaryTerm } from "@/lib/glossary";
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
  "Practical advice on web design and SEO to help ambitious business founders and entrepreneurs in North-East India get discovered, earn trust, and win clients.";

function articleWordCount(post: BlogPost): number {
  return extractArticleText(post.body).split(/\s+/).filter(Boolean).length;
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
  return {
    "@context": "https://schema.org",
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

export function createArticleSchema(
  post: BlogPost,
  mentionedTerms: GlossaryTerm[] = [],
) {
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
    inLanguage: "en-IN",
    author: brandSchema(),
    publisher: brandSchema(),
    datePublished: post.date,
    dateModified: post.date,
    articleSection: CATEGORY_META[post.category].label,
    timeRequired: `PT${post.readingTime}M`,
    wordCount: articleWordCount(post),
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
