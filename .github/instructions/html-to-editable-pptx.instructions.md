---
applyTo: "**/*.{html,css,js,mjs,md,json}"
---

# HTML to Editable PPTX Task Instructions

Use these instructions when editing this exporter, writing slide HTML, creating source-grounded decks, or creating benchmark decks.

## Source-to-deck workflow

- Analyze source material before authoring slides.
- Extract thesis, claims, evidence, metrics, chronology, stakeholders, risks, recommended actions, and gaps.
- Design a storyline and slide plan before writing HTML.
- Give each slide one clear takeaway.
- Keep important claims source-backed or labeled as assumptions.
- Preserve source notes in footers or appendix/source slides.

## Authoring

- Slides must be fixed `1280px x 720px`.
- Include `@page { size: 13.333333in 7.5in; margin: 0; }`.
- Use `box-sizing: border-box` when a fixed slide has padding.
- Avoid viewport units, responsive breakpoints, animation, scroll containers, negative margins, and transform-based slide scaling.
- Use local system fonts. For Korean decks prefer `Pretendard`, `"Noto Sans KR"`, `"Malgun Gothic"`, Arial, sans-serif.
- Use `data-pptx-text-mode="lines"` for critical headings and long Korean text.

## Native overlays

- Use `data-pptx-native="text"` for editable titles, labels, metric values, and short notes.
- Use `data-pptx-native="shape"` only for simple cards, dividers, badges, dots, and lines.
- Use `data-pptx-native="shape text"` only when the element has explicit width and height.
- Use `data-pptx-native="table"` with `data-pptx-table-mode="native|boxy|raster"` depending on the editability/fidelity tradeoff.
- Use `data-pptx-native="chart"` only with valid `data-pptx-chart` JSON.
- Keep decorative backgrounds and complex CSS effects rasterized with `data-pptx-editability="background-only"`.

## QA, export, and review

Run before export:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html
```

Generate full-render screenshots and inspect them for text overlap, title wrapping, and composition:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
```

Recommended deliverable command:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

Review `*.hybrid.manifest.json` before judging the PPTX. `*-hybrid-slides-png/01.png` is only the background layer with native overlays hidden, so it is not sufficient for final text/layout QA.
