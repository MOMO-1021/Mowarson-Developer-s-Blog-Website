import React from "react";
import ReactMarkdown from "react-markdown";
import remarkDirective from "remark-directive";
import type { Root } from "mdast";
import type { ContainerDirective, TextDirective } from "mdast-util-directive";
import type { Node, Parent } from "unist";
import type { Plugin } from "unified";
import { getVideoEmbedUrl } from "@/lib/article-media";
import {
  parseArticleInfographicJson,
} from "@/lib/article-infographics";
import { getArticleFontStack } from "@/lib/article-text-styles";
import { headingToId } from "@/lib/blog-taxonomy";

const remarkArticleTextStyles: Plugin<[], Root> = () => (tree) => {
  function visit(node: Node) {
    if (node.type === "textDirective") {
      const directive = node as TextDirective;
      if (directive.name === "text") {
        const attributes = directive.attributes ?? {};
        const font = typeof attributes.font === "string" ? attributes.font : "";
        const size = Number(attributes.size);
        const color = typeof attributes.color === "string" ? attributes.color : "";
        const background =
          typeof attributes.background === "string" ? attributes.background : "";
        const shape = typeof attributes.shape === "string" ? attributes.shape : "";
        const weight = Number(attributes.weight);
        const classNames = ["article-text-style"];

        if (getArticleFontStack(font)) {
          classNames.push(`font-${encodeURIComponent(font)}`);
        }
        if (Number.isInteger(size) && size >= 8 && size <= 72) {
          classNames.push(`size-${size}`);
        }
        if (Number.isInteger(weight) && weight >= 100 && weight <= 900) {
          classNames.push(`weight-${weight}`);
        }
        if (attributes.italic === "true") {
          classNames.push("italic");
        }
        if (attributes.bold === "true") {
          classNames.push("bold");
        }
        if (attributes.underline === "true") {
          classNames.push("underline");
        }
        if (attributes.strikethrough === "true") {
          classNames.push("strikethrough");
        }
        if (attributes.superscript === "true") {
          classNames.push("superscript");
        }
        if (attributes.subscript === "true") {
          classNames.push("subscript");
        }
        if (attributes.leftBar === "true") {
          classNames.push("left-bar");
        }
        if (/^#[0-9a-fA-F]{6}$/.test(color)) {
          classNames.push(`color-${color.slice(1)}`);
        }
        if (/^#[0-9a-fA-F]{6}$/.test(background)) {
          classNames.push(`background-${background.slice(1)}`);
        }
        if (["rounded", "square", "pill"].includes(shape)) {
          classNames.push(`shape-${shape}`);
        }
        if (
          attributes.boxSize &&
          ["small", "medium", "large"].includes(attributes.boxSize)
        ) {
          classNames.push(`box-size-${attributes.boxSize}`);
        }

        directive.data = {
          ...directive.data,
          hName: "span",
          hProperties: { className: classNames },
        };
      }
    }

    if (node.type === "containerDirective") {
      const directive = node as ContainerDirective;
      if (directive.name === "article-content") {
        directive.data = {
          ...directive.data,
          hName: "div",
          hProperties: { className: ["article-content-group"] },
        };
      }
    }

    if ("children" in node) {
      (node as Parent).children.forEach(visit);
    }
  }

  return visit(tree);
};

function VideoBlock({ raw }: { raw: string }) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return (
      <div className="info-card info-error">
        <strong>Video embed syntax note:</strong> Check the JSON formatting inside the{" "}
        <code>```video</code> block.
      </div>
    );
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return (
      <div className="info-card info-error">
        Video embed data must be a JSON object with a video URL.
      </div>
    );
  }
  const data = parsed as { url?: unknown; title?: unknown };
  const embedUrl = typeof data.url === "string" ? getVideoEmbedUrl(data.url) : null;
  if (!embedUrl) {
    return (
      <div className="info-card info-error">
        Use a valid YouTube or Vimeo video URL in the <code>```video</code> block.
      </div>
    );
  }

  return (
    <figure className="post-video">
      <div className="post-video-frame">
        <iframe
          src={embedUrl}
          title={typeof data.title === "string" && data.title.trim() ? data.title : "Embedded video"}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      {typeof data.title === "string" && data.title.trim() && (
        <figcaption>{data.title}</figcaption>
      )}
    </figure>
  );
}

