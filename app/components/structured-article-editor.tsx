"use client";

import { useEffect, useRef, useState } from "react";
import { getVideoEmbedUrl, uploadArticleImage } from "@/lib/article-media";
import {
  createDefaultTable,
  isMarkdownTableStart,
  normalizeTableShape,
  parseMarkdownTableAt,
  serializeMarkdownTable,
  type ArticleTableData,
  type TableAlignment,
} from "@/lib/article-tables";
import {
  ARTICLE_FONT_FAMILIES,
  createCustomFontValue,
  getArticleFontStack,
} from "@/lib/article-text-styles";
import type { PostFormat } from "@/lib/blog-taxonomy";
import { createGlossarySlug } from "@/lib/glossary-slug";
import { InfographicEditor } from "./infographic-editor";

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
type GroupChildBlockData =
  | { type: "heading"; level: HeadingLevel; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "image"; alt: string; url: string; title: string }
  | { type: "video"; url: string; title: string }
  | ({ type: "table" } & ArticleTableData);
type GroupChildBlock = GroupChildBlockData & { id: string };

type ArticleBlockData =
  | { type: "heading"; level: HeadingLevel; text: string }
  | { type: "paragraph"; text: string }
  | { type: "link"; text: string; url: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "image"; alt: string; url: string; title: string }
  | { type: "video"; url: string; title: string }
  | ({ type: "table" } & ArticleTableData)
  | { type: "markdown"; source: string }
  | { type: "group"; children: GroupChildBlock[] };

type ArticleBlock = ArticleBlockData & { id: string };
type ImageBlock = Extract<ArticleBlockData, { type: "image" }>;
type BlockType = ArticleBlock["type"];
type InsertPosition = "start" | "end" | `after:${number}`;
type InlineTextStyle =
  | "bold"
  | "italic"
  | "underline"
  | "strikethrough"
  | "superscript"
  | "subscript"
  | "leftBar";
type InlineLinkStyle = { url: string; attributes: string };
type UploadedArticleFont = { id: string; name: string; url: string };
type InlineTextAppearance = { attributes: string };

const inlineTextStyles: {
  value: InlineTextStyle;
  label: string;
  buttonText: string;
}[] = [
  { value: "bold", label: "Bold", buttonText: "B" },
  { value: "italic", label: "Italic", buttonText: "I" },
  { value: "underline", label: "Underline", buttonText: "U" },
  { value: "strikethrough", label: "Strikethrough", buttonText: "S" },
  { value: "superscript", label: "Superscript", buttonText: "x²" },
  { value: "subscript", label: "Subscript", buttonText: "x₂" },
  {
    value: "leftBar",
    label: "Left bar callout format",
    buttonText: "┃ Left bar",
  },
];

function escapeUnmatchedBrackets(value: string): string {
  let depth = 0;
  let escaped = false;
  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (character === "\\") {
      escaped = true;
      continue;
    }
    if (character === "[") depth += 1;
    if (character === "]") {
      depth -= 1;
      if (depth < 0) {
        return value.replace(/\\/g, "\\\\").replace(/\]/g, "\\]");
      }
    }
  }
  return depth === 0
    ? value
    : value.replace(/\\/g, "\\\\").replace(/\]/g, "\\]");
}

interface TextStyleDirectiveRange {
  start: number;
  end: number;
  contentStart: number;
  contentEnd: number;
  attributes: string;
}

function findTextStyleDirectiveRange(
  value: string,
  selectionStart: number,
  selectionEnd: number,
): TextStyleDirectiveRange | null {
  const start = value.lastIndexOf(":text[", selectionStart);
  if (start < 0) return null;

  const contentStart = start + ":text[".length;
  let depth = 1;
  let escaped = false;
  let contentEnd = -1;

  for (let index = contentStart; index < value.length; index += 1) {
    const character = value[index];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (character === "\\") {
      escaped = true;
      continue;
    }
    if (character === "[") depth += 1;
    if (character === "]") {
      depth -= 1;
      if (depth === 0) {
        contentEnd = index;
        break;
      }
    }
  }

  if (
    contentEnd < 0 ||
    selectionStart < contentStart ||
    selectionEnd > contentEnd ||
    value[contentEnd + 1] !== "{"
  ) {
    return null;
  }

  const attributesEnd = value.indexOf("}", contentEnd + 2);
  if (attributesEnd < 0) return null;

  return {
    start,
    end: attributesEnd + 1,
    contentStart,
    contentEnd,
    attributes: value.slice(contentEnd + 2, attributesEnd),
  };
}

function InlineTextStyleControls({
  onApply,
  onApplyLink,
  onValidateLinkSelection,
  onApplyAppearance,
  message,
  selectedText,
  uploadedFonts,
  onUploadFont,
  uploadingFont,
  allowLink = true,
}: {
  onApply: (style: InlineTextStyle) => void;
  onApplyLink: (link: InlineLinkStyle) => void;
  onValidateLinkSelection?: () => string | null;
  onApplyAppearance: (appearance: InlineTextAppearance) => void;
  message?: string;
  selectedText: string;
  uploadedFonts: UploadedArticleFont[];
  onUploadFont: (file: File, name: string) => Promise<UploadedArticleFont>;
  uploadingFont: boolean;
  allowLink?: boolean;
}) {
  const [linkEditorOpen, setLinkEditorOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [createGlossaryEntry, setCreateGlossaryEntry] = useState(false);
  const [glossaryDescription, setGlossaryDescription] = useState("");
  const [glossaryDefinition, setGlossaryDefinition] = useState("");
  const [savingGlossaryEntry, setSavingGlossaryEntry] = useState(false);
  const [glossaryError, setGlossaryError] = useState("");
  const [glossaryMessage, setGlossaryMessage] = useState("");
  const [fontFace, setFontFace] = useState("system");
  const [customFontName, setCustomFontName] = useState("");
  const [fontName, setFontName] = useState("");
  const [fontFile, setFontFile] = useState<File | null>(null);
  const [fontUploadError, setFontUploadError] = useState("");
  const fontFileInputRef = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState(18);
  const [color, setColor] = useState("#1d4ed8");
  const [weight, setWeight] = useState(400);
  const [italic, setItalic] = useState(false);
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const [backgroundColor, setBackgroundColor] = useState("#dbeafe");
  const [boxShape, setBoxShape] = useState<"rounded" | "square" | "pill">("rounded");
  const [boxSize, setBoxSize] = useState<"small" | "medium" | "large">("small");

  const selectedUploadedFont = uploadedFonts.find(
    (font) => fontFace === `uploaded:${font.id}`,
  );
  const customFontValue =
    fontFace === "custom" ? createCustomFontValue(customFontName) : null;
  const previewFontValue =
    fontFace === "custom" ? customFontValue ?? "system" : fontFace;
  const previewStyle = {
    fontFamily: getArticleFontStack(previewFontValue) ?? undefined,
    fontSize: `${size}px`,
    fontWeight: weight,
    fontStyle: italic ? "italic" : "normal",
    color,
    fontSynthesis: "weight style",
    ...(backgroundEnabled
      ? {
          backgroundColor,
          borderRadius:
            boxShape === "pill" ? "999px" : boxShape === "rounded" ? "0.55rem" : "0",
          padding:
            boxSize === "large"
              ? "0.3em 0.65em"
              : boxSize === "medium"
                ? "0.2em 0.5em"
                : "0.12em 0.38em",
        }
      : {}),
  };

  function getStyleAttributes(): string | null {
    let fontValue = fontFace;
    if (fontFace === "custom") {
      if (!customFontValue) {
        setFontUploadError("Enter a valid installed font name.");
        return null;
      }
      fontValue = customFontValue;
    } else if (fontFace.startsWith("uploaded:")) {
      if (!selectedUploadedFont) {
        setFontUploadError("The selected uploaded font is no longer available.");
        return null;
      }
    } else if (fontFace === "upload") {
      setFontUploadError("Upload a font file or select another font face.");
      return null;
    }

    if (!Number.isInteger(size) || size < 8 || size > 72) {
      setFontUploadError("Choose a font size between 8 and 72 pixels.");
      return null;
    }

    const fontAttributes = selectedUploadedFont
      ? ` fontUrl="${selectedUploadedFont.url}" fontName="${encodeURIComponent(selectedUploadedFont.name)}"`
      : "";
    const backgroundAttributes = backgroundEnabled
      ? ` background="${backgroundColor}" shape="${boxShape}" boxSize="${boxSize}"`
      : "";
    setFontUploadError("");
    return `font="${fontValue}"${fontAttributes} size="${size}" color="${color}" weight="${weight}" italic="${italic}"${backgroundAttributes}`;
  }

  async function applyLink() {
    const attributes = getStyleAttributes();
    if (!attributes) return;

    if (!createGlossaryEntry) {
      setGlossaryError("");
      setGlossaryMessage("");
      onApplyLink({ url: linkUrl, attributes });
      return;
    }

    const selectionError = onValidateLinkSelection?.();
    if (selectionError) {
      setGlossaryError(selectionError);
      return;
    }

    const term = selectedText.trim();
    if (!term) {
      setGlossaryError("Select the technical term in the text before creating its glossary page.");
      return;
    }
    if (term.length > 100) {
      setGlossaryError("Keep glossary terms to 100 characters or fewer.");
      return;
    }
    if (/\r?\n/.test(term)) {
      setGlossaryError("Select a single-line phrase for the glossary term.");
      return;
    }

    const slug = createGlossarySlug(term);
    if (!slug) {
      setGlossaryError("This selection cannot be used to create a glossary URL.");
      return;
    }

    setSavingGlossaryEntry(true);
    setGlossaryError("");
    setGlossaryMessage("");
    try {
      const listResponse = await fetch("/api/admin/glossary", { cache: "no-store" });
      const listResult = await listResponse.json();
      if (!listResponse.ok) {
        throw new Error(listResult.error || "Could not check existing glossary terms.");
      }

      const existingTerm = Array.isArray(listResult.terms)
        ? listResult.terms.find(
            (entry: { slug?: unknown }) => entry.slug === slug,
          )
        : undefined;
      const trimmedDescription = glossaryDescription.trim();
      const trimmedDefinition = glossaryDefinition.trim();
      if (existingTerm) {
        if (
          typeof existingTerm.term !== "string" ||
          existingTerm.term.trim().toLocaleLowerCase() !== term.toLocaleLowerCase()
        ) {
          throw new Error(
            `The glossary URL "/glossary/${slug}" is already used by another term.`,
          );
        }
        if (existingTerm.draft === true) {
          throw new Error(
            "This glossary term is still a draft. Publish it in the Glossary admin tab before linking to it.",
          );
        }
        if (Boolean(trimmedDescription) !== Boolean(trimmedDefinition)) {
          throw new Error(
            "Enter both a short definition and full definition to update this glossary term, or leave both blank to link to the existing definition.",
          );
        }
        if (trimmedDescription && trimmedDefinition) {
          const updateResponse = await fetch("/api/admin/glossary", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              slug,
              term,
              description: trimmedDescription,
              body: trimmedDefinition,
              draft: false,
            }),
          });
          const updateResult = await updateResponse.json();
          if (!updateResponse.ok) {
            throw new Error(
              updateResult.error || "The glossary term could not be updated.",
            );
          }
          setGlossaryMessage("Glossary term updated and selected text linked to it.");
        } else {
          setGlossaryMessage("Linked the selection to its existing glossary page.");
        }
        setLinkUrl(`/glossary/${slug}`);
        setGlossaryDescription("");
        setGlossaryDefinition("");
        setCreateGlossaryEntry(false);
        onApplyLink({ url: `/glossary/${slug}`, attributes });
        return;
      }

      if (!trimmedDescription) {
        throw new Error("Add a short definition before creating this glossary page.");
      }
      if (!trimmedDefinition) {
        throw new Error("Add the full definition before creating this glossary page.");
      }

      const response = await fetch("/api/admin/glossary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          term,
          description: trimmedDescription,
          body: trimmedDefinition,
          draft: false,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "The glossary page could not be created.");
      }

      setLinkUrl(`/glossary/${slug}`);
      setGlossaryMessage("Glossary page created and selected text linked to it.");
      setGlossaryDescription("");
      setGlossaryDefinition("");
      setCreateGlossaryEntry(false);
      onApplyLink({ url: `/glossary/${slug}`, attributes });
    } catch (cause) {
      setGlossaryError(
        cause instanceof Error ? cause.message : "The glossary page could not be created.",
      );
    } finally {
      setSavingGlossaryEntry(false);
    }
  }

  async function uploadFont() {
    if (!fontFile || !fontName.trim()) {
      setFontUploadError("Enter a font name and choose a font file.");
      return;
    }

    setFontUploadError("");
    try {
      const uploadedFont = await onUploadFont(fontFile, fontName.trim());
      setFontFace(`uploaded:${uploadedFont.id}`);
      setFontFile(null);
      setFontName("");
      if (fontFileInputRef.current) fontFileInputRef.current.value = "";
    } catch (cause) {
      setFontUploadError(
        cause instanceof Error ? cause.message : "The font could not be uploaded.",
      );
    }
  }

  return (
    <div className="structured-inline-formatting">
      {selectedUploadedFont && (
        <style>
          {`@font-face{font-family:"article-font-${selectedUploadedFont.id}";src:url("${selectedUploadedFont.url}");font-weight:400;font-display:swap;}`}
        </style>
      )}
      <div className="structured-inline-formatting-actions" role="group" aria-label="Inline text formatting">
        {inlineTextStyles.map((style) => (
          <button
            key={style.value}
            type="button"
            aria-label={style.label}
            title={style.label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onApply(style.value)}
          >
            {style.buttonText}
          </button>
        ))}
        {allowLink && (
          <button
            type="button"
            aria-label="Create link for selected text"
            title="Create link"
            aria-expanded={linkEditorOpen}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setLinkEditorOpen((open) => !open);
              setCreateGlossaryEntry(false);
              setGlossaryError("");
              setGlossaryMessage("");
            }}
          >
            Link
          </button>
        )}
      </div>
      <div className="structured-text-style-fields">
        <label>
          Font face
          <select
            value={fontFace}
            onChange={(event) => {
              setFontFace(event.target.value);
              setFontUploadError("");
            }}
          >
            {ARTICLE_FONT_FAMILIES.map((font) => (
              <option key={font.value} value={font.value}>
                {font.label}
              </option>
            ))}
            {uploadedFonts.map((font) => (
              <option key={font.id} value={`uploaded:${font.id}`}>
                {font.name} (uploaded)
              </option>
            ))}
            <option value="custom">Installed font…</option>
            <option value="upload">Upload a font…</option>
          </select>
        </label>
        {fontFace === "custom" && (
          <label>
            Installed font name
            <input
              value={customFontName}
              maxLength={50}
              placeholder="Aptos"
              onChange={(event) => setCustomFontName(event.target.value)}
            />
          </label>
        )}
        {fontFace === "upload" && (
          <div className="structured-font-upload">
            <label>
              Font name
              <input
                value={fontName}
                maxLength={60}
                placeholder="My Brand Font"
                onChange={(event) => setFontName(event.target.value)}
              />
            </label>
            <label>
              Choose font file
              <input
                ref={fontFileInputRef}
                type="file"
                accept=".woff2,.woff,.ttf,.otf,font/woff2,font/woff,font/ttf,font/otf"
                disabled={uploadingFont}
                onChange={(event) => setFontFile(event.target.files?.[0] ?? null)}
              />
            </label>
            <button
              type="button"
              disabled={uploadingFont || !fontName.trim() || !fontFile}
              onClick={() => void uploadFont()}
            >
              {uploadingFont ? "Uploading font…" : "Upload font"}
            </button>
            <span className="media-help">WOFF2, WOFF, TTF, or OTF; max 8 MB.</span>
          </div>
        )}
        <label>
          Size (px)
          <input
            type="number"
            min={8}
            max={72}
            value={size}
            onChange={(event) => setSize(Number(event.target.value))}
          />
        </label>
        <label>
          Weight
          <select
            value={weight}
            onChange={(event) => setWeight(Number(event.target.value))}
          >
            {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((value) => (
              <option key={value} value={value}>
                {value === 400 ? "Normal" : value === 700 ? "Bold" : `Weight ${value}`} ({value})
              </option>
            ))}
          </select>
        </label>
        <label>
          Text color
          <input type="color" value={color} onChange={(event) => setColor(event.target.value)} />
        </label>
        <label className="structured-text-style-toggle">
          <input
            type="checkbox"
            checked={italic}
            onChange={(event) => setItalic(event.target.checked)}
          />
          Italic
        </label>
        <label className="structured-text-style-toggle">
          <input
            type="checkbox"
            checked={backgroundEnabled}
            onChange={(event) => setBackgroundEnabled(event.target.checked)}
          />
          Background box
        </label>
        {backgroundEnabled && (
          <>
            <label>
              Background color
              <input
                type="color"
                value={backgroundColor}
                onChange={(event) => setBackgroundColor(event.target.value)}
              />
            </label>
            <label>
              Box shape
              <select
                value={boxShape}
                onChange={(event) =>
                  setBoxShape(event.target.value as "rounded" | "square" | "pill")
                }
              >
                <option value="rounded">Rounded</option>
                <option value="square">Square</option>
                <option value="pill">Pill</option>
              </select>
            </label>
            <label>
              Box size
              <select
                value={boxSize}
                onChange={(event) =>
                  setBoxSize(event.target.value as "small" | "medium" | "large")
                }
              >
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
              </select>
            </label>
          </>
        )}
        <button type="button" onClick={() => {
          const attributes = getStyleAttributes();
          if (attributes) onApplyAppearance({ attributes });
        }}>
          Apply style to selection
        </button>
      </div>
      {allowLink && linkEditorOpen && (
        <div className="structured-inline-link-editor">
          <label className="structured-glossary-toggle">
            <input
              type="checkbox"
              checked={createGlossaryEntry}
              onChange={(event) => {
                setCreateGlossaryEntry(event.target.checked);
                setGlossaryError("");
                setGlossaryMessage("");
              }}
            />
            Glossary term
          </label>
          {createGlossaryEntry ? (
            <div className="structured-glossary-fields">
              <p>
                Selected term: <strong>{selectedText || "Select a phrase in the text first."}</strong>
              </p>
              {selectedText.trim() && createGlossarySlug(selectedText.trim()) && (
                <p>
                  Glossary URL: <code>/glossary/{createGlossarySlug(selectedText.trim())}</code>
                </p>
              )}
              <label>
                Short definition
                <textarea
                  maxLength={300}
                  rows={2}
                  value={glossaryDescription}
                  onChange={(event) => setGlossaryDescription(event.target.value)}
                  placeholder="Write a concise, plain-language meaning."
                />
              </label>
              <label>
                Full definition (Markdown supported)
                <textarea
                  maxLength={50000}
                  rows={5}
                  value={glossaryDefinition}
                  onChange={(event) => setGlossaryDefinition(event.target.value)}
                  placeholder="Write the full meaning and examples for this term."
                />
              </label>
              <span className="structured-inline-formatting-help">
                Write the meaning yourself. If this term is already published, leave definitions blank to link to it or fill both to update it.
              </span>
            </div>
          ) : (
            <label>
              Link destination
              <input
                type="text"
                value={linkUrl}
                placeholder="https://example.com or /articles/your-post"
                onChange={(event) => setLinkUrl(event.target.value)}
              />
            </label>
          )}
          <button
            type="button"
            disabled={savingGlossaryEntry}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => void applyLink()}
          >
            {savingGlossaryEntry
              ? "Saving glossary page…"
              : createGlossaryEntry
                ? "Create glossary page and link"
                : "Add link with current style"}
          </button>
          {glossaryError && (
            <span className="structured-inline-formatting-message" role="alert">
              {glossaryError}
            </span>
          )}
          {glossaryMessage && (
            <span className="structured-inline-formatting-success" role="status">
              {glossaryMessage}
            </span>
          )}
        </div>
      )}
      <div className="text-style-preview-disclosure">
        <button
          type="button"
          className="text-style-preview-toggle"
          aria-expanded={previewOpen}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setPreviewOpen((open) => !open)}
        >
          {previewOpen ? "▾ Hide live style preview" : "▸ Show live style preview"}
        </button>
        {previewOpen && (
          <div className="text-style-preview" aria-live="polite">
            <div className="text-style-preview-heading">
              <div>
                <strong>Live style preview</strong>
                <span>Select text and adjust these options before applying.</span>
              </div>
              <span className="text-style-preview-size">{size}px</span>
            </div>
            <div className="text-style-preview-swatch">
              <span style={previewStyle}>
                {selectedText || "Your selected phrase will preview here."}
              </span>
            </div>
          </div>
        )}
      </div>
      {fontUploadError ? (
        <span className="structured-inline-formatting-message" role="alert">
          {fontUploadError}
        </span>
      ) : message ? (
        <span className="structured-inline-formatting-message" role="status">
          {message}
        </span>
      ) : (
        <span className="structured-inline-formatting-help">
          Select text, then apply a style or create a link.
        </span>
      )}
    </div>
  );
}

