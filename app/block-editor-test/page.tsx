"use client";

import { useState } from "react";
import { ArticleMarkdown } from "@/app/components/article-markdown-client";
import { StructuredArticleEditor } from "@/app/components/structured-article-editor";

export default function BlockEditorTestPage() {
  const [body, setBody] = useState("Technical SEO improves site health.");

  return (
    <main className="admin-page">
      <div className="admin-main">
        <StructuredArticleEditor
          body={body}
          onBodyChange={setBody}
          format="guide"
          uploadedFonts={[]}
          onUploadFont={async () => {
            throw new Error("Font upload is not available in this test page.");
          }}
          uploadingFont={false}
        />
        <section className="editor-preview post-content" aria-label="Live rendered preview">
          <ArticleMarkdown content={body} />
        </section>
      </div>
    </main>
  );
}
