---
name: html-to-editable-pptx
description: Create standalone HTML/CSS slide decks and export them to PDF and PPTX. Use when Codex needs to generate CSS-designed slides, convert HTML slides to PDF, convert HTML slides to PowerPoint, preserve CSS visual design as slide backgrounds, or create hybrid editable PPTX objects for text, shapes, images, charts, and tables without depending on the Visualize skill.
---

# HTML to Editable PPTX

Build a self-contained HTML/CSS slide deck, then export it with the bundled Chromium/PptxGenJS exporter.

This skill is standalone. Do not require, load, install, or patch the Visualize skill. You may borrow the broad authoring style of polished single-file HTML visualizations, but the deck and exporter must work from this package alone.

## Core Model

Use CSS as the source of visual design and Chromium as the layout engine.

1. Author fixed-size HTML slides with inline CSS.
2. Render the HTML in Chromium.
3. Export PDF from Chromium print rendering.
4. Export PPTX in one of these modes:
   - `image`: each slide is a full-slide screenshot.
   - `hybrid`: each slide has a CSS-rendered raster background plus editable native overlays. Use by default.
   - `native`: only native PPTX objects. Use only when editability matters more than visual fidelity.

Use `--fallback=balanced|strict|editable` to control how aggressively the exporter keeps objects native when PowerPoint cannot match the CSS exactly:

- `balanced`: default policy; rasterize CSS effects PowerPoint commonly mismatches.
- `strict`: maximize visual fidelity; more objects remain in the raster background.
- `editable`: keep more native shapes and accept approximate PPTX rendering.

Use `--bg-native=keep` when a PPTX viewer does not show native overlays reliably. This keeps the original HTML content in the raster background as a visibility safety net, while still adding editable native overlays. The default `--bg-native=hide` avoids duplicated text in PowerPoint.

Use `--preview-safe=true` for previewers that fail on native PowerPoint charts or tables. It skips native chart/table overlay objects but keeps those HTML elements in the raster background, even with `--bg-native=hide`. Try it with the default `--bg-native=hide` first to avoid duplicated text; switch to `--bg-native=keep` only if the previewer still fails to show native text.

Use `--table-mode=auto|native|boxy|raster` to control editable table output:

- `auto`: default; simple tables become native PowerPoint tables, while risky CSS/table layout can become editable cell-by-cell boxes or raster fallback.
- `native`: force a real PowerPoint table object. Best when users need to edit rows, columns, and cell data.
- `boxy`: draw each rendered HTML cell as editable shapes/text boxes using DOMRect positions. Best when cell position and visual alignment matter more than PowerPoint table operations.
- `raster`: keep the table only in the CSS background.

Never manually compute CSS layout from `left`, `top`, `grid`, `flex`, `padding`, or `clamp()`. The exporter reads `getBoundingClientRect()`, subtracts the current slide rect, and normalizes to the PPTX slide size.

## Files

The exporter is bundled at:

```text
skills/html-to-editable-pptx/scripts/export-html-editable-deck.mjs
```

From this standalone package root, use the wrapper:

```bash
node scripts/export-html-editable-deck.mjs examples/korean-hybrid-demo.html dist --mode=hybrid --theme=light
```

From the skill folder itself, use:

```bash
node scripts/export-html-editable-deck.mjs ../../examples/korean-hybrid-demo.html ../../dist --mode=hybrid --theme=light
```

## Authoring Pattern

Every slide must be an explicit fixed-size slide container:

```html
<section class="slide" data-pptx-slide aria-label="Executive Summary">
  <!-- slide content -->
</section>
```

Use this 16:9 default unless the user requests another size:

```css
.slide {
  width: 1280px;
  height: 720px;
  position: relative;
  overflow: hidden;
}

@page {
  size: 13.333333in 7.5in;
  margin: 0;
}
```

Design in CSS first. Gradients, layout, typography, shadows, masks, and decorative layers belong in the HTML/CSS and are preserved in PPTX through the raster background in `hybrid` mode.

## Style Profile Router

When the user asks for a deck style, choose one profile before authoring HTML. Read only the matching reference file, then adapt the pattern to PPTX-safe `hybrid` output.

