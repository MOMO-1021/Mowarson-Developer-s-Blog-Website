function unwrapTextDirectives(source: string): string {
  let result = "";
  let index = 0;

  while (index < source.length) {
    const directiveStart = source.indexOf(":text[", index);
    if (directiveStart === -1) {
      result += source.slice(index);
      break;
    }

    result += source.slice(index, directiveStart);
    const contentStart = directiveStart + ":text[".length;
    let depth = 1;
    let contentEnd = -1;

    for (let cursor = contentStart; cursor < source.length; cursor += 1) {
      if (source[cursor] === "\\") {
        cursor += 1;
      } else if (source[cursor] === "[") {
        depth += 1;
      } else if (source[cursor] === "]") {
        depth -= 1;
        if (depth === 0) {
          contentEnd = cursor;
          break;
        }
      }
    }

    if (
      contentEnd === -1 ||
      source[contentEnd + 1] !== "{" ||
      source.indexOf("}", contentEnd + 2) === -1
    ) {
      result += ":text[";
      index = contentStart;
      continue;
    }

    const attributesEnd = source.indexOf("}", contentEnd + 2);
    result += unwrapTextDirectives(source.slice(contentStart, contentEnd));
    index = attributesEnd + 1;
  }

  return result;
}

export function extractArticleText(markdown: string): string {
  return unwrapTextDirectives(markdown)
    .replace(/^ {0,3}:::article-content\s*$/gm, " ")
    .replace(/^ {0,3}:::\s*$/gm, " ")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^ {0,3}#{1,6}\s+/gm, "")
    .replace(/^ {0,3}(?:[-+*]|\d+\.)\s+/gm, "")
    .replace(/^ {0,3}>\s?/gm, "")
    .replace(/^ {0,3}```[^\r\n]*$/gm, " ")
    .replace(/[*_`~]/g, "")
    .replace(/\\([\\`*_{}\[\]()#+\-.!>])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
