"use client";

import { useEffect, useRef, useState } from "react";
import { getVideoEmbedUrl, uploadArticleImage } from "@/lib/article-media";

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;
type GroupChildBlockData =
  | { type: "heading"; level: HeadingLevel; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string };
type GroupChildBlock = GroupChildBlockData & { id: string };

type ArticleBlockData =
  | { type: "heading"; level: HeadingLevel; text: string }
  | { type: "paragraph"; text: string }
  | { type: "link"; text: string; url: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; text: string }
  | { type: "image"; alt: string; url: string; title: string }
  | { type: "video"; url: string; title: string }
  | { type: "markdown"; source: string }
  | { type: "group"; children: GroupChildBlock[] };

type ArticleBlock = ArticleBlockData & { id: string };
type BlockType = ArticleBlock["type"];
type InsertPosition = "start" | "end" | `after:${number}`;
type InlineTextStyle = "underline" | "strikethrough" | "superscript" | "subscript";
type InlineLinkStyle = { url: string; size: number; color: string };

const inlineTextStyles: {
  value: InlineTextStyle;
  label: string;
  buttonText: string;
}[] = [
  { value: "underline", label: "Underline", buttonText: "U" },
  { value: "strikethrough", label: "Strikethrough", buttonText: "S" },
  { value: "superscript", label: "Superscript", buttonText: "x²" },
  { value: "subscript", label: "Subscript", buttonText: "x₂" },
];

function InlineTextStyleControls({
  onApply,
  onApplyLink,
  message,
}: {
  onApply: (style: InlineTextStyle) => void;
  onApplyLink: (link: InlineLinkStyle) => void;
  message?: string;
}) {
  const [linkEditorOpen, setLinkEditorOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkSize, setLinkSize] = useState(18);
  const [linkColor, setLinkColor] = useState("#1d4ed8");

  return (
    <div className="structured-inline-formatting">
      <div role="group" aria-label="Inline text formatting">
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
        <button
          type="button"
          aria-label="Create link for selected text"
          title="Create link"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setLinkEditorOpen((open) => !open)}
        >
          Link
        </button>
      </div>
      {linkEditorOpen && (
        <div className="structured-inline-link-editor">
          <label>
            Link destination
            <input
              type="text"
              value={linkUrl}
              placeholder="https://example.com or /articles/your-post"
              onChange={(event) => setLinkUrl(event.target.value)}
            />
          </label>
          <label>
            Link text size (px)
            <input
              type="number"
              min={8}
              max={72}
              value={linkSize}
              onChange={(event) => setLinkSize(Number(event.target.value))}
            />
          </label>
          <label>
            Link text color
            <input
              type="color"
              value={linkColor}
              onChange={(event) => setLinkColor(event.target.value)}
            />
          </label>
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onApplyLink({ url: linkUrl, size: linkSize, color: linkColor })}
          >
            Apply link
          </button>
        </div>
      )}
      {message ? (
        <span className="structured-inline-formatting-message" role="status">
          {message}
        </span>
      ) : (
        <span className="structured-inline-formatting-help">
          Select text, then choose a style.
        </span>
      )}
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
    block.type === "quote"
  );
}

function createGroupChildBlock(
  type: GroupChildBlock["type"],
  id = crypto.randomUUID(),
): GroupChildBlock {
  if (type === "heading") return { id, type, level: 2, text: "" };
  if (type === "list") return { id, type, ordered: false, items: [""] };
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
  if (block.type === "group") {
    return block.children.map((child) => getGroupChildText(child)).join("\n");
  }
  return block.source;
}

