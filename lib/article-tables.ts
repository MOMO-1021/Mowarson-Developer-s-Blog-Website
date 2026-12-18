import { extractArticleText } from "./article-markdown-text";

export type TableAlignment = "left" | "center" | "right" | null;

export interface ArticleTableData {
  headers: string[];
  rows: string[][];
  alignments: TableAlignment[];
}

export interface ExtractedMarkdownTable {
  heading?: string;
  table: ArticleTableData;
}

export interface TableLinkReference {
  text: string;
  url: string;
}

function unescapeTableCell(cell: string): string {
  return cell.trim().replace(/\\\|/g, "|");
}

function escapeTableCell(cell: string): string {
  return cell
    .replace(/\r?\n/g, " ")
    .replace(/\\\|/g, "|")
    .replace(/\|/g, "\\|")
    .trim();
}

function isNonTableBlockStart(line: string): boolean {
  return /^ {0,3}(?:#{1,6}\s|```|>\s?|(?:[-+*]|\d+\.)\s|---+\s*$|:::)/.test(line);
}

/**
 * Splits a single Markdown pipe-table row into unescaped, trimmed cell strings.
 * Returns null if the line does not contain an unescaped pipe separator.
 */
export function splitMarkdownTableRow(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed || isNonTableBlockStart(line)) return null;

  const cells: string[] = [];
  let current = "";
  let escaped = false;
  let hasPipe = false;

  for (let index = 0; index < trimmed.length; index += 1) {
    const char = trimmed[index];
    if (escaped) {
      current += `\\${char}`;
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === "|") {
      hasPipe = true;
      cells.push(current);
      current = "";
      continue;
    }
    current += char;
  }

  if (escaped) {
    current += "\\";
  }
  if (!hasPipe) return null;
  cells.push(current);

  if (trimmed.startsWith("|")) {
    cells.shift();
  }
  if (trimmed.endsWith("|") && cells.length > 0 && cells[cells.length - 1].trim() === "") {
    cells.pop();
  }

  return cells.length > 0 ? cells.map(unescapeTableCell) : null;
}

/**
 * Parses a Markdown table delimiter row (e.g. `| --- | :--- | ---: | :---: |`).
 */
export function parseTableDelimiterRow(line: string): TableAlignment[] | null {
  const cells = splitMarkdownTableRow(line);
  if (!cells || cells.length === 0) return null;

  const alignments: TableAlignment[] = [];
  for (const cell of cells) {
    if (!/^:?-{1,}:?$/.test(cell)) return null;
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) alignments.push("center");
    else if (right) alignments.push("right");
    else if (left) alignments.push("left");
    else alignments.push(null);
  }
  return alignments;
}

/**
 * Returns true when `lines[index]` and `lines[index + 1]` begin a Markdown pipe table.
 */
export function isMarkdownTableStart(lines: string[], index: number): boolean {
  if (index + 1 >= lines.length) return false;
  const headers = splitMarkdownTableRow(lines[index]);
  if (!headers) return false;
  const alignments = parseTableDelimiterRow(lines[index + 1]);
  return Boolean(alignments && alignments.length === headers.length);
}

/**
 * Normalizes row and alignment arrays to match the column count of `headers`.
 */
export function normalizeTableShape(table: ArticleTableData): ArticleTableData {
  const colCount = Math.max(1, table.headers.length);
  const headers = Array.from({ length: colCount }, (_, idx) => table.headers[idx] ?? "");
  const alignments = Array.from({ length: colCount }, (_, idx) => table.alignments[idx] ?? null);
  const sourceRows = table.rows.length > 0 ? table.rows : [Array(colCount).fill("")];
  const rows = sourceRows.map((row) =>
    Array.from({ length: colCount }, (_, idx) => row[idx] ?? ""),
  );
  return { headers, rows, alignments };
}

/**
 * Parses a Markdown pipe table starting at `startIndex`.
 */
export function parseMarkdownTableAt(
  lines: string[],
  startIndex: number,
): { table: ArticleTableData; nextIndex: number } | null {
  if (!isMarkdownTableStart(lines, startIndex)) return null;

  const headers = splitMarkdownTableRow(lines[startIndex]);
  const alignments = parseTableDelimiterRow(lines[startIndex + 1]);
  if (!headers || !alignments) return null;

  const colCount = headers.length;
  const rows: string[][] = [];
  let cursor = startIndex + 2;

  while (cursor < lines.length) {
    const line = lines[cursor];
    if (!line.trim()) break;
    const rowCells = splitMarkdownTableRow(line);
    if (!rowCells) break;
    rows.push(Array.from({ length: colCount }, (_, col) => rowCells[col] ?? ""));
    cursor += 1;
  }

  return {
    table: normalizeTableShape({ headers, rows, alignments }),
    nextIndex: cursor,
  };
}

