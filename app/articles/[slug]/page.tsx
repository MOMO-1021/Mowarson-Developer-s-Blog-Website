import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import "../../styles/article.css";
import { ArticleComments } from "@/app/components/article-comments";
import { ArticleMarkdown } from "@/app/components/article-markdown";
import { ArticleShare } from "@/app/components/article-share";
import { SiteFooter } from "@/app/components/site-footer";
import { SiteHeader } from "@/app/components/site-header";
import {
  extractReferencedGlossarySlugs,
  getPublishedGlossaryTerms,
} from "@/lib/glossary";
import {
  CATEGORY_META,
  FORMAT_LABELS,
  extractHeadings,
  getPublishedPost,
  getPublishedPosts,
} from "@/lib/posts";
import {
  createArticleSchema,
  createBreadcrumbSchema,
  getArticleSocialImageUrl,
  getSiteUrl,
  siteName,
} from "@/lib/seo";
import { extractMarkdownTables, extractTableLinks } from "@/lib/article-tables";
import { extractArticleText } from "@/lib/article-markdown-text";

interface ArticlePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const posts = await getPublishedPosts();
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: ArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) {
    return { title: "Article not found" };
  }

  const pageTitle = post.metaTitle || post.title;
  const pageDescription = post.metaDescription || post.excerpt;
  const canonicalUrl = `${getSiteUrl()}/articles/${post.slug}`;
  const socialImage = getArticleSocialImageUrl(post);
  const ogImageUrl = socialImage.url;
  const ogImageAlt = post.featuredImageAlt || post.title;
  const ogImageMeta = socialImage.isGeneratedJpeg
    ? {
        url: ogImageUrl,
        secureUrl: ogImageUrl,
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: ogImageAlt,
      }
    : {
        url: ogImageUrl,
        alt: ogImageAlt,
      };
  const twitterImageMeta = socialImage.isGeneratedJpeg
    ? {
        url: ogImageUrl,
        alt: ogImageAlt,
        width: 1200,
        height: 630,
        type: "image/jpeg",
      }
    : {
        url: ogImageUrl,
        alt: ogImageAlt,
      };
  const categoryLabel = CATEGORY_META[post.category]?.label ?? post.category;
  const formatLabel = post.format ? FORMAT_LABELS[post.format] : undefined;
  const glossaryTerms = await getPublishedGlossaryTerms();
  const referencedSlugs = new Set(extractReferencedGlossarySlugs(post.body));
  const mentionedTermNames = glossaryTerms
    .filter((term) => referencedSlugs.has(term.slug))
    .map((term) => term.term);
  const extractedTables = extractMarkdownTables(post.body);
  const tableHeaderKeywords = extractedTables
    .flatMap(({ table }) => table.headers.map((header) => extractArticleText(header)))
    .filter(Boolean)
    .slice(0, 8);
  const genericLinkLabels = new Set(["here", "link", "source", "click here", "read more", "learn more"]);
  const tableLinkKeywords = extractedTables
    .flatMap(({ table }) => extractTableLinks(table).map((link) => link.text.trim()))
    .filter((label) => label.length >= 3 && !genericLinkLabels.has(label.toLowerCase()))
    .slice(0, 6);
  const genericHeadingLabels = new Set(["key takeaways", "conclusion", "related links"]);
  const sectionKeywords = extractHeadings(post.body)
    .filter(
      (heading) =>
        heading.level === 2 &&
        heading.text.length >= 3 &&
        !genericHeadingLabels.has(heading.text.toLowerCase()),
    )
    .map((heading) => heading.text)
    .slice(0, 6);
  const keywords = Array.from(
    new Set([
      categoryLabel,
      ...(formatLabel ? [formatLabel] : []),
      ...(post.series ? [post.series] : []),
      ...mentionedTermNames,
      ...tableHeaderKeywords,
      ...tableLinkKeywords,
      ...sectionKeywords,
      "North-East India",
      "North-East Indian Business Founders",
      "SEO-Optimized Website",
      "Mowarson Developer",
      "MowarsonDeveloper",
    ]),
  );

  return {
    title: pageTitle,
    description: pageDescription,
    keywords,
    authors: [
      {
        name: "Mowarson Developer",
        url: "https://mowarsondeveloper.netlify.app/about.html",
      },
    ],
    alternates: {
      canonical: canonicalUrl,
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
      title: pageTitle,
      description: pageDescription,
      url: canonicalUrl,
      publishedTime: post.date,
      modifiedTime: post.date,
      section: categoryLabel,
      tags: keywords,
      authors: ["Mowarson Developer"],
      images: [ogImageMeta],
    },
    twitter: {
      card: "summary_large_image",
      site: "@MowarsonDev",
      creator: "@MowarsonDev",
      title: pageTitle,
      description: pageDescription,
      images: [twitterImageMeta],
    },
  };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
  const { slug } = await params;
  const post = await getPublishedPost(slug);
  if (!post) {
    notFound();
  }

  const [allPosts, glossaryTerms] = await Promise.all([
    getPublishedPosts(),
    getPublishedGlossaryTerms(),
  ]);
  const referencedSlugs = new Set(extractReferencedGlossarySlugs(post.body));
  const mentionedTerms = glossaryTerms.filter((term) =>
    referencedSlugs.has(term.slug),
  );
  const seriesPosts = post.series
    ? allPosts
        .filter((p) => p.series === post.series)
        .sort((a, b) => (a.seriesOrder ?? 999) - (b.seriesOrder ?? 999))
    : [];

  const relatedPosts = allPosts
    .filter((p) => p.slug !== post.slug && p.category === post.category)
    .slice(0, 3);

  const headings = extractHeadings(post.body);
  const categoryLabel = CATEGORY_META[post.category]?.label ?? post.category.replace("-", " ");
  const formatLabel = post.format ? FORMAT_LABELS[post.format] : null;
  const displayDate = new Intl.DateTimeFormat("en", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${post.date}T12:00:00Z`));

  const siteUrl = getSiteUrl();
  const breadcrumbSchema = createBreadcrumbSchema([
    { name: "Articles", url: `${siteUrl}/` },
    { name: categoryLabel, url: `${siteUrl}/#articles` },
    { name: post.title, url: `${siteUrl}/articles/${post.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(createArticleSchema(post, mentionedTerms)),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbSchema),
        }}
      />
      <SiteHeader />
      <main className="container">
        <nav className="breadcrumbs" aria-label="Breadcrumb">
          <Link href="/#articles">Articles</Link>
          <span aria-hidden="true">/</span>
          <span>{categoryLabel}</span>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{post.postCode ? `${post.postCode}: ` : ""}{post.title}</span>
        </nav>
        <div className="post-layout">
          <article className="post" id="article-top">
            <div className="post-badges">
              {post.postCode && <span className="post-code-pill">{post.postCode}</span>}
              <span className="topic-tag">{categoryLabel}</span>
              {formatLabel && <span className="format-pill">{formatLabel}</span>}
            </div>
            <h1>{post.title}</h1>
            <p className="post-dek">{post.excerpt}</p>
            <div className="post-meta">
              <img
                src="/assets/mowarson-avatar.webp"
                alt=""
                width={36}
                height={36}
                decoding="async"
              />
              <span>By <strong>Mowarson Developer</strong></span>
              <span aria-hidden="true">·</span>
              <time dateTime={post.date}>{displayDate}</time>
              <span aria-hidden="true">·</span>
              <span>{post.readingTime} min read</span>
            </div>

            {post.series && seriesPosts.length > 1 && (
              <div className="series-banner">
                <strong>Series: {post.series}</strong>
                <ol className="series-list">
                  {seriesPosts.map((sp, idx) => (
                    <li key={sp.slug} className={sp.slug === post.slug ? "is-current" : ""}>
                      {sp.slug === post.slug ? (
                        <span>
                          Part {sp.seriesOrder ?? idx + 1}: {sp.title} (reading)
                        </span>
                      ) : (
                        <Link href={`/articles/${sp.slug}`}>
                          Part {sp.seriesOrder ?? idx + 1}: {sp.title}
                        </Link>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="post-content">
              {post.featuredImage && (
                <figure className="post-featured-image">
                  <img
                    src={post.featuredImage}
                    alt={post.featuredImageAlt || ""}
                    width={1200}
                    height={630}
                    fetchPriority="high"
                    decoding="async"
                  />
                </figure>
              )}
              <ArticleMarkdown content={post.body} />
            </div>
            <section className="author-box" aria-label="About the author">
              <img
                src="/assets/mowarson-avatar.webp"
                alt="Mowarson Developer"
                width={58}
                height={58}
                loading="lazy"
                decoding="async"
              />
              <div>
                <h2>About Mowarson Developer</h2>
                <p>
                  I help ambitious business founders and entrepreneurs in
                  North-East India improve online visibility so prospective
                  customers can discover them, build trust, and become paying
                  clients. I do this through SEO-optimized websites and monthly
                  SEO packages, including Local Business SEO, Technical SEO,
                  and SEO blogging.
                </p>
                <a
                  href="https://mowarsondeveloper.netlify.app/about.html"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className="author-box-link-full">More about Mowarson Developer</span>
                  <span className="author-box-link-short">Learn more</span>
                  <span aria-hidden="true">↗</span>
                </a>
              </div>
            </section>
            <ArticleComments slug={post.slug} />
            <ArticleShare
              slug={post.slug}
              title={post.title}
              url={`${getSiteUrl()}/articles/${post.slug}`}
              socialImageUrl={`/articles/${post.slug}/social-image.jpg`}
            />
            <div className="post-end">
              <p>Want more customers across North-East India to find your business online?</p>
              <a
                className="button"
                href="https://mowarsondeveloper.netlify.app/contact.html"
                target="_blank"
                rel="noopener noreferrer"
              >
                Let&apos;s talk <span aria-hidden="true">↗</span>
              </a>
            </div>
          </article>

          <aside className="post-aside" aria-label="Article navigation">
            {headings.length > 0 && (
              <div className="toc-box" id="table-of-contents">
                <h2 id="toc-heading">In this article</h2>
                <nav
                  className="toc-nav"
                  aria-label="Table of contents"
                  aria-labelledby="toc-heading"
                  tabIndex={0}
                >
                  {headings.map((h) => (
                    <a
                      key={h.id}
                      href={`#${h.id}`}
                      className={h.level === 3 ? "toc-sub" : undefined}
                    >
                      {h.text}
                    </a>
                  ))}
                </nav>
              </div>
            )}

            {relatedPosts.length > 0 && (
              <div className="aside-related">
                <h2>Related in {categoryLabel}</h2>
                <ul>
                  {relatedPosts.map((rp) => (
                    <li key={rp.slug}>
                      <Link href={`/articles/${rp.slug}`}>{rp.title}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="aside-all">
              <h2>Keep reading</h2>
              <Link href="/#articles">View all articles →</Link>
            </div>
          </aside>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
