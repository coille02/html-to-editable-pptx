# Agent Instructions

This repository contains a standalone source-to-editable-deck workflow and HTML/CSS to PDF/PPTX exporter. Use these instructions for Codex, GitHub Copilot, Claude Code, and other coding agents.

## Core workflow

1. Analyze source material before authoring slides.
2. Design a storyline and slide plan with one takeaway per slide.
3. Author one self-contained HTML deck with fixed `1280x720` slides:

   ```html
   <section class="slide" data-pptx-slide aria-label="Slide title">...</section>
   ```

4. Keep visual design in CSS and Chromium-rendered HTML.
5. Mark only business-critical editable objects with `data-pptx-native`.
6. Run HTML QA:

   ```bash
   node scripts/qa-html-deck.mjs path/to/deck.html
   ```

7. Generate and inspect full-render screenshots for real deliverables:

   ```bash
   node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
   ```

8. Export with the package-root wrapper:

   ```bash
   node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
   ```

## Front-end workflow references

Use these references as needed:

- `skills/html-to-editable-pptx/references/source-analysis.md`
- `skills/html-to-editable-pptx/references/storyline-design.md`
- `skills/html-to-editable-pptx/references/deck-skeleton.md`
- `skills/html-to-editable-pptx/references/slide-patterns.md`
- `skills/html-to-editable-pptx/references/qa-gates.md`
- `skills/html-to-editable-pptx/references/source-notes.md`

## Default PPTX policy

- Use `hybrid` mode by default.
- Use `--fallback=balanced` by default.
- Use `--preview-safe=true` by default for deliverables that must preview reliably in web viewers.
- Turn `--preview-safe=true` off only when editable native chart/table objects are required and the target viewer supports them.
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

Deck-only creation or edits:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

Skill, reference, README, or example changes:

```bash
node --check skills/html-to-editable-pptx/scripts/export-html-editable-deck.mjs
node --check skills/html-to-editable-pptx/scripts/qa-html-deck.mjs
npm run qa:demo
```

Exporter, QA script, table/chart conversion, or package script changes:

```bash
node --check skills/html-to-editable-pptx/scripts/export-html-editable-deck.mjs
node --check skills/html-to-editable-pptx/scripts/qa-html-deck.mjs
npm run qa:demo
node scripts/qa-html-deck.mjs examples/source-to-board-brief.html --screenshots=dist/full-render
npm run export:hybrid
npm run export:image
npm run export:native
```

Agent compatibility changes:

```bash
npm run check:agents
```

Inspect:

- `*.pdf`
- `*.hybrid.pptx`
- `*.hybrid.manifest.json`
- full-render HTML screenshots
- `*-hybrid-slides-png/`

The `*-hybrid-slides-png` files are background-only images with native elements hidden. They may look sparse by design; use the final PDF/PPTX or a browser screenshot of the HTML for complete visual review.
