import "server-only";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { ImageResponse } from "next/og";
import React from "react";

export const SOCIAL_IMAGE_WIDTH = 1200;
export const SOCIAL_IMAGE_HEIGHT = 630;
export const SOCIAL_IMAGE_CONTENT_TYPE = "image/jpeg";

interface SocialCardOptions {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  localImagePath?: string;
}

type SharpFactory = (input: Buffer) => {
  resize: (
    width: number,
    height: number,
    options?: { fit?: "cover" | "contain"; position?: string },
  ) => {
    jpeg: (options?: {
      quality?: number;
      progressive?: boolean;
      mozjpeg?: boolean;
    }) => {
      toBuffer: () => Promise<Buffer>;
    };
  };
  jpeg: (options?: {
    quality?: number;
    progressive?: boolean;
    mozjpeg?: boolean;
  }) => {
    toBuffer: () => Promise<Buffer>;
  };
  png: () => {
    toBuffer: () => Promise<Buffer>;
  };
};

async function loadSharp(): Promise<SharpFactory | null> {
  try {
    const requireFromRoot = createRequire(path.join(process.cwd(), "package.json"));
    const moduleName = "sharp";
    const mod = requireFromRoot(moduleName) as SharpFactory & { default?: SharpFactory };
    return (mod.default ?? mod) as SharpFactory;
  } catch {
    return null;
  }
}

function resolvePublicFilePath(siteRelativePath: string): string | null {
  if (!siteRelativePath.startsWith("/") || siteRelativePath.startsWith("//")) {
    return null;
  }
  const publicDir = path.resolve(process.cwd(), "public");
  const candidate = path.resolve(publicDir, siteRelativePath.slice(1));
  if (!candidate.startsWith(`${publicDir}${path.sep}`)) {
    return null;
  }
  return candidate;
}

async function getAvatarDataUri(): Promise<string | null> {
  const avatarPath = resolvePublicFilePath("/assets/mowarson-avatar.webp");
  if (!avatarPath) return null;
  try {
    const rawBytes = await readFile(avatarPath);
    const sharp = await loadSharp();
    if (!sharp) return null;
    const pngBytes = await sharp(rawBytes).png().toBuffer();
    return `data:image/png;base64,${pngBytes.toString("base64")}`;
  } catch {
    return null;
  }
}

function buildFallbackCardElement({
  title,
  subtitle,
  eyebrow,
  avatarDataUri,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  avatarDataUri: string | null;
}) {
  const safeTitle = title.trim() || "The Mowarson Developer Journal";
  const safeSubtitle =
    subtitle?.trim() ||
    "Practical advice on web design and SEO for ambitious business founders in North-East India.";
  const safeEyebrow = eyebrow?.trim() || "The Mowarson Developer Journal";

  return React.createElement(
    "div",
    {
      style: {
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "56px 64px",
        background: "linear-gradient(135deg, #0f172a 0%, #172554 55%, #1d4ed8 100%)",
        color: "#ffffff",
        fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
      },
    },
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          gap: "12px",
        },
      },
      React.createElement("div", {
        style: {
          width: "12px",
          height: "12px",
          borderRadius: "999px",
          backgroundColor: "#60a5fa",
        },
      }),
      React.createElement(
        "span",
        {
          style: {
            fontSize: "24px",
            fontWeight: 700,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            color: "#bfdbfe",
          },
        },
        safeEyebrow,
      ),
    ),
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          gap: "20px",
        },
      },
      React.createElement(
        "div",
        {
          style: {
            fontSize: safeTitle.length > 52 ? "48px" : "58px",
            fontWeight: 800,
            lineHeight: 1.15,
            letterSpacing: "-0.02em",
            color: "#ffffff",
          },
        },
        safeTitle,
      ),
      React.createElement(
        "div",
        {
          style: {
            fontSize: "26px",
            lineHeight: 1.45,
            color: "#dbeafe",
            maxWidth: "980px",
          },
        },
        safeSubtitle.length > 150
          ? `${safeSubtitle.slice(0, 147).trimEnd()}...`
          : safeSubtitle,
      ),
    ),
    React.createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: "24px",
          borderTop: "1px solid rgba(191, 219, 254, 0.25)",
        },
      },
      React.createElement(
        "div",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: "16px",
          },
        },
        avatarDataUri
          ? React.createElement("img", {
              src: avatarDataUri,
              width: 52,
              height: 52,
              style: {
                borderRadius: "999px",
                border: "2px solid rgba(255, 255, 255, 0.5)",
                objectFit: "cover",
              },
            })
          : null,
        React.createElement(
          "div",
          {
            style: {
              display: "flex",
              flexDirection: "column",
            },
          },
          React.createElement(
            "span",
            { style: { fontSize: "22px", fontWeight: 700, color: "#ffffff" } },
            "Mowarson Developer",
          ),
          React.createElement(
            "span",
            { style: { fontSize: "18px", color: "#bfdbfe" } },
            "Web Design & SEO for North-East India",
          ),
        ),
      ),
      React.createElement(
        "span",
        { style: { fontSize: "20px", fontWeight: 600, color: "#93c5fd" } },
        "mowarsondeveloper-blog-website.netlify.app",
      ),
    ),
  );
}

/**
 * Generates a universal 1200x630 JPEG social preview image so X, Facebook, LinkedIn,
 * WhatsApp, Instagram, Discord, Slack, and iMessage render cards reliably.
 */
export async function createSocialImageResponse({
  title,
  subtitle,
  eyebrow,
  localImagePath,
}: SocialCardOptions): Promise<Response> {
  const headers = {
    "Content-Type": SOCIAL_IMAGE_CONTENT_TYPE,
    "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    "X-Content-Type-Options": "nosniff",
  };

  const sharp = await loadSharp();

  if (localImagePath) {
    const resolvedPath = resolvePublicFilePath(localImagePath);
    if (resolvedPath) {
      try {
        const sourceBytes = await readFile(resolvedPath);
        if (sharp) {
          const jpegBytes = await sharp(sourceBytes)
            .resize(SOCIAL_IMAGE_WIDTH, SOCIAL_IMAGE_HEIGHT, {
              fit: "cover",
              position: "centre",
            })
            .jpeg({ quality: 86, progressive: true, mozjpeg: true })
            .toBuffer();
          return new Response(new Uint8Array(jpegBytes), { status: 200, headers });
        }
        if (/\.jpe?g$/i.test(resolvedPath)) {
          return new Response(new Uint8Array(sourceBytes), { status: 200, headers });
        }
      } catch {
        // Fall through to generated card if local asset cannot be read or converted.
      }
    }
  }

  const avatarDataUri = await getAvatarDataUri();
  const cardResponse = new ImageResponse(
    buildFallbackCardElement({ title, subtitle, eyebrow, avatarDataUri }),
    {
      width: SOCIAL_IMAGE_WIDTH,
      height: SOCIAL_IMAGE_HEIGHT,
    },
  );
  const pngBuffer = Buffer.from(await cardResponse.arrayBuffer());

  if (sharp) {
    const jpegBytes = await sharp(pngBuffer)
      .jpeg({ quality: 86, progressive: true, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(jpegBytes), { status: 200, headers });
  }

  return new Response(new Uint8Array(pngBuffer), {
    status: 200,
    headers: {
      ...headers,
      "Content-Type": "image/png",
    },
  });
}
