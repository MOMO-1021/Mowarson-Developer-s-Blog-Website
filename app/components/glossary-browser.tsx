"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface GlossaryCardData {
  slug: string;
  term: string;
  description: string;
  body: string;
}

export function GlossaryBrowser({ terms }: { terms: GlossaryCardData[] }) {
  const [query, setQuery] = useState("");
  const visibleTerms = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return terms;
    return terms.filter((term) =>
      `${term.term} ${term.description} ${term.body}`
        .toLocaleLowerCase()
        .includes(normalizedQuery),
    );
  }, [query, terms]);

  return (
    <>
      <div className="glossary-tools">
        <label className="glossary-search">
          <span className="sr-only">Search glossary terms</span>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 4 4" />
          </svg>
          <input
            type="search"
            placeholder="Search technical terms..."
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <p className="glossary-count" aria-live="polite" aria-atomic="true">
          {visibleTerms.length} {visibleTerms.length === 1 ? "term" : "terms"}
        </p>
      </div>
      {visibleTerms.length ? (
        <ul className="glossary-term-list">
          {visibleTerms.map((term) => (
            <li key={term.slug}>
              <article className="glossary-term-card">
                <div>
                  <h2>
                    <Link href={`/glossary/${term.slug}`}>{term.term}</Link>
                  </h2>
                  <p>{term.description}</p>
                </div>
                <Link className="glossary-read-link" href={`/glossary/${term.slug}`}>
                  Read definition <span aria-hidden="true">→</span>
                </Link>
              </article>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-state">
          {terms.length
            ? "No glossary terms match that search. Try another word."
            : "No glossary terms have been published yet."}
        </p>
      )}
    </>
  );
}