/**
 * Serializes structured table data into a clean GitHub-Flavored Markdown pipe table.
 */
export function serializeMarkdownTable(table: ArticleTableData): string {
  const normalized = normalizeTableShape(table);
  const headerLine = `| ${normalized.headers.map(escapeTableCell).join(" | ")} |`;
  const delimiterLine = `| ${normalized.alignments
    .map((align) => {
      if (align === "center") return ":---:";
      if (align === "right") return "---:";
      if (align === "left") return ":---";
      return "---";
    })
    .join(" | ")} |`;
  const rowLines = normalized.rows.map(
    (row) => `| ${row.map(escapeTableCell).join(" | ")} |`,
  );
  return [headerLine, delimiterLine, ...rowLines].join("\n");
}

export function createDefaultTable(): ArticleTableData {
  return {
    headers: ["Column 1", "Column 2", "Column 3"],
    rows: [
      ["", "", ""],
      ["", "", ""],
    ],
    alignments: [null, null, null],
  };
}

/**
 * Extracts all Markdown pipe tables from an article or glossary Markdown body,
 * pairing each table with its nearest preceding heading when available.
 */
export function extractMarkdownTables(markdown: string): ExtractedMarkdownTable[] {
  const lines = markdown.split(/\r?\n/);
  const extracted: ExtractedMarkdownTable[] = [];
  let inCodeFence = false;
  let currentHeading: string | undefined;
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (/^ {0,3}```/.test(line)) {
      inCodeFence = !inCodeFence;
      index += 1;
      continue;
    }
    if (inCodeFence) {
      index += 1;
      continue;
    }

    const headingMatch = line.match(/^ {0,3}#{1,6}\s+(.+)$/);
    if (headingMatch) {
      const headingText = extractArticleText(headingMatch[1]);
      if (headingText) {
        currentHeading = headingText;
      }
      index += 1;
      continue;
    }

    const parsed = parseMarkdownTableAt(lines, index);
    if (parsed) {
      extracted.push({
        ...(currentHeading ? { heading: currentHeading } : {}),
        table: parsed.table,
      });
      index = parsed.nextIndex;
      continue;
    }

    index += 1;
  }

  return extracted;
}

function extractMarkdownLinksFromCell(cell: string): TableLinkReference[] {
  const links: TableLinkReference[] = [];
  let index = 0;

  while (index < cell.length) {
    if (cell[index] === "\\") {
      index += 2;
      continue;
    }
    if (cell[index] !== "[" || (index > 0 && cell[index - 1] === "!")) {
      index += 1;
      continue;
    }

    let depth = 1;
    let labelEnd = -1;
    for (let cursor = index + 1; cursor < cell.length; cursor += 1) {
      if (cell[cursor] === "\\") {
        cursor += 1;
        continue;
      }
      if (cell[cursor] === "[") depth += 1;
      else if (cell[cursor] === "]") {
        depth -= 1;
        if (depth === 0) {
          labelEnd = cursor;
          break;
        }
      }
    }

    if (labelEnd < 0 || cell[labelEnd + 1] !== "(") {
      index += 1;
      continue;
    }

    let parenDepth = 1;
    let urlEnd = -1;
    for (let cursor = labelEnd + 2; cursor < cell.length; cursor += 1) {
      const char = cell[cursor];
      if (char === "\\") {
        cursor += 1;
        continue;
      }
      if (char === "\r" || char === "\n") break;
      if (char === "(") parenDepth += 1;
      else if (char === ")") {
        parenDepth -= 1;
        if (parenDepth === 0) {
          urlEnd = cursor;
          break;
        }
      }
    }

    if (urlEnd < 0) {
      index += 1;
      continue;
    }

    const rawLabel = cell.slice(index + 1, labelEnd);
    const rawTarget = cell.slice(labelEnd + 2, urlEnd).trim();
    const rawUrl = rawTarget.replace(/\s+"(?:\\.|[^"\\])*"$/, "").trim();
    if (/^(?:https?:\/\/|\/(?!\/)|mailto:|tel:|#)/i.test(rawUrl)) {
      links.push({
        text: extractArticleText(rawLabel),
        url: rawUrl,
      });
    }
    index = urlEnd + 1;
  }

  return links;
}

/**
 * Extracts unique Markdown links (including styled `:text[...]` links) from table headers and cells.
 */
export function extractTableLinks(table: ArticleTableData): TableLinkReference[] {
  const seen = new Set<string>();
  const links: TableLinkReference[] = [];
  const allCells = [...table.headers, ...table.rows.flat()];

  for (const cell of allCells) {
    for (const link of extractMarkdownLinksFromCell(cell)) {
      if (seen.has(link.url)) continue;
      seen.add(link.url);
      links.push(link);
    }
  }

  return links;
}
