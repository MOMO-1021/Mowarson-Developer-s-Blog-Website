import type { Metadata } from "next";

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
