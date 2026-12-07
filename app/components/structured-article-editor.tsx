"use client";

import { useEffect, useRef, useState } from "react";

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

type ArticleBlock =
  | { type: "heading"; level: HeadingLevel; text: string }
  | { type: "paragraph"; text: string }
  | { type: "link"; text: string; url: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "image"; alt: string; url: string; title: string }
  | { type: "markdown"; source: string };

type BlockType = ArticleBlock["type"];
type InsertPosition = "start" | "end" | `after:${number}`;

function isBlockStart(line: string): boolean {
  return (
    /^ {0,3}(?:#{1,6}\s|```|>\s?|(?:[-+*]|\d+\.)\s|---+\s*$)/.test(line) ||
    /^!\[[^\]]*\]\(/.test(line) ||
    /^\[[^\]]+\]\([^)]+\)$/.test(line) ||
    /^\s*<!--/.test(line)
  );
}

function parseMarkdownBlocks(source: string): ArticleBlock[] {
  const lines = source.split(/\r?\n/);
  const blocks: ArticleBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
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

    const image = line.match(/^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/);
    if (image) {
      blocks.push({
        type: "image",
        alt: image[1],
        url: image[2],
        title: image[3] ?? "",
      });
      index += 1;
      continue;
    }

    const link = line.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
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

    const paragraphLines = [line];
    index += 1;
    while (
      index < lines.length &&
      lines[index].trim() &&
      !isBlockStart(lines[index])
    ) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paragraphLines.join("\n") });
  }

  return blocks;
}

