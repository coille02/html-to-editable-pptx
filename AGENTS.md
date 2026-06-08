# Agent Instructions

This repository contains a standalone HTML/CSS to PDF/PPTX slide exporter. Use these instructions for Codex, GitHub Copilot, Claude Code, and other coding agents.

## Core workflow

1. Author one self-contained HTML deck with fixed `1280x720` slides:

   ```html
   <section class="slide" data-pptx-slide aria-label="Slide title">...</section>
   ```

2. Keep visual design in CSS and Chromium-rendered HTML.
3. Mark only business-critical editable objects with `data-pptx-native`.
4. Export with the package-root wrapper:

   ```bash
   node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
   ```

## Default PPTX policy

- Use `hybrid` mode by default.
- Use `--fallback=balanced` by default.
- Use `--preview-safe=true` when the PPTX must preview reliably in web viewers.
- Keep `--bg-native=hide` unless the user explicitly accepts duplicated raster/native text.
- Use `--table-mode=boxy` when table geometry matters more than PowerPoint row/column editing.
- Use `--mode=image` for visual QA or exact preview fidelity.

## What to make native

- Native: titles, short labels, metric values, callouts, simple shapes, simple tables, and explicit chart JSON.
- Raster background: gradients, glows, blur, masks, complex SVG, precise image crops, dense charts, and decorative panels.
- For long headings or Korean text, use `data-pptx-text-mode="lines"` and explicit `data-pptx-line` wrappers.

## Style profiles

Before creating a deck, choose slide profiles from:

- `skills/html-to-editable-pptx/references/style-earnings-release.md`
- `skills/html-to-editable-pptx/references/style-executive-summary.md`
- `skills/html-to-editable-pptx/references/style-dashboard.md`
- `skills/html-to-editable-pptx/references/style-report-summary.md`
- `skills/html-to-editable-pptx/references/style-timeline-roadmap.md`
- `skills/html-to-editable-pptx/references/style-process-flow.md`
- `skills/html-to-editable-pptx/references/style-comparison-table.md`
- `skills/html-to-editable-pptx/references/style-infographic-onepager.md`

Use one HTML deck with multiple `<section data-pptx-slide>` slides for real deliverables. Each slide may use a different profile, but the deck must share one typography, palette, footer, and source-note system.

## Validation

After creating or changing a deck:

```bash
node --check skills/html-to-editable-pptx/scripts/export-html-editable-deck.mjs
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

Inspect:

- `*.pdf`
- `*.hybrid.pptx`
- `*.hybrid.manifest.json`
- `*-hybrid-slides-png/`

The `*-hybrid-slides-png` files are background-only images with native elements hidden. They may look sparse by design; use the final PDF/PPTX or a browser screenshot of the HTML for complete visual review.