| User intent | Profile reference |
|---|---|
| earnings, IR, financial results, board metric review | `references/style-earnings-release.md` |
| executive summary, leadership briefing, one-slide decision summary | `references/style-executive-summary.md` |
| KPI dashboard, operating metrics, product or business health | `references/style-dashboard.md` |
| report summary, research digest, article or document summary | `references/style-report-summary.md` |
| timeline, roadmap, milestones, release plan | `references/style-timeline-roadmap.md` |
| process, workflow, system flow, operating model | `references/style-process-flow.md` |
| comparison, matrix, pricing/options, before-after table | `references/style-comparison-table.md` |
| infographic, one-pager, concept explainer | `references/style-infographic-onepager.md` |

Profile rules are constraints, not templates. Keep the user's brand, content density, and audience first. If no profile fits, use the closest profile for structure and keep decorative CSS rasterized.

PPTX adaptation baseline for every profile:

- Use fixed 1280x720 slides and avoid responsive/mobile-only layout assumptions.
- Use CSS grid/flex only as a fixed 1280x720 authoring layout; do not depend on breakpoints, viewport units, or dynamic reflow.
- Keep complex charts, dense tables, decorative panels, SVG diagrams, masks, filters, and multi-layer visual effects in the raster background.
- Make titles, section labels, short metric values, callouts, and simple editable shapes native.
- Prefer `--mode=hybrid --fallback=balanced --preview-safe=true` for deliverables that must preview inside Codex.
- Use `--mode=image` for visual QA and `--table-mode=boxy` when rendered table geometry matters more than table editing.

## Native Overlay Hints

Add `data-pptx-native` only to elements that should become editable PowerPoint objects:

```html
<h1 data-pptx-native="text">Quarterly Growth Strategy</h1>

<div class="metric-card" data-pptx-native="shape">
  <strong data-pptx-native="text">+42%</strong>
  <span data-pptx-native="text">Conversion lift</span>
</div>

<img src="./assets/product-ui.png" alt="Product dashboard" data-pptx-native="image">
```

Supported values:

| Value | PPTX result | Use for |
|---|---|---|
| `text` | editable text box | titles, labels, bullets, metrics |
| `shape` | editable shape | cards, panels, badges, simple dividers |
| `image` | editable image object | local, file URL, or data URI images |
| `chart` | editable chart | canvas or div with explicit chart JSON |
| `table` | editable table or editable cell boxes | actual HTML tables |
| `shape text` | shape plus text from one element | small badges and chips |
| `ignore` or `raster` | no native object | keep as raster background only |

Use `data-pptx-editability="native|background-only|raster-fallback"` when an element needs an explicit editability decision:

| Value | Meaning |
|---|---|
| `native` | prefer an editable native entry when the element's `data-pptx-native` type is supported |
| `background-only` | leave the element in the CSS raster background and create no native entry |
| `raster-fallback` | try native under the active fallback policy, but allow raster-only when CSS fidelity is risky |

`data-pptx-native="raster"` is always background-only: it remains in the raster background and does not create a native manifest entry.

Keep complex visual effects rasterized: gradients, glows, blur, masks, blend modes, decorative SVGs, complex illustrations, and exact image crops. For complex CSS panels and cards, default the panel/container to `data-pptx-editability="background-only"` and make only the important text children native.

## Chart Contract

Do not reverse-engineer canvas pixels. Add chart data explicitly:

```html
<div
  class="chart-panel"
  data-pptx-native="chart"
  data-pptx-chart='{
    "type": "bar",
    "labels": ["Q1", "Q2", "Q3", "Q4"],
    "series": [
      { "name": "Revenue", "values": [12, 18, 24, 31] }
    ],
    "title": "Quarterly Revenue",
    "showLegend": false,
    "showValue": true
  }'>
</div>
```

Use the HTML chart for PDF/visual fidelity and the JSON spec for editable PPTX charts.

## Table Fidelity

For tables where position matters, make the browser layout deterministic:

```css
table.report-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}
```

Use `<colgroup>` or explicit first-row widths when column proportions matter. The exporter reads final cell DOMRects, builds `colW`/`rowH` arrays whose sums match the table box, and passes `colspan`/`rowspan`, padding, borders, fills, alignment, and font styling into PPTX.

Choose table mode per table when needed:

