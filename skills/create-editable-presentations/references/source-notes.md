# Source Notes

Use source notes to keep a deck grounded without turning every slide into a bibliography.

## Footer System

Use a short footer on content slides:

```html
<div class="footer">
  <span class="source-note" data-deck-id="s3-source" data-deck-native="text" data-deck-editability="required">Q4 operating review, p. 4 · CRM export, Jan–Mar 2026</span>
  <span class="page-num" data-deck-id="s3-page" data-deck-native="text" data-deck-editability="required">3</span>
</div>
```

Rules:

- Keep slide footers short enough to avoid overflow.
- Put long citations in a companion source note or an appendix within the requested slide count.
- Use section names, page numbers, table names, date ranges, or file names when available.
- Mark internal or user-provided sources plainly, for example `Source: user-provided notes`.

## Unsupported or Uncertain Claims

If a claim is useful but not fully supported:

- Label it as an assumption.
- Phrase it as a hypothesis.
- Move it to risks/open questions.
- Ask for the missing source only when the deck would be misleading without it.

Examples:

```text
Assumption: renewal mix remains similar to Q4.
Open question: final enterprise churn denominator not provided.
Hypothesis: onboarding friction is the main conversion drag.
```

## Avoiding Hallucinated Facts

- Do not create fake citations, customers, market sizes, dates, or benchmarks.
- Do not infer exact numbers from chart images unless the source provides values.
- Do not cite a URL that was not read.
- Do not use a polished source note to hide uncertainty.
- If the user asks for a placeholder example, label the source as fictional or sample data.

## Appendix Source Slide

Include an appendix/source slide when the deck has many claims:

- Source list
- Data definitions
- Method notes
- Assumptions
- Known limitations
- Open questions

Make headings, source labels, and dense citation blocks native text. If a citation block is too dense to fit as editable text, redesign or split the source slide instead of rasterizing the words.