function escapeParagraphStart(text: string): string {
  return text.replace(
    /^(\s{0,3})(#{1,6}\s|(?:[-+*]|\d+\.)\s|>\s?|```)/gm,
    "$1\\$2",
  );
}

function serializeBlock(block: ArticleBlock): string {
  if (block.type === "heading") {
    return `${"#".repeat(block.level)} ${block.text.trim()}`;
  }
  if (block.type === "paragraph") {
    return escapeParagraphStart(block.text.trim());
  }
  if (block.type === "link") {
    const text = block.text.trim().replace(/[\[\]]/g, "\\$&");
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
    const alt = block.alt
      .replace(/\\/g, "\\\\")
      .replace(/[\[\]]/g, "\\$&");
    const url = block.url.trim().replace(/\s/g, "%20").replace(/[()]/g, (char) =>
      char === "(" ? "%28" : "%29",
    );
    return `![${alt}](${url}${block.title ? ` "${block.title}"` : ""})`;
  }
  return block.source.trim();
}

function serializeBlocks(blocks: ArticleBlock[]): string {
  return blocks.map(serializeBlock).filter(Boolean).join("\n\n");
}

function createBlock(type: BlockType): ArticleBlock {
  if (type === "heading") return { type, level: 2, text: "" };
  if (type === "paragraph" || type === "quote") return { type, text: "" };
  if (type === "link") return { type, text: "", url: "" };
  if (type === "list") return { type, ordered: false, items: [""] };
  if (type === "image") return { type, alt: "", url: "", title: "" };
  return { type, source: "" };
}

function getBlockText(block: ArticleBlock): string {
  if (block.type === "heading" || block.type === "paragraph" || block.type === "quote") {
    return block.text;
  }
  if (block.type === "link") return block.text;
  if (block.type === "list") return block.items.join("\n");
  if (block.type === "image") return block.alt;
  return block.source;
}

function semanticLabel(block: ArticleBlock): string {
  if (block.type === "heading") return `<h${block.level}>`;
  if (block.type === "paragraph") return "<p>";
  if (block.type === "link") return "<a>";
  if (block.type === "list") return block.ordered ? "<ol><li>" : "<ul><li>";
  if (block.type === "quote") return "<blockquote>";
  if (block.type === "image") return "<figure><img>";
  return "Markdown";
}

export function StructuredArticleEditor({
  body,
  onBodyChange,
}: {
  body: string;
  onBodyChange: (body: string) => void;
}) {
  const [blocks, setBlocks] = useState(() => parseMarkdownBlocks(body));
  const [insertPosition, setInsertPosition] = useState<InsertPosition>("end");
  const [focusBlockIndex, setFocusBlockIndex] = useState<number | null>(null);
  const lastEmittedBody = useRef(body);
  const blockListRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (body === lastEmittedBody.current) return;
    setBlocks(parseMarkdownBlocks(body));
    lastEmittedBody.current = body;
  }, [body]);

  useEffect(() => {
    if (focusBlockIndex === null) return;
    const card = blockListRef.current?.querySelectorAll<HTMLLIElement>(
      ".structured-block-card",
    )[focusBlockIndex];
    if (!card) return;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.querySelector<HTMLElement>("textarea, input")?.focus({ preventScroll: true });
    setFocusBlockIndex(null);
  }, [blocks, focusBlockIndex]);

  function commit(nextBlocks: ArticleBlock[]) {
    setBlocks(nextBlocks);
    const nextBody = serializeBlocks(nextBlocks);
    lastEmittedBody.current = nextBody;
    onBodyChange(nextBody);
  }

  function updateBlock(index: number, block: ArticleBlock) {
    commit(blocks.map((current, position) => (position === index ? block : current)));
  }

  function changeBlockType(index: number, type: BlockType) {
    const currentText = getBlockText(blocks[index]);
    const nextBlock = createBlock(type);
    if (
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
    } else {
      nextBlock.source = currentText;
    }
    updateBlock(index, nextBlock);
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

  function moveBlock(index: number, offset: -1 | 1) {
    const target = index + offset;
    if (target < 0 || target >= blocks.length) return;
    const nextBlocks = [...blocks];
    [nextBlocks[index], nextBlocks[target]] = [nextBlocks[target], nextBlocks[index]];
    commit(nextBlocks);
  }

  return (
    <section className="structured-article-editor" aria-label="Structured article content">
      <div className="structured-editor-heading">
        <div>
          <strong>Article content blocks</strong>
          <p>
            New blocks go at the selected position (the end by default). Choose an
            element to add it, then write in its focused placeholder. Use the arrows
            to reorder blocks; the article title above is the page H1.
          </p>
        </div>
        <label className="structured-add-block">
          Position
          <select
            aria-label="Block insertion position"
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
            <option value="markdown">Markdown / embed</option>
          </select>
        </label>
      </div>

      {blocks.length === 0 ? (
        <p className="structured-editor-empty">
          No content blocks yet. Choose an element above to begin writing.
        </p>
      ) : (
        <ol className="structured-block-list" ref={blockListRef}>
          {blocks.map((block, index) => (
            <li className="structured-block-card" key={index}>
              <div className="structured-block-toolbar">
                <span className="structured-block-number">{String(index + 1).padStart(2, "0")}</span>
                <span className="structured-semantic-tag">{semanticLabel(block)}</span>
                <label className="structured-type-select">
                  Element
                  <select
                    value={block.type}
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
                    <option value="markdown">Markdown / embed</option>
                  </select>
                </label>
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
                    onClick={() => commit(blocks.filter((_, position) => position !== index))}
                  >
                    Remove
                  </button>
                </div>
              </div>

              {block.type === "heading" && (
                <textarea
                  aria-label={`Heading H${block.level} text`}
                  rows={2}
                  placeholder={`Write the H${block.level} heading here…`}
                  value={block.text}
                  onChange={(event) =>
                    updateBlock(index, { ...block, text: event.target.value })
                  }
                />
              )}
              {block.type === "paragraph" && (
                <textarea
                  aria-label="Paragraph text"
                  rows={4}
                  placeholder="Write one focused paragraph (about 2–4 sentences)…"
                  value={block.text}
                  onChange={(event) =>
                    updateBlock(index, { ...block, text: event.target.value })
                  }
                />
              )}
              {block.type === "link" && (
                <div className="structured-link-fields">
                  <input
                    aria-label="Link text"
                    placeholder="Descriptive link text"
                    value={block.text}
                    onChange={(event) =>
                      updateBlock(index, { ...block, text: event.target.value })
                    }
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
                <textarea
                  aria-label={block.ordered ? "Numbered list items" : "Bulleted list items"}
                  rows={Math.max(3, block.items.length)}
                  placeholder="Write one list item per line…"
                  value={block.items.join("\n")}
                  onChange={(event) =>
                    updateBlock(index, {
                      ...block,
                      items: event.target.value.split(/\r?\n/),
                    })
                  }
                />
              )}
              {block.type === "quote" && (
                <textarea
                  aria-label="Quote text"
                  rows={3}
                  placeholder="Write the quotation or pull quote…"
                  value={block.text}
                  onChange={(event) =>
                    updateBlock(index, { ...block, text: event.target.value })
                  }
                />
              )}
              {block.type === "image" && (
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
              )}
              {block.type === "markdown" && (
                <textarea
                  aria-label="Markdown or embed source"
                  rows={5}
                  placeholder="Paste an infographic, video, callout, or other Markdown block…"
                  value={block.source}
                  onChange={(event) =>
                    updateBlock(index, { ...block, source: event.target.value })
                  }
                />
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
