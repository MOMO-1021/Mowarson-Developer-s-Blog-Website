import type { PostFormat } from "./blog-taxonomy";

export const POST_FORMAT_TEMPLATES: Record<PostFormat, string> = {
  guide: `\`\`\`callout
type: takeaway
title: Key Takeaway (TL;DR)
body: State the central answer or recommendation clearly in 1-2 sentences. A reader who only sees this box should still get value.
\`\`\`

## Why this matters

Begin with a recognizable situation, tension, or misconception in the reader's own language. Explain why this topic matters, who it is for, and what the reader will be able to do after reading.

## The short version

Answer the reader's main question in 2-4 sentences. Lead with the outcome, keep it specific, and avoid a dictionary-style opening.

## In this article

- [Why this matters](#why-this-matters)
- [Key takeaways](#key-takeaways)
- [The core framework](#the-core-framework)
- [Step-by-step walkthrough](#step-by-step-walkthrough)
- [Worked example](#worked-example)
- [Common mistakes](#common-mistakes)
- [Checklist](#checklist)
- [Frequently asked questions](#frequently-asked-questions)
- [Final thoughts](#final-thoughts)

## Key takeaways

- **Be specific:** Define the audience, problem, and concrete outcome.
- **Prove it:** Support each important claim with evidence, experience, or an example.
- **Stay practical:** Give readers an action they can complete.
- **Keep it scannable:** Use short sections, clear headings, and useful visuals.

## The core framework

\`\`\`infographic
{
  "type": "process-steps",
  "title": "Blog Blueprint: 3-Step Framework",
  "steps": [
    { "label": "1. Clarify", "detail": "Name the audience, search intent, and one-sentence promise." },
    { "label": "2. Build", "detail": "Organize the argument with H2 sections and supporting proof." },
    { "label": "3. Verify", "detail": "Check accuracy, readability, SEO, links, media, and the next step." }
  ]
}
\`\`\`

## Step-by-step walkthrough

### 1. Start with the foundation

Define the audience and their prior knowledge. State the search intent, primary topic, and the outcome the article promises.

### 2. Build the argument

Use one idea per H2. Keep paragraphs to 2-4 sentences, add an H3 only when it improves an H2, and place evidence close to each claim.

### 3. Avoid common pitfalls

\`\`\`callout
type: warning
title: Watch out
body: Do not hide the topic behind hype, filler, vague claims, or a headline that makes the reader guess at the value.
\`\`\`

### 4. Verify the result

Check the title, slug, excerpt, headings, internal links, external sources, images, accessibility, and mobile readability.

## Worked example

Introduce a relevant, clearly labeled scenario. Explain what the reader sees, what decision they face, and what the evidence demonstrates.

## Before vs. after

\`\`\`infographic
{
  "type": "comparison",
  "title": "Editorial Quality Check",
  "leftTitle": "Before",
  "leftItems": [
    "Unclear audience",
    "Generic headline",
    "Claims without context",
    "No clear next step"
  ],
  "rightTitle": "After",
  "rightItems": [
    "Specific reader and outcome",
    "Search-aligned title",
    "Relevant evidence and examples",
    "One low-friction CTA"
  ]
}
\`\`\`

## Common mistakes

- Trying to appeal to every reader.
- Using an H2 before establishing context.
- Repeating generic claims instead of adding evidence.
- Adding visuals that do not explain or support the argument.
- Publishing without checking links, metadata, and mobile layout.

## Checklist

- [ ] The title names the topic and reader outcome.
- [ ] The slug is short, descriptive, and lowercase.
- [ ] The excerpt stands alone and describes the value.
- [ ] One idea is assigned to each H2.
- [ ] The article includes concrete proof or a worked example.
- [ ] Visuals appear at useful intervals and have accessible text.
- [ ] Internal and external links point to relevant, working pages.
- [ ] The conclusion introduces nothing new.
- [ ] One specific next step is clear.

## Frequently asked questions

### What should I decide before drafting?

Choose the format, search intent, audience, primary keyword, promise, and call-to-action. These choices prevent unrelated sections and repeated revisions.

### How long should a guide be?

Use enough depth to solve the reader's problem completely. Word count should follow the subject and intent, not a universal target.

### How do I keep the writing trustworthy?

Use direct evidence, name sources, distinguish observation from opinion, and admit limits honestly.

## Final thoughts

Restate the central lesson in fresh words. Summarize the transformation the reader can expect and finish with one clear, low-friction next action.
`,
  playbook: `\`\`\`callout
type: takeaway
title: Playbook Outcome
body: State the exact result this repeatable process produces and the time or resources required.
\`\`\`

## When to use this playbook

Describe the trigger, audience, stage, and constraints. Explain why this system is a better fit than improvising or using a less structured format.

## The short version

Summarize the process in 2-4 sentences. Include the starting condition, the core action, and the measure of success.

## In this playbook

- [Prerequisites](#prerequisites)
- [At-a-glance metrics](#at-a-glance-metrics)
- [The exact steps](#the-exact-steps)
- [Decision rules](#decision-rules)
- [Quality gate](#quality-gate)
- [Troubleshooting](#troubleshooting)
- [Final thoughts](#final-thoughts)

## Prerequisites

List the inputs, access, decisions, tools, time, or knowledge needed before the playbook begins.

## At-a-glance metrics

\`\`\`infographic
{
  "type": "stat-grid",
  "title": "Execution Snapshot",
  "items": [
    { "label": "Time to execute", "value": "Replace", "caption": "Per cycle" },
    { "label": "Primary input", "value": "Replace", "caption": "Needed before start" },
    { "label": "Success measure", "value": "Replace", "caption": "What to verify" }
  ]
}
\`\`\`

## The exact steps

### 1. Prepare

Gather the inputs, confirm the objective, and remove ambiguities.

### 2. Execute

Follow the repeatable sequence. Give one complete action per numbered step and identify the output of each step.

### 3. Verify

Check the result against the success measure before sharing or publishing.

## Decision rules

- When the input is missing, stop and collect it.
- When the result is uncertain, run the smallest useful test.
- When two actions compete, prioritize the step that reduces the biggest risk.
- When a constraint changes, document the exception and update the process.

## Quality gate

- [ ] The objective and outcome are measurable.
- [ ] Every step starts with a verb.
- [ ] Required inputs and outputs are explicit.
- [ ] Review points catch errors before they propagate.
- [ ] Owners and next actions are clear.
- [ ] The process has been tested in a real scenario.

## Troubleshooting

Document the symptom, likely cause, and fastest correction for each common failure.

## Final thoughts

Summarize the repeatable lesson and the next cycle you will track.
`,
  "case-study": `\`\`\`callout
type: takeaway
title: Result Snapshot
body: Summarize the verified before/after transformation in one clear sentence. Use a real number or evidence-based outcome.
\`\`\`

## Context

Describe the subject, audience, starting point, timeframe, constraints, and goal. Only claim results that can be supported.

## The problem

Explain the challenge in the subject's own words or in a clearly labeled observation. Describe why the existing approach failed.

## Before vs. After

\`\`\`infographic
{
  "type": "comparison",
  "title": "Case Study: What Changed",
  "leftTitle": "Before",
  "leftItems": [
    "Initial constraint",
    "Baseline result",
    "Observed failure"
  ],
  "rightTitle": "After",
  "rightItems": [
    "Action taken",
    "Measured outcome",
    "Improved result"
  ]
}
\`\`\`

## The approach

Explain what was done, why it was selected, who was responsible, and what trade-offs were accepted.

### Decisions made

- Decision:
- Evidence:
- Risk:
- Alternative considered:

## Results

Present the strongest outcome first with the relevant timeframe and baseline. Separate verified findings from interpretation.

\`\`\`infographic
{
  "type": "stat-grid",
  "title": "Impact Snapshot",
  "items": [
    { "label": "Baseline", "value": "Replace", "caption": "Starting value" },
    { "label": "Result", "value": "Replace", "caption": "Verified change" },
    { "label": "Timeframe", "value": "Replace", "caption": "Measurement period" }
  ]
}
\`\`\`

## What did not work

Describe an honest limitation or unsuccessful attempt. Explain what it teaches without weakening the overall evidence.

## Lessons you can apply

- Lesson one:
- Lesson two:
- Lesson three:

## Final thoughts

Summarize why the result happened and the next decision a similar reader should make.
`,
  "field-note": `## What I noticed

Share one timely, specific observation from experience or recent work. Add enough context for the reader to understand why it stood out.

## Context

Explain the situation, scope, and conditions. Distinguish direct observation from interpretation.

## Why it clicked

Describe the insight behind the observation and connect it to a broader principle or pattern.

\`\`\`callout
type: tip
title: Practical Takeaway
body: Turn the observation into one concrete habit or rule that a reader can test.
\`\`\`

## What changed in my thinking

Name the assumption you held before and the evidence that changed or challenged it.

## The broader implication

Explain who is affected and what this means for their decisions. Avoid turning one observation into a universal rule.

## What to test next

Define one small experiment, a success measure, and the timeframe for checking it.

## Key takeaway

End with a concise sentence the reader can remember and apply.

## Final thoughts

Finish with an open question or a specific next step. Keep the tone candid, useful, and honest about uncertainty.
`,
  checklist: `\`\`\`callout
type: takeaway
title: How to use this checklist
body: Complete every item that applies before publishing or shipping. Adapt requirements to the format and audience rather than checking boxes without review.
\`\`\`

## The short version

State the deliverable, the person responsible, and what a complete result should look like.

## Before writing

- [ ] Format chosen and research intent confirmed
- [ ] Primary audience and prior knowledge defined
- [ ] Primary topic and search intent documented
- [ ] One-sentence promise written
- [ ] Primary call-to-action decided
- [ ] Sources, examples, and evidence collected

## Structure and writing

- [ ] H1 states one clear promise
- [ ] Slug is lowercase, descriptive, and 3-6 words
- [ ] Excerpt is 25-35 words and stands alone
- [ ] Opening names the reader problem in their own language
- [ ] Every H2 covers one complete idea
- [ ] Paragraphs contain 2-4 sentences
- [ ] Jargon is defined on first use
- [ ] Claims include relevant evidence or examples
- [ ] Headings form a coherent outline

## Visual and media quality

- [ ] Featured image has a useful 1200x630 crop
- [ ] Content images have descriptive alt text
- [ ] Decorative media have empty alt text
- [ ] Visuals appear every 300-400 words or where they clarify the argument
- [ ] Infographics and tables add information rather than decoration
- [ ] Embedded media have accessible titles and fallbacks

## SEO and technical checks

- [ ] Meta title is no more than 60 characters
- [ ] Meta description is 140-155 characters and states a benefit
- [ ] Primary keyword appears naturally in title, H1, opening, and one H2
- [ ] One canonical H1 is present
- [ ] Heading levels are not skipped
- [ ] 3-5 relevant internal links are included
- [ ] External sources are authoritative and work
- [ ] Schema is appropriate for the format

## Editorial quality gate

- [ ] Sentence style is active and direct
- [ ] Average sentence length is about 15-20 words
- [ ] Reading level is accessible
- [ ] Hype terms and unsupported superlatives are removed
- [ ] The conclusion introduces no new argument
- [ ] One specific call-to-action appears at the end

## Pre-publish review

- [ ] Previewed on desktop
- [ ] Previewed on mobile
- [ ] Links checked
- [ ] Spelling and names reviewed
- [ ] Publish date and reading time checked
- [ ] Distribution plan prepared

## Quality breakdown

\`\`\`infographic
{
  "type": "bar-chart",
  "title": "Common Quality Risks",
  "items": [
    { "label": "Weak headline", "value": 85, "display": "Check" },
    { "label": "Wall of text", "value": 68, "display": "Check" },
    { "label": "No clear next step", "value": 52, "display": "Check" }
  ]
}
\`\`\`

## Final approval

- [ ] Editor approval complete
- [ ] Author attribution complete
- [ ] Publication status set correctly
- [ ] Post saved and previewed
`,
};

