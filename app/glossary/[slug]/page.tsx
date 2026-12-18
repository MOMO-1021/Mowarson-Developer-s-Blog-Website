import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import "../../styles/article.css";
import "../../styles/glossary.css";
import { ArticleMarkdown } from "@/app/components/article-markdown";
import { SiteFooter } from "@/app/components/site-footer";
import { SiteHeader } from "@/app/components/site-header";
import { extractArticleText } from "@/lib/article-markdown-text";
import { extractMarkdownTables, extractTableLinks } from "@/lib/article-tables";
import {
  extractReferencedGlossarySlugs,
  getPublishedGlossaryTerm,
  getPublishedGlossaryTerms,
} from "@/lib/glossary";
import {
  createBreadcrumbSchema,
  createDefinedTermSchema,
  getGlossarySocialImageUrl,
  getSiteUrl,
  siteName,
} from "@/lib/seo";

interface GlossaryTermPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const terms = await getPublishedGlossaryTerms();
  return terms.map((term) => ({ slug: term.slug }));
}

export async function generateMetadata({
  params,
}: GlossaryTermPageProps): Promise<Metadata> {
  const { slug } = await params;
  const term = await getPublishedGlossaryTerm(slug);
  if (!term) {
    return { title: "Glossary term not found" };
  }

  const allTerms = await getPublishedGlossaryTerms();
  const referencedSlugs = new Set(extractReferencedGlossarySlugs(term.body));
  const relatedTermNames = allTerms
    .filter((entry) => entry.slug !== term.slug && referencedSlugs.has(entry.slug))
    .map((entry) => entry.term);
  const extractedTables = extractMarkdownTables(term.body);
  const tableHeaderKeywords = extractedTables
    .flatMap(({ table }) => table.headers.map((header) => extractArticleText(header)))
    .filter(Boolean)
    .slice(0, 8);
  const genericLinkLabels = new Set(["here", "link", "source", "click here", "read more", "learn more"]);
  const tableLinkKeywords = extractedTables
    .flatMap(({ table }) => extractTableLinks(table).map((link) => link.text.trim()))
    .filter((label) => label.length >= 3 && !genericLinkLabels.has(label.toLowerCase()))
    .slice(0, 6);
  const keywords = Array.from(
    new Set([
      term.term,
      ...relatedTermNames,
      ...tableHeaderKeywords,
      ...tableLinkKeywords,
      "SEO Glossary",
      "Technical Glossary",
      "North-East India",
      "Mowarson Developer",
      "MowarsonDeveloper",
    ]),
  );

  const socialImageUrl = getGlossarySocialImageUrl(term.slug);
  const socialImageAlt = `${term.term} — Mowarson Developer Glossary`;

  return {
    title: `${term.term} meaning`,
    description: term.description,
    keywords,
    authors: [
      {
        name: "Mowarson Developer",
        url: "https://mowarsondeveloper.netlify.app/about.html",
      },
    ],
    alternates: {
      canonical: `${getSiteUrl()}/glossary/${term.slug}`,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      type: "article",
      locale: "en_IN",
      siteName,
      title: `${term.term} meaning`,
      description: term.description,
      url: `${getSiteUrl()}/glossary/${term.slug}`,
      publishedTime: term.updated,
      modifiedTime: term.updated,
      tags: keywords,
      authors: ["Mowarson Developer"],
      images: [
        {
          url: socialImageUrl,
          secureUrl: socialImageUrl,
          width: 1200,
          height: 630,
          type: "image/jpeg",
          alt: socialImageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      site: "@MowarsonDev",
      creator: "@MowarsonDev",
      title: `${term.term} meaning`,
      description: term.description,
      images: [
        {
          url: socialImageUrl,
          alt: socialImageAlt,
          width: 1200,
          height: 630,
          type: "image/jpeg",
        },
      ],
    },
  };
}

export default async function GlossaryTermPage({ params }: GlossaryTermPageProps) {
  const { slug } = await params;
  const term = await getPublishedGlossaryTerm(slug);
  if (!term) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  const breadcrumbSchema = createBreadcrumbSchema([
    { name: "Home", url: `${siteUrl}/` },
    { name: "Technical glossary", url: `${siteUrl}/glossary` },
    { name: term.term, url: `${siteUrl}/glossary/${term.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(createDefinedTermSchema(term)),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbSchema),
        }}
      />
      <SiteHeader />
      <main className="container glossary-page">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link href="/glossary">Technical glossary</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{term.term}</span>
        </nav>
        <article className="glossary-definition">
          <p className="eyebrow"><span className="eyebrow-dot" /> Technical glossary</p>
          <h1>{term.term}</h1>
          <p className="glossary-definition-summary">{term.description}</p>
          <div className="post-content glossary-definition-content">
            <ArticleMarkdown content={term.body} />
          </div>
          <p className="glossary-back-link">
            <Link href="/glossary">← Browse all glossary terms</Link>
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
