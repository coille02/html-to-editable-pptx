---
applyTo: "**/*.{html,css,js,mjs,md,json}"
---

# HTML to Editable PPTX Task Instructions

Use these instructions when editing this exporter, writing slide HTML, or creating benchmark decks.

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
- Keep decorative backgrounds and complex CSS effects rasterized with `data-pptx-editability="background-only"`.

## Export and review

Recommended deliverable command:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

Review `*.hybrid.manifest.json` before judging the PPTX. `*-hybrid-slides-png/01.png` is only the background layer with native overlays hidden.