function InfographicBlock({ raw }: { raw: string }) {
  const data = parseArticleInfographicJson(raw);
  if (!data) {
    return (
      <div className="info-card info-error">
        <strong>Infographic data issue:</strong> Check the JSON and required fields inside the{" "}
        <code>```infographic</code> block.
      </div>
    );
  }

  const appearance = data.appearance;
  const isSolid = appearance.cardStyle === "solid";
  const rootStyle: React.CSSProperties = {
    backgroundColor: isSolid
      ? appearance.accentColor
      : appearance.cardStyle === "outline"
        ? appearance.surfaceColor
        : appearance.backgroundColor,
    borderColor: appearance.accentColor,
    borderRadius: appearance.cardStyle === "outline" ? 10 : 18,
    color: isSolid ? "#ffffff" : appearance.textColor,
  };
  const panelStyle: React.CSSProperties = {
    backgroundColor: appearance.surfaceColor,
    borderColor: appearance.accentColor,
    color: appearance.textColor,
  };
  const title = data.title.trim();
  const titleStyle: React.CSSProperties = {
    color: isSolid ? "#ffffff" : appearance.textColor,
  };

  if (data.type === "stat-grid" && Array.isArray(data.items)) {
    return (
      <figure className="info-card" style={rootStyle} aria-label={title || "Statistics infographic"}>
        {title && <figcaption className="info-title" style={titleStyle}>{title}</figcaption>}
        <div className="info-stat-grid" data-columns={appearance.columns}>
          {data.items.map((item, idx) => (
            <div key={idx} className="info-stat-item" style={panelStyle}>
              <span
                className="info-stat-value"
                style={{ color: isSolid ? "#ffffff" : appearance.accentColor }}
              >
                {item.value}
              </span>
              <span className="info-stat-label" style={{ color: appearance.textColor }}>
                {item.label}
              </span>
              {item.caption && (
                <span className="info-stat-caption" style={{ color: appearance.textColor }}>
                  {item.caption}
                </span>
              )}
            </div>
          ))}
        </div>
      </figure>
    );
  }

  if (data.type === "process-steps" && Array.isArray(data.steps)) {
    return (
      <figure className="info-card" style={rootStyle} aria-label={title || "Process infographic"}>
        {title && <figcaption className="info-title" style={titleStyle}>{title}</figcaption>}
        <div className="info-steps" data-columns={appearance.columns}>
          {data.steps.map((step, idx) => (
            <div key={idx} className="info-step" style={panelStyle}>
              <span
                className="info-step-num"
                style={{ backgroundColor: appearance.accentColor }}
              >
                {idx + 1}
              </span>
              <div className="info-step-body">
                <strong style={{ color: appearance.textColor }}>{step.label}</strong>
                {step.detail && <p style={{ color: appearance.textColor }}>{step.detail}</p>}
              </div>
            </div>
          ))}
        </div>
      </figure>
    );
  }

  if (data.type === "comparison") {
    return (
      <figure className="info-card" style={rootStyle} aria-label={title || "Comparison infographic"}>
        {title && <figcaption className="info-title" style={titleStyle}>{title}</figcaption>}
        <div className="info-compare-grid">
          <div
            className="info-compare-col is-left"
            style={{ ...panelStyle, borderTopColor: appearance.accentColor }}
          >
            <h4 style={{ color: appearance.textColor }}>{data.leftTitle || "Before"}</h4>
            <ul style={{ color: appearance.textColor }}>
              {(data.leftItems ?? []).map((item, idx) => (
                <li key={idx}>✕ {item}</li>
              ))}
            </ul>
          </div>
          <div
            className="info-compare-col is-right"
            style={{ ...panelStyle, borderTopColor: appearance.accentColor }}
          >
            <h4 style={{ color: appearance.textColor }}>{data.rightTitle || "After"}</h4>
            <ul style={{ color: appearance.textColor }}>
              {(data.rightItems ?? []).map((item, idx) => (
                <li key={idx}>✓ {item}</li>
              ))}
            </ul>
          </div>
        </div>
      </figure>
    );
  }

  if (data.type === "bar-chart" && Array.isArray(data.items)) {
    const max = Math.max(100, ...data.items.map((i) => Number(i.value) || 0));
    return (
      <figure className="info-card" style={rootStyle} aria-label={title || "Bar chart infographic"}>
        {title && <figcaption className="info-title" style={titleStyle}>{title}</figcaption>}
        <div className="info-bars">
          {data.items.map((item, idx) => {
            const pct = Math.max(0, Math.min(100, Math.round(((Number(item.value) || 0) / max) * 100)));
            return (
              <div key={idx} className="info-bar-row">
                <div className="info-bar-head" style={{ color: appearance.textColor }}>
                  <span>{item.label}</span>
                  <strong>{item.display || item.value}</strong>
                </div>
                <div className="info-bar-track" style={{ backgroundColor: appearance.surfaceColor }}>
                  <div
                    className="info-bar-fill"
                    style={{ width: `${pct}%`, background: appearance.accentColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </figure>
    );
  }

  return null;
}

function CalloutBlock({ raw }: { raw: string }) {
  const lines = raw.split(/\r?\n/);
  let type = "takeaway";
  let title = "Key Takeaway";
  const bodyLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith("type:")) {
      type = line.slice(5).trim().toLowerCase() || "takeaway";
    } else if (line.startsWith("title:")) {
      title = line.slice(6).trim() || "Note";
    } else if (line.startsWith("body:")) {
      bodyLines.push(line.slice(5).trim());
    } else if (line.trim()) {
      bodyLines.push(line.trim());
    }
  }

  const icon =
    type === "warning" ? "⚠️" : type === "tip" ? "💡" : type === "info" ? "ℹ️" : "✨";

  return (
    <aside className={`post-callout is-${type}`} role="note">
      <div className="post-callout-title">
        <span aria-hidden="true">{icon}</span> {title}
      </div>
      <p>{bodyLines.join(" ")}</p>
    </aside>
  );
}

function extractNodeText(children: React.ReactNode): string {
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(extractNodeText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(children)) {
    return extractNodeText(children.props.children);
  }
  return "";
}

function getUploadedFontFaceCss(content: string): string {
  const pattern =
    /font="uploaded:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"(?=[^}]*?(\/article-fonts\/\1\.(woff2|woff|ttf|otf)))/g;
  const fonts = new Map<string, string>();
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(content)) !== null) {
    fonts.set(match[1], match[2]);
  }

  return Array.from(fonts, ([id, url]) => {
    const extension = url.split(".").pop();
    const format =
      extension === "ttf" ? "truetype" : extension === "otf" ? "opentype" : extension;
    return `@font-face{font-family:"article-font-${id}";src:url("${url}") format("${format}");font-style:normal;font-weight:400;font-display:swap;}`;
  }).join("\n");
}

export function ArticleMarkdown({ content }: { content: string }) {
  const fontFaceCss = getUploadedFontFaceCss(content);
  return (
    <>
      {fontFaceCss && <style>{fontFaceCss}</style>}
      <ReactMarkdown
        remarkPlugins={[remarkDirective, remarkArticleTextStyles]}
        components={{
          div({ children, className }) {
            if (className?.split(/\s+/).includes("article-content-group")) {
              return <>{children}</>;
            }
            return <div className={className}>{children}</div>;
          },
          span({ children, className }) {
            if (!className?.split(/\s+/).includes("article-text-style")) {
              return <span className={className}>{children}</span>;
            }

            const classes = className.split(/\s+/);
            const fontClass = classes.find((name) => name.startsWith("font-"));
            const sizeClass = classes.find((name) => /^size-\d+$/.test(name));
            const colorClass = classes.find((name) => /^color-[0-9a-fA-F]{6}$/.test(name));
            const backgroundClass = classes.find((name) =>
              /^background-[0-9a-fA-F]{6}$/.test(name),
            );
            const shapeClass = classes.find((name) =>
              /^shape-(rounded|square|pill)$/.test(name),
            );
            const boxSizeClass = classes.find((name) =>
              /^box-size-(small|medium|large)$/.test(name),
            );
            const weightClass = classes.find((name) => /^weight-[1-9]\d{2}$/.test(name));
            const style: React.CSSProperties = { fontSynthesis: "weight style" };
            const textDecorations = [
              classes.includes("underline") ? "underline" : "",
              classes.includes("strikethrough") ? "line-through" : "",
            ].filter(Boolean);

            if (fontClass) {
              try {
                const fontStack = getArticleFontStack(decodeURIComponent(fontClass.slice(5)));
                if (fontStack) style.fontFamily = fontStack;
              } catch {
                // Ignore malformed hand-authored font values.
              }
            }
            if (sizeClass) style.fontSize = `${sizeClass.slice(5)}px`;
            if (colorClass) style.color = `#${colorClass.slice(6)}`;
            if (weightClass) style.fontWeight = Number(weightClass.slice(7));
            else if (classes.includes("bold")) style.fontWeight = 700;
            if (classes.includes("italic")) style.fontStyle = "italic";
            if (textDecorations.length > 0) {
              style.textDecorationLine = textDecorations.join(" ");
            }
            if (classes.includes("superscript")) {
              style.verticalAlign = "super";
              style.fontSize = "0.75em";
            } else if (classes.includes("subscript")) {
              style.verticalAlign = "sub";
              style.fontSize = "0.75em";
            }
            if (backgroundClass) {
              style.backgroundColor = `#${backgroundClass.slice(11)}`;
              style.padding =
                boxSizeClass?.slice(9) === "large"
                  ? "0.3em 0.65em"
                  : boxSizeClass?.slice(9) === "medium"
                    ? "0.2em 0.5em"
                    : "0.12em 0.38em";
            }
            if (backgroundClass && shapeClass) {
              const shape = shapeClass.slice(6);
              style.borderRadius =
                shape === "pill" ? "999px" : shape === "rounded" ? "0.55rem" : "0";
            }

            return (
              <span
                className={classes.includes("left-bar") ? "article-text-left-bar" : undefined}
                style={style}
              >
                {children}
              </span>
            );
          },
          h2({ children }) {
            const id = headingToId(extractNodeText(children));
            return (
              <h2 id={id}>
                {children}
                {id && (
                  <a className="heading-anchor" href={`#${id}`} aria-label="Link to section">
                    #
                  </a>
                )}
              </h2>
            );
          },
          h3({ children }) {
            const id = headingToId(extractNodeText(children));
            return <h3 id={id}>{children}</h3>;
          },
          p({ children, node }) {
            const paragraphChildren = React.Children.toArray(children);
            const imageIndexes = new Set(
              node?.children.flatMap((child, index) =>
                child.type === "element" && child.tagName === "img" ? [index] : [],
              ),
            );
            if (
              imageIndexes.size === 0 &&
              !paragraphChildren.some(
                (child) => React.isValidElement(child) && child.type === "figure",
              )
            ) {
              return <p>{children}</p>;
            }
            return (
              <>
                {paragraphChildren.map((child, index) => {
                  if (
                    imageIndexes.has(index) ||
                    (React.isValidElement(child) && child.type === "figure")
                  ) {
                    return child;
                  }
                  return <p key={`image-paragraph-${index}`}>{child}</p>;
                })}
              </>
            );
          },
          img({ src, alt, title }) {
            const dimensions = title?.match(/^dimensions=(\d+)x(\d+)$/);
            const parsedWidth = Number(dimensions?.[1]);
            const parsedHeight = Number(dimensions?.[2]);
            const hasDimensions =
              Number.isSafeInteger(parsedWidth) &&
              parsedWidth > 0 &&
              Number.isSafeInteger(parsedHeight) &&
              parsedHeight > 0;
            const width = hasDimensions ? parsedWidth : 1200;
            const height = hasDimensions ? parsedHeight : 675;

            return (
              <figure className="post-image">
                <img
                  src={src}
                  alt={alt ?? ""}
                  width={width}
                  height={height}
                  loading="lazy"
                  decoding="async"
                />
                {title && !dimensions && <figcaption>{title}</figcaption>}
              </figure>
            );
          },
          pre({ children }) {
            if (React.isValidElement<{ className?: string; children?: React.ReactNode }>(children)) {
              const cls = children.props.className ?? "";
              const raw = extractNodeText(children.props.children).trim();
              if (cls.includes("language-infographic")) {
                return <InfographicBlock raw={raw} />;
              }
              if (cls.includes("language-video")) {
                return <VideoBlock raw={raw} />;
              }
              if (cls.includes("language-callout")) {
                return <CalloutBlock raw={raw} />;
              }
            }
            return <pre>{children}</pre>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </>
  );
}
