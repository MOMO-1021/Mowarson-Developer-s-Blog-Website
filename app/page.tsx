import type { Metadata } from "next";
import Link from "next/link";
import "./styles/home.css";
import { ArticleBrowser, type ArticleCardData } from "./components/article-browser";
import { SiteFooter } from "./components/site-footer";
import { SiteHeader } from "./components/site-header";
import { getPublishedPosts } from "@/lib/posts";
import { createBlogSchema } from "@/lib/seo";
import { CATEGORY_META } from "@/lib/blog-taxonomy";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

export default async function HomePage() {
  const authoredPosts = await getPublishedPosts();
  const dateFormatter = new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const posts: ArticleCardData[] = [
    ...authoredPosts.map((post) => ({
      title: post.title,
      excerpt: post.excerpt,
      category: post.category,
      categoryLabel: CATEGORY_META[post.category].label,
      format: post.format,
      postCode: post.postCode,
      series: post.series,
      displayDate: dateFormatter.format(new Date(`${post.date}T12:00:00Z`)),
      readingTime: post.readingTime,
      href: `/articles/${post.slug}`,
    })),
  ];

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(createBlogSchema(authoredPosts)),
        }}
      />
      <SiteHeader />
      <main id="main">
        <section className="hero">
          <div className="container hero-inner">
            <div className="hero-copy">
              <p className="eyebrow">
                <span className="eyebrow-dot" /> The Mowarson Developer Journal
              </p>
              <h1>
                Ideas for a stronger <span>digital presence.</span>
              </h1>
              <p className="hero-description">
                Practical advice on web design and SEO to help ambitious business
                founders and entrepreneurs in North-East India get discovered,
                earn trust, and win clients.
              </p>
              <Link className="button" href="#articles">
                Explore the articles
              </Link>
            </div>
            <aside className="hero-note" aria-label="About the author">
              <div className="author-lockup">
                <img
                  src="/assets/mowarson-avatar.webp"
                  alt="Mowarson Developer"
                  width={56}
                  height={56}
                  decoding="async"
                />
                <div>
                  <strong>Mowarson Developer</strong>
                  <span>SEO Web Developer</span>
                </div>
              </div>
              <p>
                I help ambitious business founders and entrepreneurs in North-East
                India improve online visibility so prospective customers can
                discover them, build trust, and become paying clients. I do this
                through SEO-optimized websites and monthly SEO packages,
                including Local Business SEO, Technical SEO, and SEO blogging.
              </p>
              <a
                href="https://mowarsondeveloper.netlify.app/about.html"
                target="_blank"
                rel="noopener noreferrer"
              >
                More about me <span aria-hidden="true">→</span>
              </a>
            </aside>
          </div>
        </section>
        <section className="article-section container" id="articles">
          <ArticleBrowser posts={posts} />
        </section>
        <section className="portfolio-callout container">
          <div>
            <p className="eyebrow">
              <span className="eyebrow-dot" /> Built for your next step
            </p>
            <h2>Have a project in mind?</h2>
            <p>Explore my work and services, or get in touch to talk through your goals.</p>
          </div>
          <a
            className="button button-light"
            href="https://mowarsondeveloper.netlify.app/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Visit my portfolio <span aria-hidden="true">↗</span>
          </a>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
