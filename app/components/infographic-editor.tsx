"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_INFOGRAPHIC_APPEARANCE,
  appendInfographicBlock,
  getInfographicBlocks,
  parseArticleInfographic,
  replaceInfographicBlock,
  serializeArticleInfographic,
  type ArticleInfographic,
  type InfographicAppearance,
  type InfographicType,
} from "@/lib/article-infographics";
import { ArticleMarkdown } from "./article-markdown-client";
import {
  FORMAT_LABELS,
  type PostFormat,
} from "@/lib/blog-taxonomy";
import { POST_FORMAT_TEMPLATES } from "@/lib/blog-templates";

const TEMPLATE_STORAGE_KEY = "mowarson-blog-format-templates";
const FORMAT_OPTIONS = Object.keys(FORMAT_LABELS) as PostFormat[];
const INFOGRAPHIC_LABELS: Record<InfographicType, string> = {
  "stat-grid": "Statistics grid",
  "process-steps": "Process steps",
  comparison: "Comparison",
  "bar-chart": "Bar chart",
};

function createInfographic(type: InfographicType): ArticleInfographic {
  const appearance = { ...DEFAULT_INFOGRAPHIC_APPEARANCE };
  switch (type) {
    case "stat-grid":
      return {
        type,
        title: "Key numbers",
        appearance,
        items: [
          { label: "Metric one", value: "42%", caption: "Add context" },
          { label: "Metric two", value: "3x", caption: "Add context" },
        ],
      };
    case "process-steps":
      return {
        type,
        title: "The process",
        appearance,
        steps: [
          { label: "Step one", detail: "Describe this step." },
          { label: "Step two", detail: "Describe this step." },
        ],
      };
    case "comparison":
      return {
        type,
        title: "Compare the options",
        appearance,
        leftTitle: "Before",
        leftItems: ["First point"],
        rightTitle: "After",
        rightItems: ["Improved point"],
      };
    case "bar-chart":
      return {
        type,
        title: "Performance breakdown",
        appearance,
        items: [
          { label: "Category one", value: 80, display: "80%" },
          { label: "Category two", value: 55, display: "55%" },
        ],
      };
  }
}

function readStoredTemplates(value: string | null): Partial<Record<PostFormat, string>> {
  if (!value) return {};
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Saved format templates have an invalid format.");
  }
  const templates: Partial<Record<PostFormat, string>> = {};
  for (const [format, template] of Object.entries(parsed)) {
    if (
      FORMAT_OPTIONS.includes(format as PostFormat) &&
      typeof template === "string" &&
      template.length <= 30_000
    ) {
      templates[format as PostFormat] = template;
    }
  }
  return templates;
}

