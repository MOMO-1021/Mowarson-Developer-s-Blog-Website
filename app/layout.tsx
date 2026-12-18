import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./styles/base.css";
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
    "MowarsonDeveloper",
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
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName,
    title: "The Mowarson Developer Journal — Web Design & SEO for North-East India",
    description: siteDescription,
    url: "/",
    images: [
      {
        url: "/social-image.jpg",
        secureUrl: `${getSiteUrl()}/social-image.jpg`,
        width: 1200,
        height: 630,
        type: "image/jpeg",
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
    images: [
      {
        url: "/social-image.jpg",
        alt: "Mowarson Developer — SEO Web Developer for North-East India",
        width: 1200,
        height: 630,
        type: "image/jpeg",
      },
    ],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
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
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];var loaded=false;var events=['pointerdown','keydown','scroll','touchstart'];function loadGtm(){if(loaded)return;loaded=true;for(var k=0;k<events.length;k++){w.removeEventListener(events[k],loadGtm);}w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);}for(var k=0;k<events.length;k++){w.addEventListener(events[k],loadGtm,{once:true,passive:true});}if(d.readyState==='complete'){setTimeout(loadGtm,4500);}else{w.addEventListener('load',function(){setTimeout(loadGtm,4500);},{once:true});}})(window,document,'script','dataLayer','GTM-5N6TFGZT');`,
          }}
        />
      </body>
    </html>
  );
}
