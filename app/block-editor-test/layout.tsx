import type { Metadata } from "next";
import "../styles/article.css";
import "../styles/admin.css";

export const metadata: Metadata = {
  title: "Block Editor Test",
  robots: {
    index: false,
    follow: false,
  },
};

export default function BlockEditorTestLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
