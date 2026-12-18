import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,

  // Compress output to reduce JS/CSS payload size.
  compress: true,

  // Inline route CSS into <head> to eliminate render-blocking CSS round-trips on mobile.
  experimental: {
    inlineCss: true,
  },

  // Optimize images served through Next.js Image component.
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2592000,
  },

  // Add performance-oriented HTTP headers for all routes.
  async headers() {
    return [
      {
        // Cache public assets (favicon, images, etc.) for 30 days.
        source: "/assets/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=2592000, stale-while-revalidate=86400",
          },
        ],
      },
      {
        // Blog media uploads use immutable UUID filenames; cache for 1 year.
        source: "/blog-media/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        // Generated 1200x630 JPEG social preview images for crawlers.
        source: "/:path*/social-image.jpg",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/social-image.jpg",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        // Broad security + performance headers for all pages.
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