type ActiveTableCell =
  | { kind: "header"; col: number }
  | { kind: "cell"; row: number; col: number };

function TableBlockEditor({
  blockId,
  table,
  onChange,
  textAreaRefs,
  selectedTextByBlock,
  textStyleErrors,
  rememberBlockSelection,
  onApplyStyle,
  onApplyLink,
  onValidateLinkSelection,
  onApplyAppearance,
  uploadedFonts,
  onUploadFont,
  uploadingFont,
}: {
  blockId: string;
  table: ArticleTableData;
  onChange: (next: ArticleTableData) => void;
  textAreaRefs: React.MutableRefObject<Map<string, HTMLTextAreaElement>>;
  selectedTextByBlock: Record<string, string>;
  textStyleErrors: Record<string, string>;
  rememberBlockSelection: (
    blockId: string,
    value: string,
    textarea: HTMLTextAreaElement,
  ) => void;
  onApplyStyle: (
    cellKey: string,
    cellValue: string,
    style: InlineTextStyle,
    onValueChange: (value: string) => void,
  ) => void;
  onApplyLink: (
    cellKey: string,
    cellValue: string,
    link: InlineLinkStyle,
    onValueChange: (value: string) => void,
  ) => void;
  onValidateLinkSelection: (cellKey: string, cellValue: string) => string | null;
  onApplyAppearance: (
    cellKey: string,
    cellValue: string,
    appearance: InlineTextAppearance,
    onValueChange: (value: string) => void,
  ) => void;
  uploadedFonts: UploadedArticleFont[];
  onUploadFont: (file: File, name: string) => Promise<UploadedArticleFont>;
  uploadingFont: boolean;
}) {
  const normalized = normalizeTableShape(table);
  const [activeCell, setActiveCell] = useState<ActiveTableCell>({
    kind: "header",
    col: 0,
  });
  const [formattingOpen, setFormattingOpen] = useState(true);

  const safeActiveCell: ActiveTableCell =
    activeCell.kind === "header"
      ? {
          kind: "header",
          col: Math.min(activeCell.col, normalized.headers.length - 1),
        }
      : {
          kind: "cell",
          row: Math.min(activeCell.row, normalized.rows.length - 1),
          col: Math.min(activeCell.col, normalized.headers.length - 1),
        };

  const activeCellKey =
    safeActiveCell.kind === "header"
      ? `${blockId}:h:${safeActiveCell.col}`
      : `${blockId}:r:${safeActiveCell.row}:${safeActiveCell.col}`;

  const activeCellValue =
    safeActiveCell.kind === "header"
      ? normalized.headers[safeActiveCell.col] ?? ""
      : normalized.rows[safeActiveCell.row]?.[safeActiveCell.col] ?? "";

  function updateCellValue(target: ActiveTableCell, rawValue: string) {
    const cleanValue = rawValue.replace(/\r?\n/g, " ");
    if (target.kind === "header") {
      onChange({
        ...normalized,
        headers: normalized.headers.map((header, idx) =>
          idx === target.col ? cleanValue : header,
        ),
      });
      return;
    }
    onChange({
      ...normalized,
      rows: normalized.rows.map((row, rowIdx) =>
        rowIdx === target.row
          ? row.map((cell, colIdx) => (colIdx === target.col ? cleanValue : cell))
          : row,
      ),
    });
  }

  function addColumn() {
    const nextColNumber = normalized.headers.length + 1;
    onChange({
      headers: [...normalized.headers, `Column ${nextColNumber}`],
      alignments: [...normalized.alignments, null],
      rows: normalized.rows.map((row) => [...row, ""]),
    });
  }

  function removeColumn(colIndex: number) {
    if (normalized.headers.length <= 1) return;
    onChange({
      headers: normalized.headers.filter((_, idx) => idx !== colIndex),
      alignments: normalized.alignments.filter((_, idx) => idx !== colIndex),
      rows: normalized.rows.map((row) => row.filter((_, idx) => idx !== colIndex)),
    });
    setActiveCell((current) => {
      const nextCol =
        current.col > colIndex
          ? current.col - 1
          : Math.min(current.col, normalized.headers.length - 2);
      return current.kind === "header"
        ? { kind: "header", col: Math.max(0, nextCol) }
        : { ...current, col: Math.max(0, nextCol) };
    });
  }

  function moveColumn(colIndex: number, offset: -1 | 1) {
    const target = colIndex + offset;
    if (target < 0 || target >= normalized.headers.length) return;
    const swap = <T,>(items: T[]): T[] => {
      const next = [...items];
      [next[colIndex], next[target]] = [next[target], next[colIndex]];
      return next;
    };
    onChange({
      headers: swap(normalized.headers),
      alignments: swap(normalized.alignments),
      rows: normalized.rows.map(swap),
    });
    setActiveCell((current) => {
      const nextCol =
        current.col === colIndex ? target : current.col === target ? colIndex : current.col;
      return current.kind === "header"
        ? { kind: "header", col: nextCol }
        : { ...current, col: nextCol };
    });
  }

  function updateAlignment(colIndex: number, alignment: TableAlignment) {
    onChange({
      ...normalized,
      alignments: normalized.alignments.map((current, idx) =>
        idx === colIndex ? alignment : current,
      ),
    });
  }

  function addRow() {
    onChange({
      ...normalized,
      rows: [...normalized.rows, Array(normalized.headers.length).fill("")],
    });
  }

  function removeRow(rowIndex: number) {
    if (normalized.rows.length <= 1) return;
    onChange({
      ...normalized,
      rows: normalized.rows.filter((_, idx) => idx !== rowIndex),
    });
    setActiveCell((current) => {
      if (current.kind !== "cell") return current;
      const nextRow =
        current.row > rowIndex
          ? current.row - 1
          : Math.min(current.row, normalized.rows.length - 2);
      return { ...current, row: Math.max(0, nextRow) };
    });
  }

  function moveRow(rowIndex: number, offset: -1 | 1) {
    const target = rowIndex + offset;
    if (target < 0 || target >= normalized.rows.length) return;
    const nextRows = [...normalized.rows];
    [nextRows[rowIndex], nextRows[target]] = [nextRows[target], nextRows[rowIndex]];
    onChange({
      ...normalized,
      rows: nextRows,
    });
    setActiveCell((current) => {
      if (current.kind !== "cell") return current;
      const nextRow =
        current.row === rowIndex ? target : current.row === target ? rowIndex : current.row;
      return { ...current, row: nextRow };
    });
  }

  return (
    <div className="structured-table-editor">
      <div className="structured-table-toolbar">
        <div className="structured-table-toolbar-buttons">
          <button type="button" className="kb-chip" onClick={addColumn}>
            + Add column
          </button>
          <button type="button" className="kb-chip" onClick={addRow}>
            + Add row
          </button>
          <button
            type="button"
            className={`kb-chip${formattingOpen ? " is-active" : ""}`}
            aria-expanded={formattingOpen}
            onClick={() => setFormattingOpen((open) => !open)}
          >
            {formattingOpen ? "Hide text & link formatting" : "Show text & link formatting"}
          </button>
        </div>
        <span className="structured-table-meta">
          {normalized.headers.length} columns · {normalized.rows.length} rows
        </span>
      </div>

      {formattingOpen && (
        <div className="structured-table-formatting">
          <p className="structured-inline-formatting-help">
            Formatting target:{" "}
            <strong>
              {safeActiveCell.kind === "header"
                ? `Header column ${safeActiveCell.col + 1}`
                : `Row ${safeActiveCell.row + 1}, column ${safeActiveCell.col + 1}`}
            </strong>
          </p>
          <InlineTextStyleControls
            onApply={(style) =>
              onApplyStyle(activeCellKey, activeCellValue, style, (value) =>
                updateCellValue(safeActiveCell, value),
              )
            }
            onApplyLink={(link) =>
              onApplyLink(activeCellKey, activeCellValue, link, (value) =>
                updateCellValue(safeActiveCell, value),
              )
            }
            onValidateLinkSelection={() =>
              onValidateLinkSelection(activeCellKey, activeCellValue)
            }
            onApplyAppearance={(appearance) =>
              onApplyAppearance(activeCellKey, activeCellValue, appearance, (value) =>
                updateCellValue(safeActiveCell, value),
              )
            }
            message={textStyleErrors[activeCellKey]}
            selectedText={selectedTextByBlock[activeCellKey] ?? ""}
            uploadedFonts={uploadedFonts}
            onUploadFont={onUploadFont}
            uploadingFont={uploadingFont}
          />
        </div>
      )}

      <div className="structured-table-scroll">
        <table className="structured-table-grid">
          <thead>
            <tr>
              {normalized.headers.map((header, colIndex) => {
                const cellKey = `${blockId}:h:${colIndex}`;
                const alignValue = normalized.alignments[colIndex] ?? "left";
                const isActiveCell =
                  safeActiveCell.kind === "header" && safeActiveCell.col === colIndex;
                return (
                  <th
                    key={`header-${colIndex}`}
                    className={isActiveCell ? "is-active-cell" : undefined}
                  >
                    <div className="structured-table-col-head">
                      <select
                        aria-label={`Column ${colIndex + 1} alignment`}
                        value={alignValue}
                        onChange={(event) => {
                          const value = event.target.value;
                          updateAlignment(
                            colIndex,
                            value === "center" || value === "right" ? value : null,
                          );
                        }}
                      >
                        <option value="left">Align left</option>
                        <option value="center">Align center</option>
                        <option value="right">Align right</option>
                      </select>
                      <div className="structured-table-col-actions">
                        <button
                          type="button"
                          aria-label={`Move column ${colIndex + 1} left`}
                          disabled={colIndex === 0}
                          onClick={() => moveColumn(colIndex, -1)}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          aria-label={`Move column ${colIndex + 1} right`}
                          disabled={colIndex === normalized.headers.length - 1}
                          onClick={() => moveColumn(colIndex, 1)}
                        >
                          →
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove column ${colIndex + 1}`}
                          disabled={normalized.headers.length <= 1}
                          onClick={() => removeColumn(colIndex)}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    <textarea
                      ref={(element) => {
                        if (element) textAreaRefs.current.set(cellKey, element);
                        else textAreaRefs.current.delete(cellKey);
                      }}
                      rows={1}
                      aria-label={`Column ${colIndex + 1} header`}
                      placeholder={`Header ${colIndex + 1}`}
                      value={header}
                      onFocus={(event) => {
                        setActiveCell({ kind: "header", col: colIndex });
                        rememberBlockSelection(cellKey, header, event.currentTarget);
                      }}
                      onSelect={(event) => {
                        setActiveCell({ kind: "header", col: colIndex });
                        rememberBlockSelection(cellKey, header, event.currentTarget);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.preventDefault();
                      }}
                      onChange={(event) => {
                        setActiveCell({ kind: "header", col: colIndex });
                        rememberBlockSelection(
                          cellKey,
                          event.target.value,
                          event.currentTarget,
                        );
                        updateCellValue({ kind: "header", col: colIndex }, event.target.value);
                      }}
                    />
                  </th>
                );
              })}
              <th className="structured-table-row-actions-head" aria-label="Row actions">
                Row
              </th>
            </tr>
          </thead>
          <tbody>
            {normalized.rows.map((row, rowIndex) => (
              <tr key={`row-${rowIndex}`}>
                {row.map((cell, colIndex) => {
                  const cellKey = `${blockId}:r:${rowIndex}:${colIndex}`;
                  const isActiveCell =
                    safeActiveCell.kind === "cell" &&
                    safeActiveCell.row === rowIndex &&
                    safeActiveCell.col === colIndex;
                  return (
                    <td
                      key={`cell-${rowIndex}-${colIndex}`}
                      className={isActiveCell ? "is-active-cell" : undefined}
                    >
                      <textarea
                        ref={(element) => {
                          if (element) textAreaRefs.current.set(cellKey, element);
                          else textAreaRefs.current.delete(cellKey);
                        }}
                        rows={2}
                        aria-label={`Row ${rowIndex + 1}, column ${colIndex + 1}`}
                        placeholder="Enter data…"
                        value={cell}
                        onFocus={(event) => {
                          setActiveCell({ kind: "cell", row: rowIndex, col: colIndex });
                          rememberBlockSelection(cellKey, cell, event.currentTarget);
                        }}
                        onSelect={(event) => {
                          setActiveCell({ kind: "cell", row: rowIndex, col: colIndex });
                          rememberBlockSelection(cellKey, cell, event.currentTarget);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") event.preventDefault();
                        }}
                        onChange={(event) => {
                          setActiveCell({ kind: "cell", row: rowIndex, col: colIndex });
                          rememberBlockSelection(
                            cellKey,
                            event.target.value,
                            event.currentTarget,
                          );
                          updateCellValue(
                            { kind: "cell", row: rowIndex, col: colIndex },
                            event.target.value,
                          );
                        }}
                      />
                    </td>
                  );
                })}
                <td className="structured-table-row-actions">
                  <button
                    type="button"
                    aria-label={`Move row ${rowIndex + 1} up`}
                    disabled={rowIndex === 0}
                    onClick={() => moveRow(rowIndex, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Move row ${rowIndex + 1} down`}
                    disabled={rowIndex === normalized.rows.length - 1}
                    onClick={() => moveRow(rowIndex, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove row ${rowIndex + 1}`}
                    disabled={normalized.rows.length <= 1}
                    onClick={() => removeRow(rowIndex)}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function isBlockStart(line: string): boolean {
  return (
    /^ {0,3}(?:#{1,6}\s|```|>\s?|(?:[-+*]|\d+\.)\s|---+\s*$)/.test(line) ||
    /^!\[.*\]\(/.test(line) ||
    /^\[[^\]]+\]\([^)]+\)$/.test(line) ||
    /^\s*<!--/.test(line)
  );
}

function isGroupChild(block: ArticleBlock): block is GroupChildBlock {
  return (
    block.type === "heading" ||
    block.type === "paragraph" ||
    block.type === "list" ||
    block.type === "quote" ||
    block.type === "image" ||
    block.type === "video" ||
    block.type === "table"
  );
}

function createGroupChildBlock(
  type: GroupChildBlock["type"],
  id = crypto.randomUUID(),
): GroupChildBlock {
  if (type === "heading") return { id, type, level: 2, text: "" };
  if (type === "list") return { id, type, ordered: false, items: [""] };
  if (type === "image") return { id, type, alt: "", url: "", title: "" };
  if (type === "video") return { id, type, url: "", title: "" };
  if (type === "table") return { id, type, ...createDefaultTable() };
  return { id, type, text: "" };
}

function parseMarkdownBlocks(source: string): ArticleBlock[] {
  const lines = source.split(/\r?\n/);
  const blocks: ArticleBlockData[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (/^ {0,3}:::article-content\s*$/.test(line)) {
      const groupStart = index;
      const contentLines: string[] = [];
      let closed = false;
      index += 1;
      while (index < lines.length) {
        if (/^ {0,3}:::\s*$/.test(lines[index])) {
          closed = true;
          index += 1;
          break;
        }
        contentLines.push(lines[index]);
        index += 1;
      }

      if (!closed) {
        blocks.push({ type: "markdown", source: lines.slice(groupStart).join("\n") });
        continue;
      }

      const children = parseMarkdownBlocks(contentLines.join("\n"));
      if (children.every(isGroupChild)) {
        blocks.push({ type: "group", children });
      } else {
        blocks.push({
          type: "markdown",
          source: lines.slice(groupStart, index).join("\n"),
        });
      }
      continue;
    }

    if (/^ {0,3}```video\s*$/i.test(line)) {
      const codeLines = [line];
      let closed = false;
      index += 1;
      while (index < lines.length) {
        codeLines.push(lines[index]);
        if (/^ {0,3}```/.test(lines[index])) {
          closed = true;
          index += 1;
          break;
        }
        index += 1;
      }

      if (closed) {
        try {
          const parsed: unknown = JSON.parse(codeLines.slice(1, -1).join("\n"));
          if (
            parsed &&
            typeof parsed === "object" &&
            !Array.isArray(parsed) &&
            "url" in parsed &&
            typeof parsed.url === "string"
          ) {
            blocks.push({
              type: "video",
              url: parsed.url,
              title: "title" in parsed && typeof parsed.title === "string"
                ? parsed.title
                : "",
            });
            continue;
          }
        } catch {
          blocks.push({ type: "markdown", source: codeLines.join("\n") });
          continue;
        }
      }
      blocks.push({ type: "markdown", source: codeLines.join("\n") });
      continue;
    }

    if (/^ {0,3}```/.test(line)) {
      const codeLines = [line];
      index += 1;
      while (index < lines.length) {
        codeLines.push(lines[index]);
        if (/^ {0,3}```/.test(lines[index])) {
          index += 1;
          break;
        }
        index += 1;
      }
      blocks.push({ type: "markdown", source: codeLines.join("\n") });
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      blocks.push({
        type: "heading",
        level: heading[1].length as HeadingLevel,
        text: heading[2],
      });
      index += 1;
      continue;
    }

    const image = line.match(/^!\[(.*)\]\((\S+?)(?:\s+"(.*)")?\)$/);
    if (image) {
      blocks.push({
        type: "image",
        alt: image[1].replace(/\\(.)/g, "$1"),
        url: image[2],
        title: image[3]?.replace(/\\(.)/g, "$1") ?? "",
      });
      index += 1;
      continue;
    }

    const link = line.match(/^\[(.+)\]\(([^)]+)\)$/);
    if (link) {
      blocks.push({ type: "link", text: link[1], url: link[2] });
      index += 1;
      continue;
    }

    if (/^ {0,3}>/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^ {0,3}>/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^ {0,3}>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "quote", text: quoteLines.join("\n") });
      continue;
    }

    const listMatch = line.match(/^ {0,3}([-+*]|\d+\.)\s+(.*)$/);
    if (listMatch) {
      const ordered = /^\d/.test(listMatch[1]);
      const items: string[] = [];
      while (index < lines.length) {
        const item = lines[index].match(/^ {0,3}([-+*]|\d+\.)\s+(.*)$/);
        if (!item || /^\d/.test(item[1]) !== ordered) break;
        items.push(item[2]);
        index += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    if (/^ {0,3}---+\s*$/.test(line) || /^\s*<!--/.test(line)) {
      blocks.push({ type: "markdown", source: line });
      index += 1;
      continue;
    }

    const parsedTable = parseMarkdownTableAt(lines, index);
    if (parsedTable) {
      blocks.push({ type: "table", ...parsedTable.table });
      index = parsedTable.nextIndex;
      continue;
    }

    const paragraphLines = [line];
    index += 1;
    while (
      index < lines.length &&
      lines[index].trim() &&
      !isBlockStart(lines[index]) &&
      !isMarkdownTableStart(lines, index)
    ) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paragraphLines.join("\n") });
  }

  return blocks.map((block) => ({ ...block, id: crypto.randomUUID() }));
}