```html
<table data-pptx-native="table" data-pptx-table-mode="native">...</table>
<table data-pptx-native="table" data-pptx-table-mode="boxy">...</table>
<table data-pptx-native="table" data-pptx-table-mode="raster">...</table>
```

Use `native` for data tables users will edit as tables. Use `boxy` for dense dashboards, merged-cell layouts, border-spacing, or cases where PowerPoint row-height/wrapping changes the table position. Use `raster` for nested tables, complex cell visuals, or table cells containing positioned elements, images, SVGs, or decorative mini-layouts.

## Text Fidelity

For critical headings and long text, use explicit line wrappers so PowerPoint does not rewrap differently:

```html
<h1 data-pptx-native="text" data-pptx-text-mode="lines">
  <span data-pptx-line>CSS design stays intact</span>
  <span data-pptx-line>PowerPoint text stays editable</span>
</h1>
```

```css
[data-pptx-line] {
  display: block;
}
```

Use fine-tuning attributes only for local PowerPoint corrections:

```html
<h2 data-pptx-native="text" data-pptx-dy-px="-2" data-pptx-font-scale="0.98" data-pptx-margin-pt="0">
  Quarterly Review
</h2>
```

Useful attributes:

| Attribute | Meaning |
|---|---|
| `data-pptx-dx-px` | add/subtract CSS px from x before conversion |
| `data-pptx-dy-px` | add/subtract CSS px from y before conversion |
| `data-pptx-dw-px` | add/subtract CSS px from width before conversion |
| `data-pptx-dh-px` | add/subtract CSS px from height before conversion |
| `data-pptx-font-scale` | multiply CSS font size before converting px to pt |
| `data-pptx-margin-pt` | PowerPoint text box internal margin; default is `0` |
| `data-pptx-z` | additional z-index for native layering |
| `data-pptx-bg-keep="true"` | do not hide this native element in the raster background |

## Export Workflow

Install dependencies from the standalone package root:

```bash
npm install
npx playwright install chromium
```

Export:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --theme=light
node scripts/export-html-editable-deck.mjs path/to/deck.html dist-visible --mode=hybrid --fallback=balanced --bg-native=keep --theme=light
node scripts/export-html-editable-deck.mjs path/to/deck.html dist-preview --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
node scripts/export-html-editable-deck.mjs path/to/deck.html dist-tables --mode=hybrid --table-mode=boxy --theme=light
```

Outputs:

```text
dist/deck.pdf
dist/deck.hybrid.pptx
dist/deck.hybrid.manifest.json
dist/deck-hybrid-slides-png/
```

Inspect the manifest when native overlays drift or an element is unexpectedly rasterized. It records slide size, DOMRect positions, converted PPTX coordinates, font size, color, decision/reasons metadata, and warnings.

## Decision Rules

- Use `hybrid` mode by default.
- Use `--fallback=balanced` by default. Switch to `strict` for fidelity-sensitive decks and `editable` only when the user accepts approximation for more editable shapes.
- Make titles, labels, metric values, short bullets, simple cards, tables, and chart data native.
- Keep simple data tables as `native`; use `boxy` when rendered cell geometry is more important than PowerPoint table editing.
- Keep decorative backgrounds and complex CSS effects rasterized. Mark complex panels `data-pptx-editability="background-only"` and make text children native.
- Use `data-pptx-native="raster"` for elements that should stay in the background and must not produce a native entry.
- Use `data-pptx-text-mode="lines"` for long or business-critical text where PowerPoint wrapping would be risky.
- Use `image` mode when exact visual fidelity matters more than editability.
- Use `native` mode only when the user explicitly prioritizes full editability.
- For Korean content, use local or bundled Korean fonts when possible. Remote Google Fonts may fail in restricted environments.
- Do not claim a hybrid deck is fully editable. In hybrid mode, the CSS background is rasterized and annotated business-critical elements are editable.
- Check manifest warnings and each entry's decision/reasons before changing HTML hints; the exporter should explain why it chose native, background-only, or raster fallback.

## Validation

After changing the exporter or authoring pattern, run:

```bash
node --check skills/html-to-editable-pptx/scripts/export-html-editable-deck.mjs
npm run export:hybrid
npm run export:image
npm run export:native
```
