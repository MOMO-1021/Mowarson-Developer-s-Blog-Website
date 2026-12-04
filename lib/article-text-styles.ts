export const ARTICLE_FONT_FAMILIES = [
  {
    value: "system",
    label: "System UI",
    stack: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  { value: "arial", label: "Arial", stack: "Arial, Helvetica, sans-serif" },
  { value: "helvetica", label: "Helvetica", stack: "Helvetica, Arial, sans-serif" },
  { value: "verdana", label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
  { value: "tahoma", label: "Tahoma", stack: "Tahoma, Geneva, sans-serif" },
  {
    value: "trebuchet",
    label: "Trebuchet MS",
    stack: '"Trebuchet MS", Helvetica, sans-serif',
  },
  { value: "georgia", label: "Georgia", stack: "Georgia, serif" },
  {
    value: "times",
    label: "Times New Roman",
    stack: '"Times New Roman", Times, serif',
  },
  {
    value: "palatino",
    label: "Palatino Linotype",
    stack: '"Palatino Linotype", "Book Antiqua", Palatino, serif',
  },
  { value: "garamond", label: "Garamond", stack: "Garamond, serif" },
  { value: "baskerville", label: "Baskerville", stack: "Baskerville, serif" },
  { value: "courier", label: "Courier New", stack: '"Courier New", Courier, monospace' },
  { value: "lucida-console", label: "Lucida Console", stack: '"Lucida Console", monospace' },
  { value: "consolas", label: "Consolas", stack: "Consolas, monospace" },
  { value: "comic-sans", label: "Comic Sans MS", stack: '"Comic Sans MS", cursive' },
  { value: "impact", label: "Impact", stack: "Impact, Haettenschweiler, sans-serif" },
  { value: "optima", label: "Optima", stack: "Optima, sans-serif" },
  { value: "cursive", label: "Cursive", stack: "cursive" },
  { value: "fantasy", label: "Fantasy", stack: "fantasy" },
] as const;

const customFontPattern = /^[a-zA-Z0-9][a-zA-Z0-9 _-]{0,49}$/;
const uploadedFontIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function getArticleFontStack(value: string): string | null {
  const knownFont = ARTICLE_FONT_FAMILIES.find((font) => font.value === value);
  if (knownFont) return knownFont.stack;
  const uploadedFontId = value.match(/^uploaded:(.+)$/)?.[1];
  if (uploadedFontId && uploadedFontIdPattern.test(uploadedFontId)) {
    return `article-font-${uploadedFontId}`;
  }
  if (!value.startsWith("custom:")) return null;

  let customFont: string;
  try {
    customFont = decodeURIComponent(value.slice("custom:".length));
  } catch {
    return null;
  }
  return customFontPattern.test(customFont) ? `"${customFont}", sans-serif` : null;
}

export function createCustomFontValue(value: string): string | null {
  const customFont = value.trim();
  return customFontPattern.test(customFont)
    ? `custom:${encodeURIComponent(customFont)}`
    : null;
}
