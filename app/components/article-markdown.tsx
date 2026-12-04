"use client";

import React from "react";
import ReactMarkdown from "react-markdown";
import remarkDirective from "remark-directive";
import type { Root } from "mdast";
import type { TextDirective } from "mdast-util-directive";
import type { Node, Parent } from "unist";
import type { Plugin } from "unified";
import { getVideoEmbedUrl } from "@/lib/article-media";
import { getArticleFontStack } from "@/lib/article-text-styles";
import { headingToId } from "@/lib/blog-taxonomy";

interface StatGridData {
  type: "stat-grid";
  title?: string;
  items: Array<{ label: string; value: string; caption?: string }>;
}

interface ProcessStepsData {
  type: "process-steps";
  title?: string;
  steps: Array<{ label: string; detail?: string }>;
}

interface ComparisonData {
  type: "comparison";
  title?: string;
  leftTitle: string;
  leftItems: string[];
  rightTitle: string;
  rightItems: string[];
}

interface BarChartData {
  type: "bar-chart";
  title?: string;
  items: Array<{ label: string; value: number; display?: string }>;
}

type InfographicData = StatGridData | ProcessStepsData | ComparisonData | BarChartData;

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
        if (/^#[0-9a-fA-F]{6}$/.test(color)) {
          classNames.push(`color-${color.slice(1)}`);
        }
        if (/^#[0-9a-fA-F]{6}$/.test(background)) {
          classNames.push(`background-${background.slice(1)}`);
        }
        if (["rounded", "square", "pill"].includes(shape)) {
          classNames.push(`shape-${shape}`);
        }

        directive.data = {
          ...directive.data,
          hName: "span",
          hProperties: { className: classNames },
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
  let data: InfographicData | null = null;
  try {
    data = JSON.parse(raw) as InfographicData;
  } catch {
    return (
      <div className="info-card info-error">
        <strong>Infographic syntax note:</strong> Check JSON formatting inside the{" "}
        <code>```infographic</code> block.
      </div>
    );
  }

  if (!data || !("type" in data)) return null;

  if (data.type === "stat-grid" && Array.isArray(data.items)) {
    return (
      <figure className="info-card" aria-label={data.title ?? "Statistics infographic"}>
        {data.title && <figcaption className="info-title">{data.title}</figcaption>}
        <div className="info-stat-grid">
          {data.items.map((item, idx) => (
            <div key={idx} className="info-stat-item">
              <span className="info-stat-value">{item.value}</span>
              <span className="info-stat-label">{item.label}</span>
              {item.caption && <span className="info-stat-caption">{item.caption}</span>}
            </div>
          ))}
        </div>
      </figure>
    );
  }

  if (data.type === "process-steps" && Array.isArray(data.steps)) {
    return (
      <figure className="info-card" aria-label={data.title ?? "Process infographic"}>
        {data.title && <figcaption className="info-title">{data.title}</figcaption>}
        <div className="info-steps">
          {data.steps.map((step, idx) => (
            <div key={idx} className="info-step">
              <span className="info-step-num">{idx + 1}</span>
              <div className="info-step-body">
                <strong>{step.label}</strong>
                {step.detail && <p>{step.detail}</p>}
              </div>
            </div>
          ))}
        </div>
      </figure>
    );
  }

  if (data.type === "comparison") {
    return (
      <figure className="info-card" aria-label={data.title ?? "Comparison infographic"}>
        {data.title && <figcaption className="info-title">{data.title}</figcaption>}
        <div className="info-compare-grid">
          <div className="info-compare-col is-left">
            <h4>{data.leftTitle || "Before"}</h4>
            <ul>
              {(data.leftItems ?? []).map((item, idx) => (
                <li key={idx}>✕ {item}</li>
              ))}
            </ul>
          </div>
          <div className="info-compare-col is-right">
            <h4>{data.rightTitle || "After"}</h4>
            <ul>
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
      <figure className="info-card" aria-label={data.title ?? "Bar chart infographic"}>
        {data.title && <figcaption className="info-title">{data.title}</figcaption>}
        <div className="info-bars">
          {data.items.map((item, idx) => {
            const pct = Math.max(0, Math.min(100, Math.round(((Number(item.value) || 0) / max) * 100)));
            return (
              <div key={idx} className="info-bar-row">
                <div className="info-bar-head">
                  <span>{item.label}</span>
                  <strong>{item.display ?? item.value}</strong>
                </div>
                <div className="info-bar-track">
                  <div className="info-bar-fill" style={{ width: `${pct}%` }} />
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
            const weightClass = classes.find((name) => /^weight-[1-9]\d{2}$/.test(name));
            const style: React.CSSProperties = { fontSynthesis: "weight style" };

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
            if (classes.includes("italic")) style.fontStyle = "italic";
            if (backgroundClass) {
              style.backgroundColor = `#${backgroundClass.slice(11)}`;
              style.padding = "0.12em 0.38em";
            }
            if (backgroundClass && shapeClass) {
              const shape = shapeClass.slice(6);
              style.borderRadius =
                shape === "pill" ? "999px" : shape === "rounded" ? "0.55rem" : "0";
            }

            return <span style={style}>{children}</span>;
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
          img({ src, alt, title }) {
            return (
              <figure className="post-image">
                <img src={src} alt={alt ?? ""} loading="lazy" decoding="async" />
                {title && <figcaption>{title}</figcaption>}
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
