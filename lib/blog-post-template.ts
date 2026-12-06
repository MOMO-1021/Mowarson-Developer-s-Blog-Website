export const BLOG_POST_TEMPLATE_ELEMENTS = [
  {
    number: "01",
    title: "H1 / Title",
    badge: "Essential · ≤ 65 characters",
    detail:
      "Make one clear promise, use the primary topic naturally, and tell readers what they will get.",
  },
  {
    number: "02",
    title: "Slug",
    badge: "Essential",
    detail:
      "Use 3–6 lowercase, hyphenated words. Keep it descriptive and leave out dates and filler.",
  },
  {
    number: "03",
    title: "Meta title and description",
    badge: "Essential",
    detail:
      "Keep the title at 60 characters or fewer. Write a benefit-led description of 140–155 characters.",
  },
  {
    number: "04",
    title: "Featured image and alt text",
    badge: "Essential",
    detail:
      "Choose a useful landscape image (1200 × 630 recommended). Describe its meaning in concise alt text.",
  },
  {
    number: "05",
    title: "Hook",
    badge: "Essential · first 50–75 words",
    detail:
      "Name the reader's problem in their own language. Skip generic scene-setting and dictionary openings.",
  },
  {
    number: "06",
    title: "Context paragraph",
    badge: "Essential",
    detail:
      "Explain who the article is for, what they will be able to do, and what knowledge you assume.",
  },
  {
    number: "07",
    title: "Key takeaways",
    badge: "Recommended · 3–5 bullets",
    detail:
      "Make each bullet a complete idea so readers can get value from the list on its own.",
  },
  {
    number: "08",
    title: "Table of contents",
    badge: "Automatic · longer articles",
    detail:
      "The article page builds navigation from H2 and H3 headings; write useful headings and it stays in sync.",
  },
  {
    number: "09",
    title: "Body / H2 sections",
    badge: "Essential",
    detail:
      "Give each H2 one main idea and make the heading read like a standalone outline of the argument.",
  },
  {
    number: "10",
    title: "H3 subsections",
    badge: "As needed",
    detail:
      "Use H3s to organize a long H2 section. Keep them under an H2 and do not skip heading levels.",
  },
  {
    number: "11",
    title: "Paragraphs",
    badge: "2–4 sentences",
    detail:
      "Keep each paragraph focused on one idea. Split it when it needs multiple turns in the argument.",
  },
  {
    number: "12",
    title: "Visuals",
    badge: "Essential · every 300–400 words",
    detail:
      "Add a relevant image, diagram, table, chart, code block, or quote with a useful caption or explanation.",
  },
  {
    number: "13",
    title: "Proof and examples",
    badge: "Essential",
    detail:
      "Support each major section with a concrete example, number, screenshot, quotation, or cited source.",
  },
  {
    number: "14",
    title: "Conclusion",
    badge: "Essential · 80–150 words",
    detail:
      "Restate the promise and summarize the outcome. Do not introduce a new argument at the end.",
  },
  {
    number: "15",
    title: "Related links",
    badge: "Essential · 2–3 links",
    detail:
      "Link to relevant articles or authoritative sources and use descriptive link text.",
  },
] as const;

export const BLOG_POST_BODY_TEMPLATE = `<!-- Draft scaffold: Replace the prompts below before publishing. -->
[Write: A 50–75 word opening that names the reader's problem and the specific outcome this article promises.]

[Write: In no more than three sentences, explain who this is for, what they will be able to do, and what prior knowledge you assume.]

## Key takeaways

- [Write: One complete, useful takeaway.]
- [Write: One complete, useful takeaway.]
- [Write: One complete, useful takeaway.]

## [Write: First standalone H2 section]

[Write: Explain one main idea in focused 2–4 sentence paragraphs. Add a concrete example, source, or evidence for important claims.]

### [Write: Optional H3 subsection]

[Write: Use this only if the H2 section needs a clear subtopic.]

[Add: A relevant visual, example, or source here when it helps explain the section. Include descriptive alt text or a caption.]

## [Write: Next H2 section]

[Write: Develop the next idea. Add a practical example, evidence, or steps the reader can apply.]

[Add: A relevant visual, example, or source here when it helps explain the section. Include descriptive alt text or a caption.]

## Conclusion

[Write: In 80–150 words, restate the promise, summarize the transformation, and give the reader one clear next step. Introduce nothing new.]

## Related links

- [Add: Descriptive link text](https://example.com)
- [Add: Descriptive link text](https://example.com)
- [Add: Descriptive link text](https://example.com)
`;

export function getUnfilledBlogPostPrompts(body: string): string[] {
  return Array.from(body.matchAll(/\[(?:Write|Add):[^\]]+\]/gi), ([prompt]) => prompt);
}
