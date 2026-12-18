import type { Metadata } from "next";
import Link from "next/link";
import "../styles/glossary.css";
import { GlossaryBrowser } from "@/app/components/glossary-browser";
import { SiteFooter } from "@/app/components/site-footer";
import { SiteHeader } from "@/app/components/site-header";
import { getPublishedGlossaryTerms } from "@/lib/glossary";
import { createBreadcrumbSchema, createGlossaryIndexSchema, getSiteUrl, siteName } from "@/lib/seo";

const glossaryDescription =
  "Plain-language definitions for technical and SEO terms used in the Mowarson Developer Journal for ambitious business founders and entrepreneurs in North-East India.";

export const metadata: Metadata = {
  title: "Technical & SEO Glossary for North-East India Founders",
  description: glossaryDescription,
  keywords: [
    "Technical Glossary",
    "SEO Glossary",
    "North-East India SEO",
    "Web Design Terms",
    "Mowarson Developer",
    "MowarsonDeveloper",
  ],
  alternates: {
    canonical: `${getSiteUrl()}/glossary`,
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName,
    title: "Technical & SEO Glossary for North-East India Founders — Mowarson Developer",
    description: glossaryDescription,
    url: `${getSiteUrl()}/glossary`,
    images: [
      {
        url: "/social-image.jpg",
        secureUrl: `${getSiteUrl()}/social-image.jpg`,
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "Mowarson Developer Technical Glossary",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@MowarsonDev",
    creator: "@MowarsonDev",
    title: "Technical & SEO Glossary for North-East India Founders — Mowarson Developer",
    description: glossaryDescription,
    images: [
      {
        url: "/social-image.jpg",
        alt: "Mowarson Developer Technical Glossary",
        width: 1200,
        height: 630,
        type: "image/jpeg",
      },
    ],
  },
};

export default async function GlossaryPage() {
  const terms = await getPublishedGlossaryTerms();
  const siteUrl = getSiteUrl();
  const breadcrumbSchema = createBreadcrumbSchema([
    { name: "Home", url: `${siteUrl}/` },
    { name: "Technical glossary", url: `${siteUrl}/glossary` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(createGlossaryIndexSchema(terms)),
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
          <span aria-current="page">Technical glossary</span>
        </nav>
        <header className="glossary-heading">
          <p className="eyebrow"><span className="eyebrow-dot" /> The journal reference</p>
          <h1>Technical glossary</h1>
          <p>
            Clear, plain-language explanations for technical terms used across
            the blog. Look up a term here, then return to reading.
          </p>
        </header>
        <GlossaryBrowser
          terms={terms.map(({ slug, term, description, body }) => ({
            slug,
            term,
            description,
            body,
          }))}
        />
      </main>
      <SiteFooter />
    </>
  );
}