function getGroupChildText(block: GroupChildBlock): string {
  if (block.type === "list") return block.items.join("\n");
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
  if (block.type === "group") return "Mixed content";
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
  const [uploadingImageId, setUploadingImageId] = useState<string | null>(null);
  const [selectedImageFiles, setSelectedImageFiles] = useState<
    Record<string, File | undefined>
  >({});
  const [imageUploadErrors, setImageUploadErrors] = useState<Record<string, string>>({});
  const [textStyleErrors, setTextStyleErrors] = useState<Record<string, string>>({});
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
    card.querySelector<HTMLElement>("textarea, input")?.focus({ preventScroll: true });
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
    } else {
      nextChild.text = currentText;
    }
    updateGroupChild(index, childIndex, nextChild);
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
    if (block.type === "list") {
      updateBlock(index, { ...block, items: value.split(/\r?\n/) });
    } else if (
      block.type === "heading" ||
      block.type === "paragraph" ||
      block.type === "quote"
    ) {
      updateBlock(index, { ...block, text: value });
    }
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

    const destination = link.url.trim().replace(/\s/g, "%20").replace(/[()]/g, (char) =>
      char === "(" ? "%28" : "%29",
    );
    const scheme = destination.match(/^([a-z][a-z\d+.-]*):/i)?.[1]?.toLowerCase();
    if (!destination || (scheme && !["http", "https", "mailto", "tel"].includes(scheme))) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Enter a valid HTTP(S), mail, phone, or relative link destination.",
      }));
      return;
    }
    if (!Number.isInteger(link.size) || link.size < 8 || link.size > 72) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Choose a link text size between 8 and 72 pixels.",
      }));
      return;
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(link.color)) {
      setTextStyleErrors((current) => ({
        ...current,
        [blockId]: "Choose a valid link text color.",
      }));
      return;
    }

    const escapedText = selectedText
      .replace(/\\/g, "\\\\")
      .replace(/\]/g, "\\]");
    const linkedText =
      `[:text[${escapedText}]{size="${link.size}" color="${link.color}"}]` +
      `(${destination})`;
    const nextValue =
      value.slice(0, selectionStart) + linkedText + value.slice(selectionEnd);
    onValueChange(nextValue);
    setTextStyleErrors((current) => {
      const next = { ...current };
      delete next[blockId];
      return next;
    });

    requestAnimationFrame(() => {
      textarea.focus();
      const contentStart = selectionStart + "[:text[".length;
      textarea.setSelectionRange(contentStart, contentStart + escapedText.length);
    });
  }

  function applyInlineTextStyle(
    blockId: string,
    value: string,
    style: InlineTextStyle,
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
    });
  }

  function applyGroupChildTextStyle(
    index: number,
    childIndex: number,
    child: GroupChildBlock,
    style: InlineTextStyle,
  ) {
    applyInlineTextStyle(child.id, getGroupChildText(child), style, (value) => {
      if (child.type === "list") {
        updateGroupChild(index, childIndex, {
          ...child,
          items: value.split(/\r?\n/),
        });
      } else {
        updateGroupChild(index, childIndex, { ...child, text: value });
      }
    });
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
      } else {
        updateGroupChild(index, childIndex, { ...child, text: value });
      }
    });
  }

  function changeBlockType(index: number, type: BlockType) {
    const currentText = getBlockText(blocks[index]);
    const nextBlock = createBlock(type, blocks[index].id);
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
    const block = blocksRef.current.find((current) => current.id === blockId);
    if (!file) {
      setImageUploadError(blockId, "Choose an image file to upload.");
      return;
    }
    if (!block || block.type !== "image") {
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
      const index = latestBlocks.findIndex((current) => current.id === blockId);
      const currentBlock = latestBlocks[index];
      if (!currentBlock || currentBlock.type !== "image") {
        throw new Error("The image block changed before the upload finished.");
      }

      const nextBlocks = latestBlocks.map((current, position) =>
        position === index
          ? {
              ...currentBlock,
              url: uploaded.url,
              title:
                currentBlock.title ||
                `dimensions=${uploaded.width}x${uploaded.height}`,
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
        <div className="structured-editor-heading">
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
              <option value="video">Video embed</option>
              <option value="markdown">Markdown / embed</option>
              <option value="group">Mixed content</option>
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
              <li className="structured-block-card" key={block.id}>
                <div className="structured-block-toolbar">
                  <span className="structured-block-number">{String(index + 1).padStart(2, "0")}</span>
                  <span className="structured-semantic-tag">{semanticLabel(block)}</span>
                  {block.type !== "group" && (
                    <label className="structured-type-select">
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
                      disabled={uploadingImageId === block.id}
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
                          <label className="structured-type-select">
                            Element
                            <select
                              value={child.type}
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
                              message={textStyleErrors[child.id]}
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
                              onChange={(event) =>
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  text: event.target.value,
                                })
                              }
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
                              message={textStyleErrors[child.id]}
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
                              onChange={(event) =>
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  text: event.target.value,
                                })
                              }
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
                              message={textStyleErrors[child.id]}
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
                              onChange={(event) =>
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  items: event.target.value.split(/\r?\n/),
                                })
                              }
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
                              message={textStyleErrors[child.id]}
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
                              onChange={(event) =>
                                updateGroupChild(index, childIndex, {
                                  ...child,
                                  text: event.target.value,
                                })
                              }
                            />
                          </>
                        )}
                      </div>
                    ))}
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
                      </select>
                    </label>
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
                      message={textStyleErrors[block.id]}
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
                      onChange={(event) =>
                        updateBlock(index, { ...block, text: event.target.value })
                      }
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
                      message={textStyleErrors[block.id]}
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
                      onChange={(event) =>
                        updateBlock(index, { ...block, text: event.target.value })
                      }
                    />
                  </>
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
                  <>
                    <InlineTextStyleControls
                      onApply={(style) =>
                        applyInlineTextStyle(
                          block.id,
                          block.items.join("\n"),
                          style,
                          (value) => updateInlineText(index, value),
                        )
                      }
                      onApplyLink={(link) =>
                        applyInlineLink(block.id, block.items.join("\n"), link, (value) =>
                          updateInlineText(index, value),
                        )
                      }
                      message={textStyleErrors[block.id]}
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
                      onChange={(event) =>
                        updateBlock(index, {
                          ...block,
                          items: event.target.value.split(/\r?\n/),
                        })
                      }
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
                      message={textStyleErrors[block.id]}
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
                      onChange={(event) =>
                        updateBlock(index, { ...block, text: event.target.value })
                      }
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
      </div>
    </details>
  );
}
