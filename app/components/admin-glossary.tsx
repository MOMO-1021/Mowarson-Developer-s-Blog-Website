"use client";

import { useCallback, useEffect, useState } from "react";
import { createGlossarySlug } from "@/lib/glossary-slug";

interface GlossaryDraft {
  slug: string;
  term: string;
  description: string;
  body: string;
  draft: boolean;
}

interface AdminGlossaryTerm extends GlossaryDraft {
  updated: string;
}

const emptyGlossaryDraft = (): GlossaryDraft => ({
  slug: "",
  term: "",
  description: "",
  body: "",
  draft: true,
});

export function AdminGlossary() {
  const [terms, setTerms] = useState<AdminGlossaryTerm[]>([]);
  const [form, setForm] = useState<GlossaryDraft>(emptyGlossaryDraft);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadTerms = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/glossary", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not load glossary terms.");
      }
      setTerms(result.terms);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load glossary terms.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTerms();
  }, [loadTerms]);

  function startNewTerm() {
    setForm(emptyGlossaryDraft());
    setEditing(false);
    setFormOpen(true);
    setMessage("");
    setError("");
  }

  function editTerm(term: AdminGlossaryTerm) {
    setForm({
      slug: term.slug,
      term: term.term,
      description: term.description,
      body: term.body,
      draft: term.draft,
    });
    setEditing(true);
    setFormOpen(true);
    setMessage("");
    setError("");
  }

  async function saveTerm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/glossary", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "The glossary term could not be saved.");
      }
      setEditing(true);
      setMessage(
        form.draft
          ? "Glossary draft saved to GitHub."
          : "Glossary term published to GitHub. Netlify will deploy it shortly.",
      );
      await loadTerms();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The glossary term could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteTerm(term: Pick<AdminGlossaryTerm, "slug" | "term">) {
    if (
      !window.confirm(
        `Permanently delete "${term.term}" from the glossary? Any article links to this term will stop working.`,
      )
    ) {
      return;
    }

    setDeletingSlug(term.slug);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/glossary", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: term.slug }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "The glossary term could not be deleted.");
      }
      if (editing && form.slug === term.slug) {
        setForm(emptyGlossaryDraft());
        setFormOpen(false);
        setEditing(false);
      }
      setMessage("Glossary term deleted from GitHub.");
      await loadTerms();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The glossary term could not be deleted.");
    } finally {
      setDeletingSlug(null);
    }
  }

  async function copyTermLink(slug: string) {
    const url = `${window.location.origin}/glossary/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setError("");
      setMessage("Glossary link copied. Paste it into the article link tool.");
    } catch {
      setError(`Could not copy the link. Copy it manually: ${url}`);
      setMessage("");
    }
  }

  return (
    <div className="admin-main">
      <div className="admin-heading">
        <div>
          <p className="eyebrow"><span className="eyebrow-dot" /> Reader reference</p>
          <h1>Technical glossary</h1>
          <p>Create definitions readers can open without leaving your site.</p>
        </div>
        <button className="button" type="button" onClick={startNewTerm}>
          + New term
        </button>
      </div>

      {error && <p className="admin-alert is-error" role="alert">{error}</p>}
      {message && <p className="admin-alert is-success" role="status">{message}</p>}

      {formOpen && (
        <form className="admin-card glossary-admin-form" onSubmit={(event) => void saveTerm(event)}>
          <div className="admin-card-heading">
            <h2>{editing ? "Edit glossary term" : "Create a glossary term"}</h2>
            <button
              className="text-button"
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={saving}
            >
              Close
            </button>
          </div>
          <div className="admin-form-grid">
            <label>
              Term
              <input
                type="text"
                required
                maxLength={100}
                value={form.term}
                onChange={(event) => {
                  const term = event.target.value;
                  setForm((current) => ({
                    ...current,
                    term,
                    ...(!editing ? { slug: createGlossarySlug(term) } : {}),
                  }));
                }}
              />
            </label>
            <label>
              URL slug
              <input
                type="text"
                required
                maxLength={80}
                pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                value={form.slug}
                readOnly={editing}
                onChange={(event) =>
                  setForm((current) => ({ ...current, slug: event.target.value }))
                }
              />
            </label>
            <label className="form-wide">
              Short definition
              <textarea
                required
                maxLength={300}
                rows={3}
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
              />
            </label>
            <label className="form-wide">
              Full definition (Markdown supported)
              <textarea
                required
                maxLength={50000}
                rows={12}
                value={form.body}
                onChange={(event) =>
                  setForm((current) => ({ ...current, body: event.target.value }))
                }
              />
            </label>
          </div>
          <label className="glossary-draft-toggle">
            <input
              type="checkbox"
              checked={form.draft}
              onChange={(event) =>
                setForm((current) => ({ ...current, draft: event.target.checked }))
              }
            />
            Keep this term unpublished as a draft
          </label>
          {form.slug && (
            <p className="glossary-permalink">
              Article link: <code>/glossary/{form.slug}</code>
            </p>
          )}
          <div className="admin-editor-actions">
            <button className="button" type="submit" disabled={saving}>
              {saving ? "Saving…" : form.draft ? "Save draft" : "Publish term"}
            </button>
            {editing && (
              <>
                <button
                  className="text-button"
                  type="button"
                  disabled={saving || deletingSlug === form.slug}
                  onClick={() => void copyTermLink(form.slug)}
                >
                  Copy article link
                </button>
                <button
                  className="text-button glossary-delete-button"
                  type="button"
                  disabled={saving || deletingSlug === form.slug}
                  onClick={() => void deleteTerm({ slug: form.slug, term: form.term })}
                >
                  {deletingSlug === form.slug ? "Deleting…" : "Delete term"}
                </button>
              </>
            )}
          </div>
        </form>
      )}

      <section className="admin-card" aria-labelledby="glossary-list-heading">
        <div className="admin-card-heading">
          <h2 id="glossary-list-heading">Terms in your GitHub repository</h2>
          <button
            className="text-button"
            type="button"
            onClick={() => void loadTerms()}
            disabled={loading}
          >
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        {loading ? (
          <p className="admin-empty">Loading glossary terms…</p>
        ) : terms.length ? (
          <div className="admin-post-list">
            {terms.map((term) => (
              <article className="admin-post-row" key={term.slug}>
                <div>
                  <span className={`status-pill${term.draft ? " is-draft" : " is-published"}`}>
                    {term.draft ? "Draft" : "Published"}
                  </span>
                  <h3>{term.term}</h3>
                  <p>{term.description}</p>
                  <code className="glossary-admin-url">/glossary/{term.slug}</code>
                </div>
                <div className="admin-post-actions">
                  <button className="text-button" type="button" onClick={() => void copyTermLink(term.slug)}>
                    Copy link
                  </button>
                  <button className="text-button" type="button" onClick={() => editTerm(term)}>
                    Edit
                  </button>
                  <button
                    className="text-button glossary-delete-button"
                    type="button"
                    aria-label={`Delete ${term.term}`}
                    disabled={deletingSlug === term.slug}
                    onClick={() => void deleteTerm(term)}
                  >
                    {deletingSlug === term.slug ? "Deleting…" : "Delete"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="admin-empty">
            No terms yet. Create a term, then copy its internal link into an article.
          </p>
        )}
      </section>
    </div>
  );
}