function escapeParagraphStart(text: string): string {
  return text.replace(
    /^(\s{0,3})(#{1,6}\s|(?:[-+*]|\d+\.)\s|>\s?|```)/gm,
    "$1\\$2",
  );
}

function serializeBlock(block: ArticleBlock): string {
  if (block.type === "group") {
    return `:::article-content\n${serializeBlocks(block.children)}\n:::`;
  }
  if (block.type === "heading") {
    return `${"#".repeat(block.level)} ${block.text.trim()}`;
  }
  if (block.type === "paragraph") {
    return escapeParagraphStart(block.text.trim());
  }
  if (block.type === "link") {
    const rawText = block.text.trim();
    const text = rawText.includes(":text[")
      ? rawText
      : rawText.replace(/[\[\]]/g, "\\$&");
    const url = block.url.trim().replace(/\s/g, "%20").replace(/[()]/g, (char) =>
      char === "(" ? "%28" : "%29",
    );
    return text && url ? `[${text}](${url})` : text;
  }
  if (block.type === "list") {
    return block.items
      .map((item, index) =>
        block.ordered ? `${index + 1}. ${item.trim()}` : `- ${item.trim()}`,
      )
      .filter((item) => item.trim())
      .join("\n");
  }
  if (block.type === "quote") {
    return block.text
      .split(/\r?\n/)
      .map((line) => `> ${line}`)
      .join("\n");
  }
  if (block.type === "image") {
    if (!block.url.trim()) return "";
    const alt = block.alt
      .replace(/\\/g, "\\\\")
      .replace(/[\[\]]/g, "\\$&");
    const url = block.url.trim().replace(/\s/g, "%20").replace(/[()]/g, (char) =>
      char === "(" ? "%28" : "%29",
    );
    const title = block.title.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    return `![${alt}](${url}${title ? ` "${title}"` : ""})`;
  }
  if (block.type === "video") {
    if (!block.url.trim()) return "";
    return `\`\`\`video\n${JSON.stringify(
      {
        url: block.url.trim(),
        ...(block.title.trim() ? { title: block.title.trim() } : {}),
      },
      null,
      2,
    )}\n\`\`\``;
  }
  if (block.type === "table") {
    return serializeMarkdownTable(block);
  }
  return block.source.trim();
}

function serializeBlocks(blocks: ArticleBlock[]): string {
  return blocks.map(serializeBlock).filter(Boolean).join("\n\n");
}

function createBlock(type: BlockType, id = crypto.randomUUID()): ArticleBlock {
  if (type === "group") {
    return {
      id,
      type,
      children: [createGroupChildBlock("paragraph")],
    };
  }
  if (type === "heading") return { id, type, level: 2, text: "" };
  if (type === "paragraph" || type === "quote") return { id, type, text: "" };
  if (type === "link") return { id, type, text: "", url: "" };
  if (type === "list") return { id, type, ordered: false, items: [""] };
  if (type === "image") return { id, type, alt: "", url: "", title: "" };
  if (type === "video") return { id, type, url: "", title: "" };
  if (type === "table") return { id, type, ...createDefaultTable() };
  return { id, type, source: "" };
}

function getBlockText(block: ArticleBlock): string {
  if (block.type === "heading" || block.type === "paragraph" || block.type === "quote") {
    return block.text;
  }
  if (block.type === "link") return block.text;
  if (block.type === "list") return block.items.join("\n");
  if (block.type === "image") return block.alt;
  if (block.type === "video") return block.url;
  if (block.type === "table") {
    return [block.headers.join(" | "), ...block.rows.map((row) => row.join(" | "))].join("\n");
  }
  if (block.type === "group") {
    return block.children.map((child) => getGroupChildText(child)).join("\n");
  }
  return block.source;
}

function findImageBlock(blocks: ArticleBlock[], id: string): ImageBlock | null {
  for (const block of blocks) {
    if (block.type === "image" && block.id === id) return block;
    if (block.type === "group") {
      const child = block.children.find(
        (current) => current.id === id && current.type === "image",
      );
      if (child?.type === "image") return child;
    }
  }
  return null;
}

function getGroupChildText(block: GroupChildBlock): string {
  if (block.type === "list") return block.items.join("\n");
  if (block.type === "image") return block.alt;
  if (block.type === "video") return block.url;
  if (block.type === "table") {
    return [block.headers.join(" | "), ...block.rows.map((row) => row.join(" | "))].join("\n");
  }
  return block.text;
}

function semanticLabel(block: ArticleBlock): string {
  if (block.type === "heading") return `<h${block.level}>`;
  if (block.type === "paragraph") return "<p>";
  if (block.type === "link") return "<a>";
  if (block.type === "list") return block.ordered ? "<ol><li>" : "<ul><li>";
  if (block.type === "quote") return "<blockquote>";
  if (block.type === "image") return "<figure><img>";
  if (block.type === "video") return "Video embed";
  if (block.type === "table") return "<table>";
  if (block.type === "group") return "Mixed content";
  return "Markdown";
}

export function StructuredArticleEditor({
  body,
  onBodyChange,
  format,
  uploadedFonts,
  onUploadFont,
  uploadingFont,
}: {
  body: string;
  onBodyChange: (body: string) => void;
  format: PostFormat;
  uploadedFonts: UploadedArticleFont[];
  onUploadFont: (file: File, name: string) => Promise<UploadedArticleFont>;
  uploadingFont: boolean;
}) {
  const [blocks, setBlocks] = useState(() => parseMarkdownBlocks(body));
  const [insertPosition, setInsertPosition] = useState<InsertPosition>("end");
  const [focusBlockIndex, setFocusBlockIndex] = useState<number | null>(null);
  const [uploadingImageId, setUploadingImageId] = useState<string | null>(null);
  const [selectedImageFiles, setSelectedImageFiles] = useState<
    Record<string, File | undefined>
  >({});
  const [imageUploadErrors, setImageUploadErrors] = useState<Record<string, string>>({});
  const [textStyleErrors, setTextStyleErrors] = useState<Record<string, string>>({});
  const [selectedTextByBlock, setSelectedTextByBlock] = useState<Record<string, string>>({});
  const lastEmittedBody = useRef(body);
  const blocksRef = useRef(blocks);
  const blockListRef = useRef<HTMLOListElement>(null);
  const imageFileInputsRef = useRef(new Map<string, HTMLInputElement>());
  const textAreaRefs = useRef(new Map<string, HTMLTextAreaElement>());

  useEffect(() => {
    if (body === lastEmittedBody.current) return;
    const parsedBlocks = parseMarkdownBlocks(body);
    blocksRef.current = parsedBlocks;
    setBlocks(parsedBlocks);
    lastEmittedBody.current = body;
  }, [body]);

  useEffect(() => {
    if (focusBlockIndex === null) return;
    const card = blockListRef.current?.querySelectorAll<HTMLLIElement>(
      ".structured-block-card",
    )[focusBlockIndex];
    if (!card) return;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    const focusTarget =
      card.querySelector<HTMLElement>(":scope > textarea") ??
      card.querySelector<HTMLElement>(".structured-link-fields textarea") ??
      card.querySelector<HTMLElement>(".structured-table-grid textarea") ??
      card.querySelector<HTMLElement>(".structured-link-fields input") ??
      card.querySelector<HTMLElement>("textarea") ??
      card.querySelector<HTMLElement>("input");
    focusTarget?.focus({ preventScroll: true });
    setFocusBlockIndex(null);
  }, [blocks, focusBlockIndex]);

  function commit(nextBlocks: ArticleBlock[]) {
    blocksRef.current = nextBlocks;
    setBlocks(nextBlocks);
    const nextBody = serializeBlocks(nextBlocks);
    lastEmittedBody.current = nextBody;
    onBodyChange(nextBody);
  }

  function updateBlock(index: number, block: ArticleBlock) {
    commit(blocks.map((current, position) => (position === index ? block : current)));
  }

  function updateGroupChild(index: number, childIndex: number, child: GroupChildBlock) {
    const block = blocks[index];
    if (block.type !== "group") return;
    updateBlock(index, {
      ...block,
      children: block.children.map((current, position) =>
        position === childIndex ? child : current,
      ),
    });
  }

  function changeGroupChildType(
    index: number,
    childIndex: number,
    type: GroupChildBlock["type"],
  ) {
    const block = blocks[index];
    if (block.type !== "group") return;
    const currentChild = block.children[childIndex];
    const currentText = getGroupChildText(currentChild);
    const nextChild = createGroupChildBlock(type, currentChild.id);
    if (nextChild.type === "list") {
      nextChild.items = currentText.split(/\r?\n/);
    } else if (
      nextChild.type === "heading" ||
      nextChild.type === "paragraph" ||
      nextChild.type === "quote"
    ) {
      nextChild.text = currentText;
    } else if (nextChild.type === "image") {
      nextChild.alt = currentText;
    } else if (nextChild.type === "video") {
      nextChild.url = currentText;
    } else if (nextChild.type === "table") {
      const parsedTable = parseMarkdownTableAt(currentText.split(/\r?\n/), 0);
      if (parsedTable) {
        Object.assign(nextChild, parsedTable.table);
      } else if (currentChild.type === "list") {
        nextChild.headers = ["Item"];
        nextChild.alignments = [null];
        nextChild.rows = currentChild.items.map((item) => [item]);
      } else if (currentText.trim()) {
        nextChild.headers = ["Column 1", "Column 2"];
        nextChild.alignments = [null, null];
        nextChild.rows = [[currentText.trim(), ""]];
      }
    }
    updateGroupChild(index, childIndex, nextChild);
  }

  function rememberBlockSelection(
    blockId: string,
    value: string,
    textarea: HTMLTextAreaElement,
  ) {
    setSelectedTextByBlock((current) => ({
      ...current,
      [blockId]: value.slice(textarea.selectionStart, textarea.selectionEnd),
    }));
  }

  function addGroupChild(index: number, type: GroupChildBlock["type"]) {
    const block = blocks[index];
    if (block.type !== "group") return;
    updateBlock(index, {
      ...block,
      children: [...block.children, createGroupChildBlock(type)],
    });
  }

  function moveGroupChild(index: number, childIndex: number, offset: -1 | 1) {
    const block = blocks[index];
    if (block.type !== "group") return;
    const target = childIndex + offset;
    if (target < 0 || target >= block.children.length) return;
    const children = [...block.children];
    [children[childIndex], children[target]] = [children[target], children[childIndex]];
    updateBlock(index, { ...block, children });
  }

  function removeGroupChild(index: number, childIndex: number) {
    const block = blocks[index];
    if (block.type !== "group") return;
    updateBlock(index, {
      ...block,
      children: block.children.filter((_, position) => position !== childIndex),
    });
  }

  function updateInlineText(index: number, value: string) {
    const block = blocks[index];
    if (block.type === "link") {
      updateBlock(index, { ...block, text: value });
    } else if (block.type === "list") {
      updateBlock(index, { ...block, items: value.split(/\r?\n/) });
    } else if (block.type === "markdown") {
      updateBlock(index, { ...block, source: value });
    } else if (
      block.type === "heading" ||
      block.type === "paragraph" ||
      block.type === "quote"
    ) {
      updateBlock(index, { ...block, text: value });
    }
  }

  function validateInlineLinkSelection(blockId: string, value: string): string | null {
    const textarea = textAreaRefs.current.get(blockId);
    if (!textarea || textarea.selectionStart === textarea.selectionEnd) {
      return "Select some text before creating a link.";
    }
    const selectedText = value.slice(textarea.selectionStart, textarea.selectionEnd);
    if (/\r?\n/.test(selectedText)) {
      return "Select a single-line phrase for the link.";
    }
    if (!selectedText.trim()) {
      return "Select a technical term in the text before creating a link.";
    }
    return null;
  }

  function applyInlineLink(
    blockId: string,
    value: string,
    link: InlineLinkStyle,
    onValueChange: (value: string) => void,
  ) {
    const textarea = textAreaRefs.current.get(blockId);
    if (!textarea || textarea.selectionStart === textarea.selectionEnd) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Select some text before creating a link.",
      }));
      return;
    }

    const { selectionStart, selectionEnd } = textarea;
    const selectedText = value.slice(selectionStart, selectionEnd);
    if (/\r?\n/.test(selectedText)) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Select a single-line phrase for the link.",
      }));
      return;
    }

    const destination = link.url
      .trim()
      .replace(/\s/g, "%20")
      .replace(/[()|]/g, (char) =>
        char === "(" ? "%28" : char === ")" ? "%29" : "%7C",
      );
    const scheme = destination.match(/^([a-z][a-z\d+.-]*):/i)?.[1]?.toLowerCase();
    if (!destination || (scheme && !["http", "https", "mailto", "tel"].includes(scheme))) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Enter a valid HTTP(S), mail, phone, or relative link destination.",
      }));
      return;
    }
    if (!link.attributes) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Choose valid text styling before creating the link.",
      }));
      return;
    }

    const escapedText = selectedText
      .replace(/\\/g, "\\\\")
      .replace(/\]/g, "\\]");
    const linkedText =
      `[:text[${escapedText}]{${link.attributes}}]` +
      `(${destination})`;
    const existingDirective = findTextStyleDirectiveRange(
      value,
      selectionStart,
      selectionEnd,
    );
    let replaceStart = selectionStart;
    let replaceEnd = selectionEnd;
    let replacement = linkedText;
    let linkedStart = selectionStart;

    if (existingDirective && !/\bleftBar="true"/.test(existingDirective.attributes)) {
      const before = value.slice(existingDirective.contentStart, selectionStart);
      const after = value.slice(selectionEnd, existingDirective.contentEnd);
      const outerLinkSuffix =
        !before &&
        !after &&
        existingDirective.start > 0 &&
        value[existingDirective.start - 1] === "["
          ? value.slice(existingDirective.end).match(/^\]\((?:\\.|[^)\r\n])+\)/)
          : null;

      if (outerLinkSuffix) {
        replaceStart = existingDirective.start - 1;
        replaceEnd = existingDirective.end + outerLinkSuffix[0].length;
        replacement = linkedText;
        linkedStart = replaceStart;
      } else {
        const preservedBefore = before
          ? `:text[${before}]{${existingDirective.attributes}}`
          : "";
        const preservedAfter = after
          ? `:text[${after}]{${existingDirective.attributes}}`
          : "";
        replaceStart = existingDirective.start;
        replaceEnd = existingDirective.end;
        replacement = `${preservedBefore}${linkedText}${preservedAfter}`;
        linkedStart = replaceStart + preservedBefore.length;
      }
    }
    const nextValue =
      value.slice(0, replaceStart) + replacement + value.slice(replaceEnd);
    onValueChange(nextValue);
    setTextStyleErrors((current) => {
      const next = { ...current };
      delete next[blockId];
      return next;
    });

    requestAnimationFrame(() => {
      textarea.focus();
      const contentStart = linkedStart + "[:text[".length;
      textarea.setSelectionRange(contentStart, contentStart + escapedText.length);
      rememberBlockSelection(blockId, nextValue, textarea);
    });
  }

  function applyInlineAppearance(
    blockId: string,
    value: string,
    appearance: InlineTextAppearance,
    onValueChange: (value: string) => void,
  ) {
    const textarea = textAreaRefs.current.get(blockId);
    if (!textarea || textarea.selectionStart === textarea.selectionEnd) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Select some text before applying a style.",
      }));
      return;
    }

    const { selectionStart, selectionEnd } = textarea;
    const selectedText = value.slice(selectionStart, selectionEnd);
    if (/\r?\n/.test(selectedText)) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Apply styles to text on one line at a time.",
      }));
      return;
    }

    const escapedText = selectedText
      .replace(/\\/g, "\\\\")
      .replace(/\]/g, "\\]");
    const styledText = `:text[${escapedText}]{${appearance.attributes}}`;
    const existingDirective = findTextStyleDirectiveRange(
      value,
      selectionStart,
      selectionEnd,
    );
    let replaceStart = selectionStart;
    let replaceEnd = selectionEnd;
    let replacement = styledText;
    let styledStart = selectionStart;

    if (existingDirective && !/\bleftBar="true"/.test(existingDirective.attributes)) {
      const before = value.slice(existingDirective.contentStart, selectionStart);
      const after = value.slice(selectionEnd, existingDirective.contentEnd);
      const preservedBefore = before
        ? `:text[${before}]{${existingDirective.attributes}}`
        : "";
      const preservedAfter = after
        ? `:text[${after}]{${existingDirective.attributes}}`
        : "";
      replaceStart = existingDirective.start;
      replaceEnd = existingDirective.end;
      replacement = `${preservedBefore}${styledText}${preservedAfter}`;
      styledStart = replaceStart + preservedBefore.length;
    }
    const nextValue = value.slice(0, replaceStart) + replacement + value.slice(replaceEnd);
    onValueChange(nextValue);
    setTextStyleErrors((current) => {
      const next = { ...current };
      delete next[blockId];
      return next;
    });

    requestAnimationFrame(() => {
      textarea.focus();
      const contentStart = styledStart + ":text[".length;
      textarea.setSelectionRange(contentStart, contentStart + escapedText.length);
      rememberBlockSelection(blockId, nextValue, textarea);
    });
  }

  function applyInlineTextStyle(
    blockId: string,
    value: string,
    style: InlineTextStyle,
    onValueChange: (value: string) => void,
    isList = false,
  ) {
    const textarea = textAreaRefs.current.get(blockId);
    if (!textarea) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Select some text before applying a style.",
      }));
      return;
    }

    let { selectionStart, selectionEnd } = textarea;
    if (style === "leftBar" && selectionStart === selectionEnd) {
      const lineStart = value.lastIndexOf("\n", Math.max(0, selectionStart - 1)) + 1;
      const nextNewline = value.indexOf("\n", selectionStart);
      const lineEnd = nextNewline === -1 ? value.length : nextNewline;
      if (value.slice(lineStart, lineEnd).trim()) {
        selectionStart = lineStart;
        selectionEnd = lineEnd;
      }
    }

    if (selectionStart === selectionEnd) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Select some text before applying a style.",
      }));
      return;
    }

    const selectedText = value.slice(selectionStart, selectionEnd);

    if (style === "bold" || style === "italic") {
      if (/\r?\n/.test(selectedText)) {
        setTextStyleErrors((current) => ({
          ...current,
          [blockId]: "Apply styles to text on one line at a time.",
        }));
        return;
      }
      const marker = style === "bold" ? "**" : "*";
      const isWrapped =
        selectedText.startsWith(marker) &&
        selectedText.endsWith(marker) &&
        selectedText.length > marker.length * 2;
      const replacement = isWrapped
        ? selectedText.slice(marker.length, -marker.length)
        : `${marker}${selectedText}${marker}`;
      const nextValue =
        value.slice(0, selectionStart) + replacement + value.slice(selectionEnd);
      onValueChange(nextValue);
      setTextStyleErrors((current) => {
        const next = { ...current };
        delete next[blockId];
        return next;
      });
      requestAnimationFrame(() => {
        textarea.focus();
        const innerStart = isWrapped ? selectionStart : selectionStart + marker.length;
        const innerLength = isWrapped ? replacement.length : selectedText.length;
        textarea.setSelectionRange(innerStart, innerStart + innerLength);
        rememberBlockSelection(blockId, nextValue, textarea);
      });
      return;
    }

    if (style === "leftBar") {
      const leftBarMatch = selectedText.match(
        /^:text\[([\s\S]*)\]\{leftBar="true"\}$/,
      );
      if (leftBarMatch) {
        const unwrapped = leftBarMatch[1];
        const nextValue =
          value.slice(0, selectionStart) + unwrapped + value.slice(selectionEnd);
        onValueChange(nextValue);
        setTextStyleErrors((current) => {
          const next = { ...current };
          delete next[blockId];
          return next;
        });
        requestAnimationFrame(() => {
          textarea.focus();
          textarea.setSelectionRange(selectionStart, selectionStart + unwrapped.length);
          rememberBlockSelection(blockId, nextValue, textarea);
        });
        return;
      }

      const splitPattern = isList ? /(\r?\n)/ : /(\r?\n\r?\n)/;
      const parts = selectedText.split(splitPattern);
      const styledLeftBar = parts
        .map((part, partIndex) => {
          if (partIndex % 2 === 1 || !part.trim()) return part;
          return `:text[${escapeUnmatchedBrackets(part)}]{leftBar="true"}`;
        })
        .join("");
      const nextValue =
        value.slice(0, selectionStart) + styledLeftBar + value.slice(selectionEnd);
      onValueChange(nextValue);
      setTextStyleErrors((current) => {
        const next = { ...current };
        delete next[blockId];
        return next;
      });
      requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(selectionStart, selectionStart + styledLeftBar.length);
        rememberBlockSelection(blockId, nextValue, textarea);
      });
      return;
    }

    if (/\r?\n/.test(selectedText)) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Apply styles to text on one line at a time.",
      }));
      return;
    }

    const escapedText = selectedText
      .replace(/\\/g, "\\\\")
      .replace(/\]/g, "\\]");
    const styledText = `:text[${escapedText}]{${style}="true"}`;
    const nextValue =
      value.slice(0, selectionStart) + styledText + value.slice(selectionEnd);
    onValueChange(nextValue);
    setTextStyleErrors((current) => {
      const next = { ...current };
      delete next[blockId];
      return next;
    });

    requestAnimationFrame(() => {
      textarea.focus();
      const contentStart = selectionStart + ":text[".length;
      textarea.setSelectionRange(contentStart, contentStart + escapedText.length);
      rememberBlockSelection(blockId, nextValue, textarea);
    });
  }

  function applyGroupChildTextStyle(
    index: number,
    childIndex: number,
    child: GroupChildBlock,
    style: InlineTextStyle,
  ) {
    applyInlineTextStyle(
      child.id,
      getGroupChildText(child),
      style,
      (value) => {
        if (child.type === "list") {
          updateGroupChild(index, childIndex, {
            ...child,
            items: value.split(/\r?\n/),
          });
        } else if (
          child.type === "heading" ||
          child.type === "paragraph" ||
          child.type === "quote"
        ) {
          updateGroupChild(index, childIndex, { ...child, text: value });
        }
      },
      child.type === "list",
    );
  }

  function applyGroupChildAppearance(
    index: number,
    childIndex: number,
    child: GroupChildBlock,
    appearance: InlineTextAppearance,
  ) {
    applyInlineAppearance(
      child.id,
      getGroupChildText(child),
      appearance,
      (value) => {
        if (child.type === "list") {
          updateGroupChild(index, childIndex, {
            ...child,
            items: value.split(/\r?\n/),
          });
        } else if (
          child.type === "heading" ||
          child.type === "paragraph" ||
          child.type === "quote"
        ) {
          updateGroupChild(index, childIndex, { ...child, text: value });
        }
      },
    );
  }

  function applyGroupChildLink(
    index: number,
    childIndex: number,
    child: GroupChildBlock,
    link: InlineLinkStyle,
  ) {
    applyInlineLink(child.id, getGroupChildText(child), link, (value) => {
      if (child.type === "list") {
        updateGroupChild(index, childIndex, {
          ...child,
          items: value.split(/\r?\n/),
        });
      } else if (
        child.type === "heading" ||
        child.type === "paragraph" ||
        child.type === "quote"
      ) {
        updateGroupChild(index, childIndex, { ...child, text: value });
      }
    });
  }

  function changeBlockType(index: number, type: BlockType) {
    const currentBlock = blocks[index];
    const currentText = getBlockText(currentBlock);
    const nextBlock = createBlock(type, currentBlock.id);
    if (nextBlock.type === "group") {
      nextBlock.children[0] = {
        ...nextBlock.children[0],
        type: "paragraph",
        text: currentText,
      };
    } else if (
      nextBlock.type === "heading" ||
      nextBlock.type === "paragraph" ||
      nextBlock.type === "quote"
    ) {
      nextBlock.text = currentText;
    } else if (nextBlock.type === "link") {
      nextBlock.text = currentText;
    } else if (nextBlock.type === "list") {
      nextBlock.items = currentText.split(/\r?\n/);
    } else if (nextBlock.type === "image") {
      nextBlock.alt = currentText;
    } else if (nextBlock.type === "video") {
      nextBlock.url = currentText;
    } else if (nextBlock.type === "table") {
      const parsedTable = parseMarkdownTableAt(currentText.split(/\r?\n/), 0);
      if (parsedTable) {
        Object.assign(nextBlock, parsedTable.table);
      } else if (currentBlock.type === "list") {
        nextBlock.headers = ["Item"];
        nextBlock.alignments = [null];
        nextBlock.rows = currentBlock.items.map((item) => [item]);
      } else if (currentText.trim()) {
        nextBlock.headers = ["Column 1", "Column 2"];
        nextBlock.alignments = [null, null];
        nextBlock.rows = [[currentText.trim(), ""]];
      }
    } else {
      nextBlock.source =
        currentBlock.type === "table" ? serializeBlock(currentBlock) : currentText;
    }
    updateBlock(index, nextBlock);
  }

  function insertTableAfter(index: number) {
    const nextBlocks = [...blocks];
    const insertionIndex = index + 1;
    nextBlocks.splice(insertionIndex, 0, createBlock("table"));
    commit(nextBlocks);
    setFocusBlockIndex(insertionIndex);
  }

  function addBlock(type: BlockType) {
    const afterIndex = insertPosition.startsWith("after:")
      ? Number(insertPosition.slice("after:".length))
      : -1;
    const insertionIndex =
      insertPosition === "start"
        ? 0
        : insertPosition === "end"
          ? blocks.length
          : Math.min(afterIndex + 1, blocks.length);
    const nextBlocks = [...blocks];
    nextBlocks.splice(insertionIndex, 0, createBlock(type));
    commit(nextBlocks);
    setFocusBlockIndex(insertionIndex);
    if (insertPosition.startsWith("after:")) {
      setInsertPosition(`after:${insertionIndex}`);
    }
  }

  function setImageUploadError(blockId: string, message: string | null) {
    setImageUploadErrors((current) => {
      const next = { ...current };
      if (message) next[blockId] = message;
      else delete next[blockId];
      return next;
    });
  }

  async function uploadImageBlock(blockId: string) {
    const file = selectedImageFiles[blockId];
    const block = findImageBlock(blocksRef.current, blockId);
    if (!file) {
      setImageUploadError(blockId, "Choose an image file to upload.");
      return;
    }
    if (!block) {
      setImageUploadError(blockId, "This image block is no longer available.");
      return;
    }
    if (!block.alt.trim()) {
      setImageUploadError(blockId, "Add image alt text before uploading.");
      return;
    }

    setUploadingImageId(blockId);
    setImageUploadError(blockId, null);
    try {
      const uploaded = await uploadArticleImage(file);
      const latestBlocks = blocksRef.current;
      const currentBlock = findImageBlock(latestBlocks, blockId);
      if (!currentBlock) {
        throw new Error("The image block changed before the upload finished.");
      }

      const nextBlocks = latestBlocks.map((current) =>
        current.type === "image" && current.id === blockId
          ? {
              ...current,
              url: uploaded.url,
              title:
                current.title ||
                `dimensions=${uploaded.width}x${uploaded.height}`,
            }
          : current.type === "group"
            ? {
                ...current,
                children: current.children.map((child) =>
                  child.type === "image" && child.id === blockId
                    ? {
                        ...child,
                        url: uploaded.url,
                        title:
                          child.title ||
                          `dimensions=${uploaded.width}x${uploaded.height}`,
                      }
                    : child,
                ),
              }
            : current,
      );
      commit(nextBlocks);
      setSelectedImageFiles((current) => {
        const next = { ...current };
        delete next[blockId];
        return next;
      });
      const input = imageFileInputsRef.current.get(blockId);
      if (input) input.value = "";
    } catch (cause) {
      setImageUploadError(
        blockId,
        cause instanceof Error ? cause.message : "The image could not be uploaded.",
      );
    } finally {
      setUploadingImageId(null);
    }
  }

  function moveBlock(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= blocks.length) return;
    const nextBlocks = [...blocks];
    [nextBlocks[index], nextBlocks[target]] = [nextBlocks[target], nextBlocks[index]];
    commit(nextBlocks);
  }

  function renderBlockInsertionBar(placement: "top" | "bottom") {
    const isBottom = placement === "bottom";
    return (
      <div
        className={isBottom ? "structured-editor-footer" : "structured-editor-heading"}
        data-placement={placement}
      >
        <label className="structured-add-block">
          Position
          <select
            aria-label={
              isBottom ? "Bottom block insertion position" : "Block insertion position"
            }
            value={insertPosition}
            onChange={(event) =>
              setInsertPosition(event.target.value as InsertPosition)
            }
          >
            <option value="start">Start of article</option>
            {blocks.map((block, index) => (
              <option key={index} value={`after:${index}`}>
                After block {String(index + 1).padStart(2, "0")} — {semanticLabel(block)}
              </option>
            ))}
            <option value="end">End of article</option>
          </select>
        </label>
        <label className="structured-add-block">
          Add a block
          <select
            aria-label={isBottom ? "Add a block at bottom" : "Add a block"}
            value=""
            onChange={(event) => {
              const type = event.target.value as BlockType;
              if (!type) return;
              addBlock(type);
            }}
          >
            <option value="">Choose element…</option>
            <option value="heading">Heading</option>
            <option value="paragraph">Paragraph</option>
            <option value="link">Link</option>
            <option value="list">Bulleted list</option>
            <option value="quote">Quote</option>
            <option value="image">Image</option>
            <option value="video">Video embed</option>
            <option value="table">Table</option>
            <option value="markdown">Markdown / embed</option>
            <option value="group">Mixed content</option>
          </select>
        </label>
      </div>
    );
  }

  return (
    <details className="structured-article-editor">
      <summary className="structured-editor-summary">
        <strong>Article content blocks ({blocks.length})</strong>
      </summary>
      <div className="structured-editor-content">
        <p className="structured-editor-help">
          New blocks go at the selected position (the end by default). Choose an element
          to add it, then edit its fields below.
        </p>
        {renderBlockInsertionBar("top")}

        {blocks.length === 0 ? (
          <p className="structured-editor-empty">
            No content blocks yet. Choose an element above to begin writing.
          </p>
        ) : (
          <ol className="structured-block-list" ref={blockListRef}>
            {blocks.map((block, index) => (
              <li className="structured-block-card" key={block.id}>
                <div className="structured-block-toolbar">
                  <span className="structured-block-number">{String(index + 1).padStart(2, "0")}</span>
                  <span className="structured-semantic-tag">{semanticLabel(block)}</span>
                  {block.type !== "group" && (
                    <label className="structured-type-select structured-element-select">
                      Element
                      <select
                        value={block.type}
                        disabled={uploadingImageId === block.id}
                        onChange={(event) =>
                          changeBlockType(index, event.target.value as BlockType)
                        }
                      >
                        <option value="heading">Heading</option>
                        <option value="paragraph">Paragraph</option>
                        <option value="link">Link</option>
                        <option value="list">List</option>
                        <option value="quote">Quote</option>
                        <option value="image">Image</option>
                        <option value="video">Video embed</option>
                        <option value="table">Table</option>
                        <option value="markdown">Markdown / embed</option>
                        <option value="group">Mixed content</option>
                      </select>
                    </label>
                  )}
                  {block.type === "heading" && (
                    <label className="structured-type-select">
                      Heading level
                      <select
                        value={block.level}
                        onChange={(event) =>
                          updateBlock(index, {
                            ...block,
                            level: Number(event.target.value) as HeadingLevel,
                          })
                        }
                      >
                        {[1, 2, 3, 4, 5, 6].map((level) => (
                          <option key={level} value={level}>
                            H{level}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {block.type === "list" && (
                    <label className="structured-type-select">
                      List style
                      <select
                        value={block.ordered ? "ordered" : "unordered"}
                        onChange={(event) =>
                          updateBlock(index, {
                            ...block,
                            ordered: event.target.value === "ordered",
                          })
                        }
                      >
                        <option value="unordered">Bulleted</option>
                        <option value="ordered">Numbered</option>
                      </select>
                    </label>
                  )}
                  <div className="structured-block-actions">
                    <button
                      type="button"
                      aria-label={`Insert table after block ${index + 1}`}
                      title="Insert a table block right after this block"
                      onClick={() => insertTableAfter(index)}
                    >
                      + Table
                    </button>
                    <button
                      type="button"
                      aria-label={`Move block ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => moveBlock(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`Move block ${index + 1} down`}
                      disabled={index === blocks.length - 1}
                      onClick={() => moveBlock(index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove block ${index + 1}`}
                      disabled={
                        uploadingImageId === block.id ||
                        (block.type === "group" &&
                          block.children.some((child) => child.id === uploadingImageId))
                      }
                      onClick={() => commit(blocks.filter((_, position) => position !== index))}
                    >
                      Remove
                    </button>
                  </div>
                </div>

                {block.type === "group" && (
                  <div
                    className="structured-content-group"
                    aria-label={`Mixed content block ${index + 1}`}
                  >
                    <p className="structured-content-group-help">
                      Add multiple elements here. They will stay together as block {index + 1}.
                    </p>
                    {block.children.map((child, childIndex) => (
                      <div className="structured-content-group-child" key={child.id}>
                        <div className="structured-content-group-toolbar">
                          <span className="structured-semantic-tag">
                            Part {childIndex + 1}
                          </span>
                          <label className="structured-type-select structured-element-select">
                            Element
                            <select
                              value={child.type}
                              disabled={uploadingImageId === child.id}
                              onChange={(event) =>
                                changeGroupChildType(
                                  index,
                                  childIndex,
                                  event.target.value as GroupChildBlock["type"],
                                )
                              }
                            >
                              <option value="heading">Heading</option>
                              <option value="paragraph">Paragraph</option>
                              <option value="list">List</option>
                              <option value="quote">Quote</option>
                              <option value="image">Image</option>
                              <option value="video">Video embed</option>
                              <option value="table">Table</option>
                            </select>
                          </label>
                          {child.type === "heading" && (
                            <label className="structured-type-select">
                              Heading level
                              <select
                                value={child.level}
                                onChange={(event) =>
                                  updateGroupChild(index, childIndex, {
                                    ...child,
                                    level: Number(event.target.value) as HeadingLevel,
                                  })
                                }
                              >
                                {[1, 2, 3, 4, 5, 6].map((level) => (
                                  <option key={level} value={level}>
                                    H{level}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                          {child.type === "list" && (
                            <label className="structured-type-select">
                              List style
                              <select
                                value={child.ordered ? "ordered" : "unordered"}
                                onChange={(event) =>
                                  updateGroupChild(index, childIndex, {
                                    ...child,
                                    ordered: event.target.value === "ordered",
                                  })
                                }
                              >
                                <option value="unordered">Bulleted</option>
                                <option value="ordered">Numbered</option>
                              </select>
                            </label>
                          )}
                          <div className="structured-block-actions">
                            <button
                              type="button"
                              aria-label={`Move part ${childIndex + 1} up`}
                              disabled={childIndex === 0}
                              onClick={() => moveGroupChild(index, childIndex, -1)}
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              aria-label={`Move part ${childIndex + 1} down`}
                              disabled={childIndex === block.children.length - 1}
                              onClick={() => moveGroupChild(index, childIndex, 1)}
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove part ${childIndex + 1}`}
                              disabled={uploadingImageId === child.id}
                              onClick={() => removeGroupChild(index, childIndex)}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        {child.type === "heading" && (
                          <>
                            <InlineTextStyleControls
                              onApply={(style) =>
                                applyGroupChildTextStyle(index, childIndex, child, style)
                              }
                              onApplyLink={(link) =>
                                applyGroupChildLink(index, childIndex, child, link)
                              }
                              onValidateLinkSelection={() =>
                                validateInlineLinkSelection(child.id, child.text)
                              }
                              onApplyAppearance={(appearance) =>
                                applyGroupChildAppearance(
                                  index,
                                  childIndex,
                                  child,
                                  appearance,
                                )
                              }
                              message={textStyleErrors[child.id]}
                              selectedText={selectedTextByBlock[child.id] ?? ""}
                              uploadedFonts={uploadedFonts}
                              onUploadFont={onUploadFont}
                              uploadingFont={uploadingFont}
                            />
                            <textarea
                              ref={(element) => {
                                if (element) textAreaRefs.current.set(child.id, element);
                                else textAreaRefs.current.delete(child.id);
                              }}
                              aria-label={`Part ${childIndex + 1} heading text`}
                              rows={2}
                              placeholder="Write a heading…"
                              value={child.text}
                              onSelect={(event) =>
                                rememberBlockSelection(
                                  child.id,
                                  child.text,
                                  event.currentTarget,
                                )
                              }
                              onChange={(event) => {
                                rememberBlockSelection(
                                  child.id,
                                  event.target.value,
                                  event.currentTarget,
                                );
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  text: event.target.value,
                                });
                              }}
                            />
                          </>
                        )}
                        {child.type === "paragraph" && (
                          <>
                            <InlineTextStyleControls
                              onApply={(style) =>
                                applyGroupChildTextStyle(index, childIndex, child, style)
                              }
                              onApplyLink={(link) =>
                                applyGroupChildLink(index, childIndex, child, link)
                              }
                              onValidateLinkSelection={() =>
                                validateInlineLinkSelection(child.id, child.text)
                              }
                              onApplyAppearance={(appearance) =>
                                applyGroupChildAppearance(
                                  index,
                                  childIndex,
                                  child,
                                  appearance,
                                )
                              }
                              message={textStyleErrors[child.id]}
                              selectedText={selectedTextByBlock[child.id] ?? ""}
                              uploadedFonts={uploadedFonts}
                              onUploadFont={onUploadFont}
                              uploadingFont={uploadingFont}
                            />
                            <textarea
                              ref={(element) => {
                                if (element) textAreaRefs.current.set(child.id, element);
                                else textAreaRefs.current.delete(child.id);
                              }}
                              aria-label={`Part ${childIndex + 1} paragraph text`}
                              rows={4}
                              placeholder="Write a paragraph…"
                              value={child.text}
                              onSelect={(event) =>
                                rememberBlockSelection(
                                  child.id,
                                  child.text,
                                  event.currentTarget,
                                )
                              }
                              onChange={(event) => {
                                rememberBlockSelection(
                                  child.id,
                                  event.target.value,
                                  event.currentTarget,
                                );
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  text: event.target.value,
                                });
                              }}
                            />
                          </>
                        )}
                        {child.type === "list" && (
                          <>
                            <InlineTextStyleControls
                              onApply={(style) =>
                                applyGroupChildTextStyle(index, childIndex, child, style)
                              }
                              onApplyLink={(link) =>
                                applyGroupChildLink(index, childIndex, child, link)
                              }
                              onValidateLinkSelection={() =>
                                validateInlineLinkSelection(
                                  child.id,
                                  child.items.join("\n"),
                                )
                              }
                              onApplyAppearance={(appearance) =>
                                applyGroupChildAppearance(
                                  index,
                                  childIndex,
                                  child,
                                  appearance,
                                )
                              }
                              message={textStyleErrors[child.id]}
                              selectedText={selectedTextByBlock[child.id] ?? ""}
                              uploadedFonts={uploadedFonts}
                              onUploadFont={onUploadFont}
                              uploadingFont={uploadingFont}
                            />
                            <textarea
                              ref={(element) => {
                                if (element) textAreaRefs.current.set(child.id, element);
                                else textAreaRefs.current.delete(child.id);
                              }}
                              aria-label={`Part ${childIndex + 1} list items`}
                              rows={Math.max(3, child.items.length)}
                              placeholder="Write one list item per line…"
                              value={child.items.join("\n")}
                              onSelect={(event) =>
                                rememberBlockSelection(
                                  child.id,
                                  child.items.join("\n"),
                                  event.currentTarget,
                                )
                              }
                              onChange={(event) => {
                                rememberBlockSelection(
                                  child.id,
                                  event.target.value,
                                  event.currentTarget,
                                );
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  items: event.target.value.split(/\r?\n/),
                                });
                              }}
                            />
                          </>
                        )}
                        {child.type === "quote" && (
                          <>
                            <InlineTextStyleControls
                              onApply={(style) =>
                                applyGroupChildTextStyle(index, childIndex, child, style)
                              }
                              onApplyLink={(link) =>
                                applyGroupChildLink(index, childIndex, child, link)
                              }
                              onValidateLinkSelection={() =>
                                validateInlineLinkSelection(child.id, child.text)
                              }
                              onApplyAppearance={(appearance) =>
                                applyGroupChildAppearance(
                                  index,
                                  childIndex,
                                  child,
                                  appearance,
                                )
                              }
                              message={textStyleErrors[child.id]}
                              selectedText={selectedTextByBlock[child.id] ?? ""}
                              uploadedFonts={uploadedFonts}
                              onUploadFont={onUploadFont}
                              uploadingFont={uploadingFont}
                            />
                            <textarea
                              ref={(element) => {
                                if (element) textAreaRefs.current.set(child.id, element);
                                else textAreaRefs.current.delete(child.id);
                              }}
                              aria-label={`Part ${childIndex + 1} quote text`}
                              rows={3}
                              placeholder="Write a quotation…"
                              value={child.text}
                              onSelect={(event) =>
                                rememberBlockSelection(
                                  child.id,
                                  child.text,
                                  event.currentTarget,
                                )
                              }
                              onChange={(event) => {
                                rememberBlockSelection(
                                  child.id,
                                  event.target.value,
                                  event.currentTarget,
                                );
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  text: event.target.value,
                                });
                              }}
                            />
                          </>
                        )}
                        {child.type === "image" && (
                          <div className="structured-image-fields">
                            <div className="structured-link-fields">
                              <input
                                aria-label={`Part ${childIndex + 1} image URL`}
                                placeholder="/blog-media/image.jpg"
                                value={child.url}
                                onChange={(event) =>
                                  updateGroupChild(index, childIndex, {
                                    ...child,
                                    url: event.target.value,
                                  })
                                }
                              />
                              <input
                                aria-label={`Part ${childIndex + 1} image alt text`}
                                placeholder="Describe the image for screen readers"
                                value={child.alt}
                                onChange={(event) =>
                                  updateGroupChild(index, childIndex, {
                                    ...child,
                                    alt: event.target.value,
                                  })
                                }
                              />
                              <input
                                aria-label={`Part ${childIndex + 1} image caption`}
                                placeholder="Optional caption or dimensions=1200x630"
                                value={child.title}
                                onChange={(event) =>
                                  updateGroupChild(index, childIndex, {
                                    ...child,
                                    title: event.target.value,
                                  })
                                }
                              />
                            </div>
                            <label className="structured-image-upload">
                              Upload image
                              <input
                                ref={(input) => {
                                  if (input) imageFileInputsRef.current.set(child.id, input);
                                  else imageFileInputsRef.current.delete(child.id);
                                }}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                disabled={uploadingImageId !== null}
                                aria-label={`Choose image file for part ${childIndex + 1}`}
                                onChange={(event) => {
                                  const file = event.target.files?.[0];
                                  if (!file) return;
                                  setSelectedImageFiles((current) => ({
                                    ...current,
                                    [child.id]: file,
                                  }));
                                  setImageUploadError(child.id, null);
                                }}
                              />
                            </label>
                            {selectedImageFiles[child.id] && (
                              <span className="media-help">
                                Selected: {selectedImageFiles[child.id]?.name}
                              </span>
                            )}
                            <button
                              type="button"
                              className="kb-chip"
                              aria-label={`Upload image for part ${childIndex + 1}`}
                              disabled={
                                uploadingImageId !== null ||
                                !selectedImageFiles[child.id] ||
                                !child.alt.trim()
                              }
                              onClick={() => void uploadImageBlock(child.id)}
                            >
                              {uploadingImageId === child.id
                                ? "Uploading…"
                                : "Upload & insert image"}
                            </button>
                            <span className="media-help">
                              JPEG, PNG, WebP, or GIF; max 8 MB.
                            </span>
                            {imageUploadErrors[child.id] && (
                              <p className="structured-image-error" role="alert">
                                {imageUploadErrors[child.id]}
                              </p>
                            )}
                            {child.url && (
                              <figure className="structured-media-preview">
                                <img src={child.url} alt={child.alt} />
                                {child.title && !child.title.startsWith("dimensions=") && (
                                  <figcaption>{child.title}</figcaption>
                                )}
                              </figure>
                            )}
                          </div>
                        )}
                        {child.type === "video" && (
                          <div className="structured-link-fields">
                            <input
                              type="url"
                              aria-label={`Part ${childIndex + 1} video URL`}
                              placeholder="https://youtu.be/… or https://vimeo.com/…"
                              value={child.url}
                              onChange={(event) =>
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  url: event.target.value,
                                })
                              }
                            />
                            <input
                              aria-label={`Part ${childIndex + 1} video title`}
                              maxLength={160}
                              placeholder="Video title (optional)"
                              value={child.title}
                              onChange={(event) =>
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  title: event.target.value,
                                })
                              }
                            />
                            {child.url.trim() && !getVideoEmbedUrl(child.url) && (
                              <p className="structured-image-error" role="alert">
                                Enter a valid YouTube or Vimeo URL.
                              </p>
                            )}
                            {getVideoEmbedUrl(child.url) && (
                              <div className="structured-video-preview">
                                <iframe
                                  src={getVideoEmbedUrl(child.url) ?? undefined}
                                  title={child.title || `Video embed in part ${childIndex + 1}`}
                                  loading="lazy"
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                  allowFullScreen
                                  referrerPolicy="strict-origin-when-cross-origin"
                                />
                              </div>
                            )}
                          </div>
                        )}
                        {child.type === "table" && (
                          <TableBlockEditor
                            blockId={child.id}
                            table={child}
                            onChange={(nextTable) =>
                              updateGroupChild(index, childIndex, {
                                id: child.id,
                                type: "table",
                                ...nextTable,
                              })
                            }
                            textAreaRefs={textAreaRefs}
                            selectedTextByBlock={selectedTextByBlock}
                            textStyleErrors={textStyleErrors}
                            rememberBlockSelection={rememberBlockSelection}
                            onApplyStyle={(cellKey, cellValue, style, onValueChange) =>
                              applyInlineTextStyle(cellKey, cellValue, style, onValueChange)
                            }
                            onApplyLink={(cellKey, cellValue, link, onValueChange) =>
                              applyInlineLink(cellKey, cellValue, link, onValueChange)
                            }
                            onValidateLinkSelection={validateInlineLinkSelection}
                            onApplyAppearance={(cellKey, cellValue, appearance, onValueChange) =>
                              applyInlineAppearance(cellKey, cellValue, appearance, onValueChange)
                            }
                            uploadedFonts={uploadedFonts}
                            onUploadFont={onUploadFont}
                            uploadingFont={uploadingFont}
                          />
                        )}
                      </div>
                    ))}
                    <div className="structured-content-group-add-row">
                      <label className="structured-add-block">
                        Add element
                        <select
                          value=""
                          onChange={(event) => {
                            const type = event.target.value as GroupChildBlock["type"];
                            if (type) addGroupChild(index, type);
                          }}
                        >
                          <option value="">Choose element…</option>
                          <option value="heading">Heading</option>
                          <option value="paragraph">Paragraph</option>
                          <option value="list">List</option>
                          <option value="quote">Quote</option>
                          <option value="image">Image</option>
                          <option value="video">Video embed</option>
                          <option value="table">Table</option>
                        </select>
                      </label>
                      <button
                        type="button"
                        className="kb-chip"
                        onClick={() => addGroupChild(index, "table")}
                      >
                        + Add table to block
                      </button>
                    </div>
                  </div>
                )}

                {block.type === "heading" && (
                  <>
                    <InlineTextStyleControls
                      onApply={(style) =>
                        applyInlineTextStyle(block.id, block.text, style, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onApplyLink={(link) =>
                        applyInlineLink(block.id, block.text, link, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onValidateLinkSelection={() =>
                        validateInlineLinkSelection(block.id, block.text)
                      }
                      onApplyAppearance={(appearance) =>
                        applyInlineAppearance(
                          block.id,
                          block.text,
                          appearance,
                          (value) => updateInlineText(index, value),
                        )
                      }
                      message={textStyleErrors[block.id]}
                      selectedText={selectedTextByBlock[block.id] ?? ""}
                      uploadedFonts={uploadedFonts}
                      onUploadFont={onUploadFont}
                      uploadingFont={uploadingFont}
                    />
                    <textarea
                      ref={(element) => {
                        if (element) textAreaRefs.current.set(block.id, element);
                        else textAreaRefs.current.delete(block.id);
                      }}
                      aria-label={`Heading H${block.level} text`}
                      rows={2}
                      placeholder={`Write the H${block.level} heading here…`}
                      value={block.text}
                      onSelect={(event) =>
                        rememberBlockSelection(block.id, block.text, event.currentTarget)
                      }
                      onChange={(event) => {
                        rememberBlockSelection(
                          block.id,
                          event.target.value,
                          event.currentTarget,
                        );
                        updateBlock(index, { ...block, text: event.target.value });
                      }}
                    />
                  </>
                )}
                {block.type === "paragraph" && (
                  <>
                    <InlineTextStyleControls
                      onApply={(style) =>
                        applyInlineTextStyle(block.id, block.text, style, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onApplyLink={(link) =>
                        applyInlineLink(block.id, block.text, link, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onValidateLinkSelection={() =>
                        validateInlineLinkSelection(block.id, block.text)
                      }
                      onApplyAppearance={(appearance) =>
                        applyInlineAppearance(
                          block.id,
                          block.text,
                          appearance,
                          (value) => updateInlineText(index, value),
                        )
                      }
                      message={textStyleErrors[block.id]}
                      selectedText={selectedTextByBlock[block.id] ?? ""}
                      uploadedFonts={uploadedFonts}
                      onUploadFont={onUploadFont}
                      uploadingFont={uploadingFont}
                    />
                    <textarea
                      ref={(element) => {
                        if (element) textAreaRefs.current.set(block.id, element);
                        else textAreaRefs.current.delete(block.id);
                      }}
                      aria-label="Paragraph text"
                      rows={4}
                      placeholder="Write one focused paragraph (about 2–4 sentences)…"
                      value={block.text}
                      onSelect={(event) =>
                        rememberBlockSelection(block.id, block.text, event.currentTarget)
                      }
                      onChange={(event) => {
                        rememberBlockSelection(
                          block.id,
                          event.target.value,
                          event.currentTarget,
                        );
                        updateBlock(index, { ...block, text: event.target.value });
                      }}
                    />
                  </>
                )}
                {block.type === "link" && (
                  <div className="structured-link-fields">
                    <InlineTextStyleControls
                      onApply={(style) =>
                        applyInlineTextStyle(block.id, block.text, style, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onApplyLink={(link) =>
                        applyInlineLink(block.id, block.text, link, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onApplyAppearance={(appearance) =>
                        applyInlineAppearance(
                          block.id,
                          block.text,
                          appearance,
                          (value) => updateInlineText(index, value),
                        )
                      }
                      message={textStyleErrors[block.id]}
                      selectedText={selectedTextByBlock[block.id] ?? ""}
                      uploadedFonts={uploadedFonts}
                      onUploadFont={onUploadFont}
                      uploadingFont={uploadingFont}
                      allowLink={false}
                    />
                    <textarea
                      ref={(element) => {
                        if (element) textAreaRefs.current.set(block.id, element);
                        else textAreaRefs.current.delete(block.id);
                      }}
                      aria-label="Link text"
                      rows={2}
                      placeholder="Descriptive link text"
                      value={block.text}
                      onSelect={(event) =>
                        rememberBlockSelection(block.id, block.text, event.currentTarget)
                      }
                      onChange={(event) => {
                        rememberBlockSelection(
                          block.id,
                          event.target.value,
                          event.currentTarget,
                        );
                        updateInlineText(index, event.target.value);
                      }}
                    />
                    <input
                      aria-label="Link destination"
                      placeholder="https://example.com or /articles/your-post"
                      value={block.url}
                      onChange={(event) =>
                        updateBlock(index, { ...block, url: event.target.value })
                      }
                    />
                  </div>
                )}
                {block.type === "list" && (
                  <>
                    <InlineTextStyleControls
                      onApply={(style) =>
                        applyInlineTextStyle(
                          block.id,
                          block.items.join("\n"),
                          style,
                          (value) => updateInlineText(index, value),
                          true,
                        )
                      }
                      onApplyLink={(link) =>
                        applyInlineLink(block.id, block.items.join("\n"), link, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onValidateLinkSelection={() =>
                        validateInlineLinkSelection(block.id, block.items.join("\n"))
                      }
                      onApplyAppearance={(appearance) =>
                        applyInlineAppearance(
                          block.id,
                          block.items.join("\n"),
                          appearance,
                          (value) => updateInlineText(index, value),
                        )
                      }
                      message={textStyleErrors[block.id]}
                      selectedText={selectedTextByBlock[block.id] ?? ""}
                      uploadedFonts={uploadedFonts}
                      onUploadFont={onUploadFont}
                      uploadingFont={uploadingFont}
                    />
                    <textarea
                      ref={(element) => {
                        if (element) textAreaRefs.current.set(block.id, element);
                        else textAreaRefs.current.delete(block.id);
                      }}
                      aria-label={block.ordered ? "Numbered list items" : "Bulleted list items"}
                      rows={Math.max(3, block.items.length)}
                      placeholder="Write one list item per line…"
                      value={block.items.join("\n")}
                      onSelect={(event) =>
                        rememberBlockSelection(
                          block.id,
                          block.items.join("\n"),
                          event.currentTarget,
                        )
                      }
                      onChange={(event) => {
                        rememberBlockSelection(
                          block.id,
                          event.target.value,
                          event.currentTarget,
                        );
                        updateBlock(index, {
                          ...block,
                          items: event.target.value.split(/\r?\n/),
                        });
                      }}
                    />
                  </>
                )}
                {block.type === "quote" && (
                  <>
                    <InlineTextStyleControls
                      onApply={(style) =>
                        applyInlineTextStyle(block.id, block.text, style, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onApplyLink={(link) =>
                        applyInlineLink(block.id, block.text, link, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onValidateLinkSelection={() =>
                        validateInlineLinkSelection(block.id, block.text)
                      }
                      onApplyAppearance={(appearance) =>
                        applyInlineAppearance(
                          block.id,
                          block.text,
                          appearance,
                          (value) => updateInlineText(index, value),
                        )
                      }
                      message={textStyleErrors[block.id]}
                      selectedText={selectedTextByBlock[block.id] ?? ""}
                      uploadedFonts={uploadedFonts}
                      onUploadFont={onUploadFont}
                      uploadingFont={uploadingFont}
                    />
                    <textarea
                      ref={(element) => {
                        if (element) textAreaRefs.current.set(block.id, element);
                        else textAreaRefs.current.delete(block.id);
                      }}
                      aria-label="Quote text"
                      rows={3}
                      placeholder="Write the quotation or pull quote…"
                      value={block.text}
                      onSelect={(event) =>
                        rememberBlockSelection(block.id, block.text, event.currentTarget)
                      }
                      onChange={(event) => {
                        rememberBlockSelection(
                          block.id,
                          event.target.value,
                          event.currentTarget,
                        );
                        updateBlock(index, { ...block, text: event.target.value });
                      }}
                    />
                  </>
                )}
                {block.type === "image" && (
                  <div className="structured-image-fields">
                    <div className="structured-link-fields">
                      <input
                        aria-label="Image URL"
                        placeholder="/blog-media/image.jpg"
                        value={block.url}
                        onChange={(event) =>
                          updateBlock(index, { ...block, url: event.target.value })
                        }
                      />
                      <input
                        aria-label="Image alt text"
                        placeholder="Describe the image for screen readers"
                        value={block.alt}
                        onChange={(event) =>
                          updateBlock(index, { ...block, alt: event.target.value })
                        }
                      />
                      <input
                        aria-label="Image caption"
                        placeholder="Optional caption or dimensions=1200x630"
                        value={block.title}
                        onChange={(event) =>
                          updateBlock(index, { ...block, title: event.target.value })
                        }
                      />
                    </div>
                    <label className="structured-image-upload">
                      Upload image
                      <input
                        ref={(input) => {
                          if (input) imageFileInputsRef.current.set(block.id, input);
                          else imageFileInputsRef.current.delete(block.id);
                        }}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        disabled={uploadingImageId !== null}
                        aria-label={`Choose image file for block ${index + 1}`}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (!file) return;
                          setSelectedImageFiles((current) => ({
                            ...current,
                            [block.id]: file,
                          }));
                          setImageUploadError(block.id, null);
                        }}
                      />
                    </label>
                    {selectedImageFiles[block.id] && (
                      <span className="media-help">
                        Selected: {selectedImageFiles[block.id]?.name}
                      </span>
                    )}
                    <button
                      type="button"
                      className="kb-chip"
                      aria-label={`Upload image for block ${index + 1}`}
                      disabled={
                        uploadingImageId !== null ||
                        !selectedImageFiles[block.id] ||
                        !block.alt.trim()
                      }
                      onClick={() => void uploadImageBlock(block.id)}
                    >
                      {uploadingImageId === block.id ? "Uploading…" : "Upload & insert image"}
                    </button>
                    <span className="media-help">JPEG, PNG, WebP, or GIF; max 8 MB.</span>
                    {imageUploadErrors[block.id] && (
                      <p className="structured-image-error" role="alert">
                        {imageUploadErrors[block.id]}
                      </p>
                    )}
                    {block.url && (
                      <figure className="structured-media-preview">
                        <img src={block.url} alt={block.alt} />
                        {block.title && !block.title.startsWith("dimensions=") && (
                          <figcaption>{block.title}</figcaption>
                        )}
                      </figure>
                    )}
                  </div>
                )}
                {block.type === "video" && (
                  <div className="structured-link-fields">
                    <input
                      type="url"
                      aria-label="Video URL"
                      placeholder="https://youtu.be/… or https://vimeo.com/…"
                      value={block.url}
                      onChange={(event) =>
                        updateBlock(index, { ...block, url: event.target.value })
                      }
                    />
                    <input
                      aria-label="Video title"
                      maxLength={160}
                      placeholder="Video title (optional)"
                      value={block.title}
                      onChange={(event) =>
                        updateBlock(index, { ...block, title: event.target.value })
                      }
                    />
                    {block.url.trim() && !getVideoEmbedUrl(block.url) && (
                      <p className="structured-image-error" role="alert">
                        Enter a valid YouTube or Vimeo URL.
                      </p>
                    )}
                    {getVideoEmbedUrl(block.url) && (
                      <div className="structured-video-preview">
                        <iframe
                          src={getVideoEmbedUrl(block.url) ?? undefined}
                          title={block.title || `Video embed in block ${index + 1}`}
                          loading="lazy"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                        />
                      </div>
                    )}
                  </div>
                )}
                {block.type === "table" && (
                  <TableBlockEditor
                    blockId={block.id}
                    table={block}
                    onChange={(nextTable) =>
                      updateBlock(index, {
                        id: block.id,
                        type: "table",
                        ...nextTable,
                      })
                    }
                    textAreaRefs={textAreaRefs}
                    selectedTextByBlock={selectedTextByBlock}
                    textStyleErrors={textStyleErrors}
                    rememberBlockSelection={rememberBlockSelection}
                    onApplyStyle={(cellKey, cellValue, style, onValueChange) =>
                      applyInlineTextStyle(cellKey, cellValue, style, onValueChange)
                    }
                    onApplyLink={(cellKey, cellValue, link, onValueChange) =>
                      applyInlineLink(cellKey, cellValue, link, onValueChange)
                    }
                    onValidateLinkSelection={validateInlineLinkSelection}
                    onApplyAppearance={(cellKey, cellValue, appearance, onValueChange) =>
                      applyInlineAppearance(cellKey, cellValue, appearance, onValueChange)
                    }
                    uploadedFonts={uploadedFonts}
                    onUploadFont={onUploadFont}
                    uploadingFont={uploadingFont}
                  />
                )}
                {block.type === "markdown" && (
                  <>
                    <InlineTextStyleControls
                      onApply={(style) =>
                        applyInlineTextStyle(block.id, block.source, style, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onApplyLink={(link) =>
                        applyInlineLink(block.id, block.source, link, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      onValidateLinkSelection={() =>
                        validateInlineLinkSelection(block.id, block.source)
                      }
                      onApplyAppearance={(appearance) =>
                        applyInlineAppearance(
                          block.id,
                          block.source,
                          appearance,
                          (value) => updateInlineText(index, value),
                        )
                      }
                      message={textStyleErrors[block.id]}
                      selectedText={selectedTextByBlock[block.id] ?? ""}
                      uploadedFonts={uploadedFonts}
                      onUploadFont={onUploadFont}
                      uploadingFont={uploadingFont}
                    />
                    <textarea
                      ref={(element) => {
                        if (element) textAreaRefs.current.set(block.id, element);
                        else textAreaRefs.current.delete(block.id);
                      }}
                      aria-label="Markdown or embed source"
                      rows={5}
                      placeholder="Paste an infographic, video, callout, or other Markdown block…"
                      value={block.source}
                      onSelect={(event) =>
                        rememberBlockSelection(
                          block.id,
                          block.source,
                          event.currentTarget,
                        )
                      }
                      onChange={(event) => {
                        rememberBlockSelection(
                          block.id,
                          event.target.value,
                          event.currentTarget,
                        );
                        updateBlock(index, { ...block, source: event.target.value });
                      }}
                    />
                  </>
                )}
              </li>
            ))}
          </ol>
        )}
        {blocks.length > 0 && renderBlockInsertionBar("bottom")}
        <InfographicEditor
          body={body}
          format={format}
          onBodyChange={onBodyChange}
        />
      </div>
    </details>
  );
}