export const INFOGRAPHIC_SNIPPETS = {
  "stat-grid": `\`\`\`infographic
{
  "type": "stat-grid",
  "title": "Key Numbers",
  "items": [
    { "label": "Metric One", "value": "+42%", "caption": "Short context" },
    { "label": "Metric Two", "value": "3x", "caption": "Short context" },
    { "label": "Metric Three", "value": "15 min", "caption": "Short context" }
  ]
}
\`\`\``,
  "process-steps": `\`\`\`infographic
{
  "type": "process-steps",
  "title": "Step-by-Step Flow",
  "steps": [
    { "label": "1. Research", "detail": "Understand the audience problem." },
    { "label": "2. Draft", "detail": "Structure the core argument." },
    { "label": "3. Publish", "detail": "Ship, share, and measure." }
  ]
}
\`\`\``,
  comparison: `\`\`\`infographic
{
  "type": "comparison",
  "title": "Before vs. After",
  "leftTitle": "Without a System",
  "leftItems": ["Inconsistent posting", "Unclear positioning", "Ad-hoc formatting"],
  "rightTitle": "With a System",
  "rightItems": ["Clear topic pillars", "Sharp brand voice", "Reusable templates"]
}
\`\`\``,
  "bar-chart": `\`\`\`infographic
{
  "type": "bar-chart",
  "title": "Channel Breakdown",
  "items": [
    { "label": "Organic Search", "value": 78, "display": "78%" },
    { "label": "Direct / Brand", "value": 54, "display": "54%" },
    { "label": "Social", "value": 32, "display": "32%" }
  ]
}
\`\`\``,
  callout: `\`\`\`callout
type: takeaway
title: Key Takeaway
body: Highlight an important insight, tip, or warning here.
\`\`\``,
};
