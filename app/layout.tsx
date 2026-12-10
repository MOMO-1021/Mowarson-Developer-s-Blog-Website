import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "../style.css";
import "./app.css";
import { createWebsiteSchema, getSiteUrl, siteDescription, siteName } from "@/lib/seo";

// next/font automatically self-hosts Inter — no external network request at runtime.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "The Mowarson Developer Journal — Web Design & SEO for North-East India",
    template: "%s — Mowarson Developer",
  },
  description: siteDescription,
  keywords: [
    "North-East India Web Design",
    "North-East India SEO",
    "SEO-Optimized Website",
    "Monthly SEO Packages",
    "Local Business SEO",
    "Technical SEO",
    "Ambitious Business Founders",
    "Mowarson Developer",
  ],
  authors: [
    {
      name: "Mowarson Developer",
      url: "https://mowarsondeveloper.netlify.app/about.html",
    },
  ],
  creator: "Mowarson Developer",
  publisher: "Mowarson Developer",
  icons: {
    icon: "/assets/favicon.png",
    apple: "/assets/apple-touch-icon.png",
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName,
    title: "The Mowarson Developer Journal — Web Design & SEO for North-East India",
    description: siteDescription,
    url: "/",
    images: [
      {
        url: "/assets/mowarson.jpg",
        alt: "Mowarson Developer — SEO Web Developer for North-East India",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@MowarsonDev",
    creator: "@MowarsonDev",
    title: "The Mowarson Developer Journal — Web Design & SEO for North-East India",
    description: siteDescription,
    images: ["/assets/mowarson.jpg"],
  },
  other: {
    "geo.region": "IN",
    "geo.placename": "North-East India",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-5N6TFGZT"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(createWebsiteSchema()),
          }}
        />
        {children}
        <Script
          id="gtm-script"
          strategy="lazyOnload"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
                new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
                j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
                'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
                })(window,document,'script','dataLayer','GTM-5N6TFGZT');`,
          }}
        />
      </body>
    </html>
  );
}
