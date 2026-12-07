import type { Metadata } from "next";
import Link from "next/link";
import { GlossaryBrowser } from "@/app/components/glossary-browser";
import { SiteFooter } from "@/app/components/site-footer";
import { SiteHeader } from "@/app/components/site-header";
import { getPublishedGlossaryTerms } from "@/lib/glossary";
import { createGlossaryIndexSchema, getSiteUrl } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Technical Glossary",
  description:
    "Plain-language definitions for technical and SEO terms used in the Mowarson Developer Journal.",
  alternates: {
    canonical: `${getSiteUrl()}/glossary`,
  },
};

export default async function GlossaryPage() {
  const terms = await getPublishedGlossaryTerms();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(createGlossaryIndexSchema(terms)),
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
