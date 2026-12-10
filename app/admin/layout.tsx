import type { Metadata } from "next";
import "../styles/article.css";
import "../styles/glossary.css";
import "../styles/admin.css";
import { Providers } from "../providers";

export const metadata: Metadata = {
  title: "Admin Dashboard",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <Providers>{children}</Providers>;
}
