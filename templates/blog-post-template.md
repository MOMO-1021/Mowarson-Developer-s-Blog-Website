---
title: "Example: How Clear Positioning Doubles Landing Page Conversions"
excerpt: >-
  A practical framework for solo freelancers and founders to sharpen their
  headline, structure proof, and turn visitors into leads.
category: brand-positioning
format: guide
postCode: BP-01
series: Brand Positioning Basics
seriesOrder: 1
date: '2026-11-25'
readingTime: 5
draft: true
---

# Naming System & Organization

- **File / URL Slug:** `<topic-prefix>-<short-kebab-title>.md`
  - `wd-` → Web design (`WD-01`, `WD-02`, …)
  - `gr-` → Growth & marketing (`GR-01`, `GR-02`, …)
  - `st-` → Strategy (`ST-01`, `ST-02`, …)
  - `bp-` → Brand positioning & messaging (`BP-01`, `BP-02`, …)
- **Formats:** `guide`, `playbook`, `case-study`, `field-note`, `checklist`
- **Series:** Optional `series` + `seriesOrder` to link multi-part posts together automatically.

---

```callout
type: takeaway
title: Key Takeaway (TL;DR)
body: Visitors decide in seconds whether your offer is for them. Lead with who you help and the concrete outcome.
```

## Why it matters

Explain the problem your reader is trying to solve and why the usual approach falls short.

## The 3-Step Framework

Add photos directly in the dashboard with **Upload photo**. To add a video,
paste a YouTube or Vimeo link into the media controls and choose **Embed video**.
The infographic buttons add editable stat grids, process steps, comparisons,
and charts.

```infographic
{
  "type": "process-steps",
  "title": "Positioning Workflow",
  "steps": [
    { "label": "1. Define Audience", "detail": "Pick one specific customer type and pain point." },
    { "label": "2. Craft Promise", "detail": "State the measurable outcome in plain language." },
    { "label": "3. Show Proof", "detail": "Back it up with metrics, examples, or a mini case study." }
  ]
}
```

Videos can also be added by inserting this block into the article Markdown:

```video
{
  "url": "https://youtu.be/VIDEO_ID",
  "title": "Optional accessible video title"
}
```

To style selected text in the dashboard, use **Font face**, **Size**, **Weight**,
**Italic**, and **Text color**, then choose **Apply to selection**. Upload WOFF2,
WOFF, TTF, or OTF font files to use them across readers' devices. The equivalent
Markdown is:

```markdown
:text[styled words]{font="georgia" size="24" color="#1d4ed8" weight="700" italic="true"}
```

## Before vs. After

```infographic
{
  "type": "comparison",
  "title": "Messaging Comparison",
  "leftTitle": "Vague",
  "leftItems": ["We build modern digital solutions", "No clear audience", "Generic CTA"],
  "rightTitle": "Clear",
  "rightItems": ["SEO-ready websites for solo consultants", "Specific outcome", "Book a 15-min audit"]
}
```

## Impact Snapshot

```infographic
{
  "type": "stat-grid",
  "title": "Measured Results",
  "items": [
    { "label": "Clarity Score", "value": "5 sec", "caption": "Time to understand offer" },
    { "label": "Lead Lift", "value": "+42%", "caption": "After headline rewrite" },
    { "label": "Bounce Rate", "value": "-28%", "caption": "Higher visitor engagement" }
  ]
}
```

## Final thoughts

Summarize the takeaway and point the reader to one clear next step.