export function InfographicEditor({
  body,
  format,
  onBodyChange,
}: {
  body: string;
  format: PostFormat;
  onBodyChange: (body: string) => void;
}) {
  const blocks = useMemo(() => getInfographicBlocks(body), [body]);
  const [draft, setDraft] = useState<ArticleInfographic | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [customTemplates, setCustomTemplates] = useState<
    Partial<Record<PostFormat, string>>
  >({});
  const [templatesLoaded, setTemplatesLoaded] = useState(false);
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const [templateFormat, setTemplateFormat] = useState<PostFormat>(format);
  const [templateDraft, setTemplateDraft] = useState("");
  const [templatePreview, setTemplatePreview] = useState(false);
  const [templateMessage, setTemplateMessage] = useState("");
  const [templateError, setTemplateError] = useState("");
  const [infographicError, setInfographicError] = useState("");

  useEffect(() => {
    try {
      setCustomTemplates(readStoredTemplates(window.localStorage.getItem(TEMPLATE_STORAGE_KEY)));
    } catch (cause) {
      setTemplateError(
        cause instanceof Error
          ? cause.message
          : "Saved format templates could not be loaded from this browser.",
      );
    } finally {
      setTemplatesLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!templatesLoaded) return;
    try {
      window.localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(customTemplates));
    } catch {
      setTemplateError("Format templates could not be saved in this browser.");
    }
  }, [customTemplates, templatesLoaded]);

  function openTemplateEditor() {
    setTemplateFormat(format);
    setTemplateDraft(customTemplates[format] ?? POST_FORMAT_TEMPLATES[format]);
    setTemplatePreview(false);
    setTemplateMessage("");
    setTemplateError("");
    setTemplateEditorOpen(true);
  }

  function changeTemplateFormat(nextFormat: PostFormat) {
    setTemplateFormat(nextFormat);
    setTemplateDraft(
      customTemplates[nextFormat] ?? POST_FORMAT_TEMPLATES[nextFormat],
    );
    setTemplatePreview(false);
    setTemplateMessage("");
    setTemplateError("");
  }

  function saveTemplate() {
    if (!templateDraft.trim()) {
      setTemplateError("A format template cannot be empty.");
      return;
    }
    if (templateDraft.length > 30_000) {
      setTemplateError("Keep format templates under 30,000 characters.");
      return;
    }
    setCustomTemplates((current) => ({ ...current, [templateFormat]: templateDraft }));
    setTemplateMessage(`${FORMAT_LABELS[templateFormat]} template saved in this browser.`);
    setTemplateError("");
  }

  function restoreTemplate() {
    setCustomTemplates((current) => {
      const next = { ...current };
      delete next[templateFormat];
      return next;
    });
    setTemplateDraft(POST_FORMAT_TEMPLATES[templateFormat]);
    setTemplateMessage(`${FORMAT_LABELS[templateFormat]} template restored to its default.`);
    setTemplateError("");
  }

  function applyTemplate() {
    const template =
      customTemplates[format] ?? POST_FORMAT_TEMPLATES[format];
    if (
      body.trim() &&
      !window.confirm(
        `Replace the current article content with the "${FORMAT_LABELS[format]}" template?`,
      )
    ) {
      return;
    }
    onBodyChange(template);
  }

  function startNew(type: InfographicType) {
    setDraft(createInfographic(type));
    setEditingIndex(null);
    setInfographicError("");
  }

  function startEditing(index: number) {
    const data = blocks[index]?.data;
    if (!data) {
      setInfographicError("This infographic has invalid data and cannot be edited.");
      return;
    }
    setDraft(data);
    setEditingIndex(index);
    setInfographicError("");
  }

  function saveInfographic() {
    if (!draft) return;
    const checkedDraft = parseArticleInfographic(draft);
    if (!checkedDraft) {
      setInfographicError("Check the required fields and infographic values.");
      return;
    }
    onBodyChange(
      editingIndex === null
        ? appendInfographicBlock(body, checkedDraft)
        : replaceInfographicBlock(
            body,
            editingIndex,
            serializeArticleInfographic(checkedDraft),
          ),
    );
    setDraft(null);
    setEditingIndex(null);
    setInfographicError("");
  }

  function deleteInfographic(index: number) {
    const data = blocks[index]?.data;
    const label = data?.title || (data ? INFOGRAPHIC_LABELS[data.type] : "invalid infographic");
    if (!window.confirm(`Remove "${label}" from this article?`)) return;
    onBodyChange(replaceInfographicBlock(body, index, null));
    if (editingIndex === index) {
      setDraft(null);
      setEditingIndex(null);
    }
    setInfographicError("");
  }

  function updateAppearance<K extends keyof InfographicAppearance>(
    key: K,
    value: InfographicAppearance[K],
  ) {
    setDraft((current) =>
      current
        ? { ...current, appearance: { ...current.appearance, [key]: value } }
        : current,
    );
  }

  function updateDraftField(
    field: "title" | "leftTitle" | "rightTitle",
    value: string,
  ) {
    if (field === "title") {
      setDraft((current) => (current ? { ...current, title: value } : current));
      return;
    }
    if (field === "leftTitle" || field === "rightTitle") {
      setDraft((current) =>
        current?.type === "comparison"
          ? { ...current, [field]: value }
          : current,
      );
    }
  }

  function updateStatItem(
    index: number,
    field: "label" | "value" | "caption",
    value: string,
  ) {
    setDraft((current) =>
      current?.type === "stat-grid"
        ? {
            ...current,
            items: current.items.map((item, itemIndex) =>
              itemIndex === index ? { ...item, [field]: value } : item,
            ),
          }
        : current,
    );
  }

  function updateStep(
    index: number,
    field: "label" | "detail",
    value: string,
  ) {
    setDraft((current) =>
      current?.type === "process-steps"
        ? {
            ...current,
            steps: current.steps.map((step, itemIndex) =>
              itemIndex === index ? { ...step, [field]: value } : step,
            ),
          }
        : current,
    );
  }

  function updateBar(
    index: number,
    field: "label" | "value" | "display",
    value: string,
  ) {
    setDraft((current) =>
      current?.type === "bar-chart"
        ? {
            ...current,
            items: current.items.map((item, itemIndex) =>
              itemIndex === index
                ? {
                    ...item,
                    [field]: field === "value" ? Math.max(0, Number(value) || 0) : value,
                  }
                : item,
            ),
          }
        : current,
    );
  }

  function updateComparisonItem(
    side: "left" | "right",
    index: number,
    value: string,
  ) {
    setDraft((current) => {
      if (current?.type !== "comparison") return current;
      const key = side === "left" ? "leftItems" : "rightItems";
      return {
        ...current,
        [key]: current[key].map((item, itemIndex) =>
          itemIndex === index ? value : item,
        ),
      };
    });
  }

  return (
    <details className="infographic-builder">
      <summary className="infographic-builder-summary">
        <strong>Infographics and format templates ({blocks.length})</strong>
      </summary>
      <div className="infographic-builder-content">
        <div className="infographic-builder-heading">
          <div>
            <p>Add visual blocks, edit their content and appearance, or save your own format templates.</p>
          </div>
          <button className="kb-chip" type="button" onClick={openTemplateEditor}>
            Configure format templates
          </button>
        </div>

        <div className="infographic-template-actions">
          <span className="media-help">Apply to article:</span>
          <button className="kb-chip" type="button" onClick={applyTemplate}>
            Apply {FORMAT_LABELS[format]} template
          </button>
        </div>

        <div className="infographic-add-actions" aria-label="Add infographic type">
          {(Object.keys(INFOGRAPHIC_LABELS) as InfographicType[]).map((type) => (
            <button
              className="kb-chip"
              type="button"
              key={type}
              disabled={Boolean(draft)}
              onClick={() => startNew(type)}
            >
              + {INFOGRAPHIC_LABELS[type]}
            </button>
          ))}
        </div>

        <div className="infographic-managed-list">
          <strong>Infographics in this article ({blocks.length})</strong>
          {blocks.length ? (
            blocks.map((block, index) => (
              <div className="infographic-managed-item" key={`${block.start}-${index}`}>
                <span>
                  {block.data
                    ? `${INFOGRAPHIC_LABELS[block.data.type]} · ${block.data.title || "Untitled"}`
                    : "Infographic with invalid data"}
                </span>
                <div>
                  <button
                    className="text-button"
                    type="button"
                    disabled={!block.data || Boolean(draft)}
                    onClick={() => startEditing(index)}
                  >
                    Edit
                  </button>
                  <button
                    className="text-button infographic-remove-button"
                    type="button"
                    disabled={Boolean(draft)}
                    onClick={() => deleteInfographic(index)}
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="media-help">No infographics yet. Choose a type above to add one.</p>
          )}
        </div>

        {draft && (
          <div className="infographic-form" aria-label="Edit infographic">
            <div className="infographic-form-heading">
              <strong>
                {editingIndex === null ? "Add" : "Edit"} {INFOGRAPHIC_LABELS[draft.type]}
              </strong>
              <button
                className="text-button"
                type="button"
                onClick={() => {
                  setDraft(null);
                  setEditingIndex(null);
                  setInfographicError("");
                }}
              >
                Close
              </button>
            </div>
            <label className="infographic-field">
              Title
              <input
                maxLength={120}
                value={draft.title}
                onChange={(event) => updateDraftField("title", event.target.value)}
              />
            </label>

            <fieldset className="infographic-appearance">
              <legend>Appearance</legend>
              <label className="infographic-field">
                Card style
                <select
                  value={draft.appearance.cardStyle}
                  onChange={(event) =>
                    updateAppearance(
                      "cardStyle",
                      event.target.value as InfographicAppearance["cardStyle"],
                    )
                  }
                >
                  <option value="soft">Soft</option>
                  <option value="outline">Outline</option>
                  <option value="solid">Solid accent</option>
                </select>
              </label>
              <label className="infographic-field">
                Accent color
                <input
                  type="color"
                  value={draft.appearance.accentColor}
                  onChange={(event) => updateAppearance("accentColor", event.target.value)}
                />
              </label>
              <label className="infographic-field">
                Background
                <input
                  type="color"
                  value={draft.appearance.backgroundColor}
                  onChange={(event) => updateAppearance("backgroundColor", event.target.value)}
                />
              </label>
              <label className="infographic-field">
                Card surface
                <input
                  type="color"
                  value={draft.appearance.surfaceColor}
                  onChange={(event) => updateAppearance("surfaceColor", event.target.value)}
                />
              </label>
              <label className="infographic-field">
                Text color
                <input
                  type="color"
                  value={draft.appearance.textColor}
                  onChange={(event) => updateAppearance("textColor", event.target.value)}
                />
              </label>
              {draft.type === "stat-grid" && (
                <label className="infographic-field">
                  Grid columns
                  <select
                    value={draft.appearance.columns}
                    onChange={(event) =>
                      updateAppearance(
                        "columns",
                        Number(event.target.value) as InfographicAppearance["columns"],
                      )
                    }
                  >
                    {[1, 2, 3, 4].map((columns) => (
                      <option key={columns} value={columns}>
                        {columns}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </fieldset>

            {draft.type === "stat-grid" && (
              <div className="infographic-form-list">
                <strong>Metrics</strong>
                {draft.items.map((item, index) => (
                  <div className="infographic-entry" key={index}>
                    <label className="infographic-field">
                      Label
                      <input
                        required
                        maxLength={100}
                        value={item.label}
                        onChange={(event) => updateStatItem(index, "label", event.target.value)}
                      />
                    </label>
                    <label className="infographic-field">
                      Value
                      <input
                        required
                        maxLength={60}
                        value={item.value}
                        onChange={(event) => updateStatItem(index, "value", event.target.value)}
                      />
                    </label>
                    <label className="infographic-field">
                      Caption
                      <input
                        maxLength={180}
                        value={item.caption}
                        onChange={(event) => updateStatItem(index, "caption", event.target.value)}
                      />
                    </label>
                    <button
                      className="text-button infographic-remove-button"
                      type="button"
                      onClick={() =>
                        setDraft((current) =>
                          current?.type === "stat-grid"
                            ? { ...current, items: current.items.filter((_, i) => i !== index) }
                            : current,
                        )
                      }
                    >
                      Remove metric
                    </button>
                  </div>
                ))}
                <button
                  className="kb-chip"
                  type="button"
                  disabled={draft.items.length >= 20}
                  onClick={() =>
                    setDraft((current) =>
                      current?.type === "stat-grid"
                        ? {
                            ...current,
                            items: [...current.items, { label: "", value: "", caption: "" }],
                          }
                        : current,
                    )
                  }
                >
                  + Add metric
                </button>
              </div>
            )}

            {draft.type === "process-steps" && (
              <div className="infographic-form-list">
                <strong>Steps</strong>
                {draft.steps.map((step, index) => (
                  <div className="infographic-entry" key={index}>
                    <label className="infographic-field">
                      Step title
                      <input
                        required
                        maxLength={100}
                        value={step.label}
                        onChange={(event) => updateStep(index, "label", event.target.value)}
                      />
                    </label>
                    <label className="infographic-field">
                      Description
                      <textarea
                        maxLength={300}
                        rows={2}
                        value={step.detail}
                        onChange={(event) => updateStep(index, "detail", event.target.value)}
                      />
                    </label>
                    <button
                      className="text-button infographic-remove-button"
                      type="button"
                      onClick={() =>
                        setDraft((current) =>
                          current?.type === "process-steps"
                            ? { ...current, steps: current.steps.filter((_, i) => i !== index) }
                            : current,
                        )
                      }
                    >
                      Remove step
                    </button>
                  </div>
                ))}
                <button
                  className="kb-chip"
                  type="button"
                  disabled={draft.steps.length >= 20}
                  onClick={() =>
                    setDraft((current) =>
                      current?.type === "process-steps"
                        ? { ...current, steps: [...current.steps, { label: "", detail: "" }] }
                        : current,
                    )
                  }
                >
                  + Add step
                </button>
              </div>
            )}

            {draft.type === "comparison" && (
              <div className="infographic-comparison-editor">
                {(["left", "right"] as const).map((side) => {
                  const titleKey = side === "left" ? "leftTitle" : "rightTitle";
                  const items = side === "left" ? draft.leftItems : draft.rightItems;
                  return (
                    <div className="infographic-form-list" key={side}>
                      <label className="infographic-field">
                        {side === "left" ? "Left" : "Right"} heading
                        <input
                          required
                          maxLength={100}
                          value={draft[titleKey]}
                          onChange={(event) => updateDraftField(titleKey, event.target.value)}
                        />
                      </label>
                      <strong>{side} points</strong>
                      {items.map((item, index) => (
                        <div className="infographic-entry" key={index}>
                          <label className="infographic-field">
                            Point
                            <input
                              required
                              maxLength={300}
                              value={item}
                              onChange={(event) =>
                                updateComparisonItem(side, index, event.target.value)
                              }
                            />
                          </label>
                          <button
                            className="text-button infographic-remove-button"
                            type="button"
                            onClick={() =>
                              setDraft((current) => {
                                if (current?.type !== "comparison") return current;
                                const key = side === "left" ? "leftItems" : "rightItems";
                                return {
                                  ...current,
                                  [key]: current[key].filter((_, i) => i !== index),
                                };
                              })
                            }
                          >
                            Remove point
                          </button>
                        </div>
                      ))}
                      <button
                        className="kb-chip"
                        type="button"
                        disabled={items.length >= 20}
                        onClick={() =>
                          setDraft((current) => {
                            if (current?.type !== "comparison") return current;
                            const key = side === "left" ? "leftItems" : "rightItems";
                            return { ...current, [key]: [...current[key], ""] };
                          })
                        }
                      >
                        + Add {side} point
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {draft.type === "bar-chart" && (
              <div className="infographic-form-list">
                <strong>Bars</strong>
                {draft.items.map((item, index) => (
                  <div className="infographic-entry" key={index}>
                    <label className="infographic-field">
                      Label
                      <input
                        required
                        maxLength={100}
                        value={item.label}
                        onChange={(event) => updateBar(index, "label", event.target.value)}
                      />
                    </label>
                    <label className="infographic-field">
                      Numeric value
                      <input
                        required
                        type="number"
                        min="0"
                        value={item.value}
                        onChange={(event) => updateBar(index, "value", event.target.value)}
                      />
                    </label>
                    <label className="infographic-field">
                      Display text
                      <input
                        maxLength={60}
                        placeholder="Optional; defaults to the value"
                        value={item.display}
                        onChange={(event) => updateBar(index, "display", event.target.value)}
                      />
                    </label>
                    <button
                      className="text-button infographic-remove-button"
                      type="button"
                      onClick={() =>
                        setDraft((current) =>
                          current?.type === "bar-chart"
                            ? { ...current, items: current.items.filter((_, i) => i !== index) }
                            : current,
                        )
                      }
                    >
                      Remove bar
                    </button>
                  </div>
                ))}
                <button
                  className="kb-chip"
                  type="button"
                  disabled={draft.items.length >= 20}
                  onClick={() =>
                    setDraft((current) =>
                      current?.type === "bar-chart"
                        ? {
                            ...current,
                            items: [...current.items, { label: "", value: 0, display: "" }],
                          }
                        : current,
                    )
                  }
                >
                  + Add bar
                </button>
              </div>
            )}

            <div className="infographic-draft-preview">
              <strong>Live infographic preview</strong>
              <div className="post-content">
                <ArticleMarkdown content={serializeArticleInfographic(draft)} />
              </div>
            </div>

            {infographicError && (
              <p className="admin-alert is-error" role="alert">
                {infographicError}
              </p>
            )}
            <div className="infographic-form-actions">
              <button className="button" type="button" onClick={saveInfographic}>
                {editingIndex === null ? "Add infographic to article" : "Update infographic"}
              </button>
              <span className="media-help">Add or update the block to save it in the article. Saving the article publishes the change.</span>
            </div>
          </div>
        )}

        {templateEditorOpen && (
          <div className="infographic-template-editor">
            <div className="infographic-form-heading">
              <strong>Configure article format templates</strong>
              <button
                className="text-button"
                type="button"
                onClick={() => setTemplateEditorOpen(false)}
              >
                Close
              </button>
            </div>
            <p className="media-help">
              Customize the starting Markdown for each article format. Templates are saved only in this browser; the article content itself is saved with the post.
            </p>
            <label className="infographic-field">
              Format
              <select
                value={templateFormat}
                onChange={(event) => changeTemplateFormat(event.target.value as PostFormat)}
              >
                {FORMAT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {FORMAT_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
            <div className="infographic-template-mode">
              <button
                className={`editor-mode-btn${!templatePreview ? " is-active" : ""}`}
                type="button"
                onClick={() => setTemplatePreview(false)}
              >
                Edit template
              </button>
              <button
                className={`editor-mode-btn${templatePreview ? " is-active" : ""}`}
                type="button"
                onClick={() => setTemplatePreview(true)}
              >
                Preview template
              </button>
            </div>
            {templatePreview ? (
              <div className="editor-preview post-content">
                <ArticleMarkdown content={templateDraft} />
              </div>
            ) : (
              <label className="infographic-field">
                Template Markdown
                <textarea
                  rows={16}
                  maxLength={30_000}
                  value={templateDraft}
                  onChange={(event) => setTemplateDraft(event.target.value)}
                />
              </label>
            )}
            {templateError && (
              <p className="admin-alert is-error" role="alert">
                {templateError}
              </p>
            )}
            {templateMessage && (
              <p className="admin-alert is-success" role="status">
                {templateMessage}
              </p>
            )}
            <div className="infographic-form-actions">
              <button className="button" type="button" onClick={saveTemplate}>
                Save {FORMAT_LABELS[templateFormat]} template
              </button>
              <button className="button button-outline" type="button" onClick={restoreTemplate}>
                Restore default
              </button>
            </div>
          </div>
        )}
      </div>
    </details>
  );
}
