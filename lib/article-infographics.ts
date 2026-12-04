export type InfographicType =
  | "stat-grid"
  | "process-steps"
  | "comparison"
  | "bar-chart";

export type InfographicCardStyle = "soft" | "outline" | "solid";

export interface InfographicAppearance {
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  cardStyle: InfographicCardStyle;
  columns: 1 | 2 | 3 | 4;
}

interface InfographicBase {
  type: InfographicType;
  title: string;
  appearance: InfographicAppearance;
}

export interface StatGridInfographic extends InfographicBase {
  type: "stat-grid";
  items: Array<{ label: string; value: string; caption: string }>;
}

export interface ProcessStepsInfographic extends InfographicBase {
  type: "process-steps";
  steps: Array<{ label: string; detail: string }>;
}

export interface ComparisonInfographic extends InfographicBase {
  type: "comparison";
  leftTitle: string;
  leftItems: string[];
  rightTitle: string;
  rightItems: string[];
}

export interface BarChartInfographic extends InfographicBase {
  type: "bar-chart";
  items: Array<{ label: string; value: number; display: string }>;
}

export type ArticleInfographic =
  | StatGridInfographic
  | ProcessStepsInfographic
  | ComparisonInfographic
  | BarChartInfographic;

export const DEFAULT_INFOGRAPHIC_APPEARANCE: InfographicAppearance = {
  accentColor: "#2563eb",
  backgroundColor: "#f8fafc",
  surfaceColor: "#ffffff",
  textColor: "#0f172a",
  cardStyle: "soft",
  columns: 3,
};

export interface InfographicBlock {
  start: number;
  end: number;
  raw: string;
  data: ArticleInfographic | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function readString(
  value: unknown,
  options: { required?: boolean; maxLength?: number } = {},
): string | null {
  if (value === undefined && !options.required) return "";
  if (
    typeof value !== "string" ||
    value.length > (options.maxLength ?? 500) ||
    (options.required && !value.trim())
  ) {
    return null;
  }
  return value;
}

function readAppearance(value: unknown): InfographicAppearance | null {
  const raw = isRecord(value) ? value : {};
  const color = (key: keyof Pick<
    InfographicAppearance,
    "accentColor" | "backgroundColor" | "surfaceColor" | "textColor"
  >) => {
    const candidate = raw[key];
    if (candidate === undefined) return DEFAULT_INFOGRAPHIC_APPEARANCE[key];
    return typeof candidate === "string" && /^#[0-9a-f]{6}$/i.test(candidate)
      ? candidate
      : null;
  };
  const accentColor = color("accentColor");
  const backgroundColor = color("backgroundColor");
  const surfaceColor = color("surfaceColor");
  const textColor = color("textColor");
  const cardStyle =
    raw.cardStyle === undefined
      ? DEFAULT_INFOGRAPHIC_APPEARANCE.cardStyle
      : raw.cardStyle;
  const columns =
    raw.columns === undefined ? DEFAULT_INFOGRAPHIC_APPEARANCE.columns : raw.columns;

  if (
    !accentColor ||
    !backgroundColor ||
    !surfaceColor ||
    !textColor ||
    !["soft", "outline", "solid"].includes(String(cardStyle)) ||
    ![1, 2, 3, 4].includes(Number(columns))
  ) {
    return null;
  }

  return {
    accentColor,
    backgroundColor,
    surfaceColor,
    textColor,
    cardStyle: cardStyle as InfographicCardStyle,
    columns: Number(columns) as InfographicAppearance["columns"],
  };
}

function readStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 20) return null;
  const items = value.map((item) => readString(item, { required: true, maxLength: 300 }));
  return items.every((item): item is string => item !== null) ? items : null;
}

export function parseArticleInfographic(value: unknown): ArticleInfographic | null {
  if (!isRecord(value) || typeof value.type !== "string") return null;
  const title = readString(value.title, { maxLength: 120 });
  const appearance = readAppearance(value.appearance);
  if (title === null || !appearance) return null;

  if (value.type === "stat-grid" && Array.isArray(value.items) && value.items.length <= 20) {
    const items = value.items.map((item) => {
      if (!isRecord(item)) return null;
      const label = readString(item.label, { required: true, maxLength: 100 });
      const metric = readString(item.value, { required: true, maxLength: 60 });
      const caption = readString(item.caption, { maxLength: 180 });
      return label === null || metric === null || caption === null
        ? null
        : { label, value: metric, caption };
    });
    return items.every((item) => item !== null)
      ? { type: value.type, title, appearance, items }
      : null;
  }

  if (
    value.type === "process-steps" &&
    Array.isArray(value.steps) &&
    value.steps.length <= 20
  ) {
    const steps = value.steps.map((step) => {
      if (!isRecord(step)) return null;
      const label = readString(step.label, { required: true, maxLength: 100 });
      const detail = readString(step.detail, { maxLength: 300 });
      return label === null || detail === null ? null : { label, detail };
    });
    return steps.every((step) => step !== null)
      ? { type: value.type, title, appearance, steps }
      : null;
  }

  if (value.type === "comparison") {
    const leftTitle = readString(value.leftTitle, { required: true, maxLength: 100 });
    const leftItems = readStringArray(value.leftItems);
    const rightTitle = readString(value.rightTitle, { required: true, maxLength: 100 });
    const rightItems = readStringArray(value.rightItems);
    if (
      leftTitle !== null &&
      leftItems !== null &&
      rightTitle !== null &&
      rightItems !== null
    ) {
      return {
        type: value.type,
        title,
        appearance,
        leftTitle,
        leftItems,
        rightTitle,
        rightItems,
      };
    }
  }

  if (value.type === "bar-chart" && Array.isArray(value.items) && value.items.length <= 20) {
    const items = value.items.map((item) => {
      if (
        !isRecord(item) ||
        typeof item.value !== "number" ||
        !Number.isFinite(item.value) ||
        item.value < 0
      ) {
        return null;
      }
      const label = readString(item.label, { required: true, maxLength: 100 });
      const display = readString(item.display, { maxLength: 60 });
      return label === null || display === null
        ? null
        : { label, value: item.value, display };
    });
    return items.every((item) => item !== null)
      ? { type: value.type, title, appearance, items }
      : null;
  }

  return null;
}

export function parseArticleInfographicJson(raw: string): ArticleInfographic | null {
  try {
    return parseArticleInfographic(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function serializeArticleInfographic(data: ArticleInfographic): string {
  return `\`\`\`infographic\n${JSON.stringify(data, null, 2)}\n\`\`\``;
}

export function getInfographicBlocks(markdown: string): InfographicBlock[] {
  const pattern = /^```infographic[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/gm;
  const blocks: InfographicBlock[] = [];
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(markdown)) !== null) {
    blocks.push({
      start: match.index,
      end: match.index + match[0].length,
      raw: match[0],
      data: parseArticleInfographicJson(match[1]),
    });
  }
  return blocks;
}

export function replaceInfographicBlock(
  markdown: string,
  index: number,
  replacement: string | null,
): string {
  const block = getInfographicBlocks(markdown)[index];
  if (!block) return markdown;
  const next = markdown.slice(0, block.start) + (replacement ?? "") + markdown.slice(block.end);
  return next.replace(/\n{3,}/g, "\n\n").trim();
}

export function appendInfographicBlock(markdown: string, data: ArticleInfographic): string {
  const separator = markdown.trim() ? "\n\n" : "";
  return `${markdown.trimEnd()}${separator}${serializeArticleInfographic(data)}`;
}
