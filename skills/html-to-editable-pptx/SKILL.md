---
name: html-to-editable-pptx
description: Create source-grounded, PPTX-ready slide decks from documents, URLs, notes, data, transcripts, reports, or ideas. Analyze source material, design a storyline, generate fixed 16:9 HTML/CSS slides with editable PPTX annotations, run QA gates, then export PDF and hybrid editable PowerPoint. Also use when converting an existing HTML slide deck to PDF/PPTX without depending on the Visualize skill.
---

# HTML to Editable PPTX

Create an end-to-end source-to-editable-deck deliverable: analyze the source, design the storyline, author fixed-size HTML slides, run QA, then export PDF and hybrid editable PPTX with the bundled Chromium/PptxGenJS exporter.

This skill is standalone. Do not require, load, install, or patch the Visualize skill. Borrow only the broad front-door idea of turning content into a polished visual artifact; keep every deck PPTX-safe with fixed `1280x720` slides.

## Core Model

Use CSS as the source of visual design and Chromium as the layout engine.

1. Analyze source material before writing HTML.
2. Design a slide-by-slide storyline.
3. Author one self-contained fixed-size HTML deck.
4. Mark business-critical editable objects with `data-pptx-native`.
5. Run content, visual, editability, and export QA gates.
6. Export PDF and PPTX.

PPTX export modes:

- `image`: each slide is a full-slide screenshot.
- `hybrid`: each slide has a CSS-rendered raster background plus editable native overlays. Use by default.
- `native`: only native PPTX objects. Use only when editability matters more than visual fidelity.

Never claim a hybrid deck is fully editable. In hybrid mode, CSS visuals are rasterized and selected objects are editable.

## Mandatory Workflow

### 0. Intake

- Determine audience, purpose, output type, language, slide count, and editability needs.
- If details are missing, infer practical defaults and keep moving.
- Use source material already present in the conversation. Do not invent placeholder data when real content exists.
- Existing HTML decks are valid input; skip upstream analysis only when the user explicitly asks for conversion only.

### 1. Source Analysis

Read all provided source material: URLs, PDFs, documents, reports, articles, pasted notes, meeting transcripts, CSV/JSON/table data, screenshots with text, or vague deck requests.

Extract an internal evidence map before authoring slides:

- core thesis
- key facts
- numbers and metrics
- named entities
- chronology
- stakeholders
- tensions and risks
- recommended actions
- source-backed claims
- missing or uncertain data

Load `references/source-analysis.md` for source-specific extraction rules.

### 2. Storyline Design

Choose a narrative arc before writing HTML:

- executive briefing
- board update
- investor pitch
- research summary
- strategy recommendation
- dashboard review
- comparison/options analysis
- roadmap/timeline
- process/system explanation

Create a slide plan with:

- slide title
- single takeaway
- supporting evidence
- visual pattern
- editable elements
- speaker/source notes when useful

Load `references/storyline-design.md` for narrative arcs and the slide planning contract.

### 3. HTML Deck Authoring

Create one self-contained HTML file. Every slide must be a fixed slide container:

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

Authoring rules:

- Use fixed `1280x720` layout; do not depend on responsive viewport behavior.
- Use CSS for visual fidelity.
- Use native PPTX annotations only for objects users are likely to edit: titles, short bullets, metric values, labels, callouts, simple tables, simple shapes, and chart JSON.
- Keep decorative CSS, dense visuals, masks, filters, complex SVGs, and exact crops in the raster background.
- Use Korean-safe typography when Korean content is present: `Pretendard`, `"Noto Sans KR"`, `"Malgun Gothic"`, Arial, sans-serif.
- Preserve citations and source notes in a consistent footer or source slide.

Load `references/deck-skeleton.md` when starting a new HTML deck. Load `references/slide-patterns.md` when choosing slide layouts.

### 4. Pre-export QA

The HTML deck must pass these gates before export:

Content QA:

- every slide has one clear takeaway
- no placeholder text, lorem ipsum, or fake numbers
- important claims are source-backed or marked as assumptions
- storyline order is coherent
- uncertainty and missing data are visible where material

Slide QA:

- no text overflow or clipped content
- no visible text escaping outside chips, cards, buttons, badges, or other bounded boxes
- no visible text collisions between titles, takeaways, cards, footers, or labels
- repeated card or row groups have comfortable parent-panel edge insets
- chart marks, labels, and callouts stay inside the visible chart panel; do not mix SVG/viewBox coordinates with slide-level coordinates
- nested KPI cards or repeated components have dimensions tuned for their parent panel, not inherited from a larger hero/card pattern
- readable font sizes
- consistent footer/source-note system
- each slide fits `1280x720`
- deck-wide typography, palette, and spacing are consistent

PPTX editability QA:

- titles and key business text use `data-pptx-native="text"`
- metric values and labels are editable
- simple tables use `data-pptx-native="table"`
- chart elements include valid `data-pptx-chart` JSON when native chart editing is needed
- complex visuals are intentionally rasterized

Export QA:

- PDF exists
- hybrid PPTX exists
- manifest exists
- manifest warnings are inspected
- repair and re-export if warnings indicate drift, missing native objects, unsafe tables, unsafe charts, or unexpected raster fallback

Run the bundled HTML QA script before export when available:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html
```

For real deliverables, generate and inspect full-render screenshots:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
```

Do not use `*-hybrid-slides-png/` as the only visual QA surface. Those PNGs are background debug layers with native overlays hidden, so they can miss text collisions and final composition problems.

The QA script also warns on repeated card groups that sit too close to a parent panel edge (`layout.group-spacing`). Fix by reducing row height/gap, moving the group, enlarging the parent panel, or marking intentional exceptions with `data-qa-spacing-ok="true"`.

It also warns when text extends outside a visible bounded box even if CSS `overflow` is still `visible` (`layout.visible-overflow`). Fix by shortening copy, widening the box, increasing height, reducing font size, or marking intentional exceptions with `data-qa-visible-overflow-ok="true"`.

It also warns when a `data-pptx-native="text"` element has visible box styling such as background, border, or radius (`pptx.native-visual-loss`). Fix chips, badges, heatmap cells, and number pills with `data-pptx-native="shape text"` plus explicit `data-pptx-margin-pt`/`data-pptx-valign` when needed, or split the visual box and native text into separate elements.

It also warns when native table headers and body cells are likely to drift in PPTX (`table.header-alignment`, `pptx.table-text-margin`). For `boxy` tables, keep `th`/`td` padding and alignment consistent or set `data-pptx-cell-margin-pt` on the table.

It also warns when an actual HTML `<table>` is raster/background-only (`pptx.table-rasterized`). Use `data-pptx-native="table"` for tables the user must edit, or mark intentional image-only tables with `data-qa-table-raster-ok="true"`.

Load `references/qa-gates.md` for the full checklist and repair loop.

### 5. Export

Use the existing exporter from the standalone package root:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

From the skill folder itself:

```bash
node scripts/export-html-editable-deck.mjs ../../path/to/deck.html ../../dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

Outputs:

```text
dist/deck.pdf
dist/deck.hybrid.pptx
dist/deck.hybrid.manifest.json
dist/deck-hybrid-slides-png/
```

### 6. Final Response

Return paths for:

- generated HTML
- PDF
- PPTX
- manifest

State that hybrid PPTX preserves visual fidelity with raster backgrounds while selected objects are editable. Do not say the entire deck is fully editable unless `--mode=native` was explicitly used.

## Reference Router

Read only the references needed for the current task:

| Need | Reference |
|---|---|
| Extract claims, evidence, metrics, risks, chronology, stakeholders | `references/source-analysis.md` |
| Choose narrative arc and create slide plan | `references/storyline-design.md` |
| Start a PPTX-safe single-file HTML deck | `references/deck-skeleton.md` |
| Choose slide layout patterns | `references/slide-patterns.md` |
| Run content, visual, editability, and export checks | `references/qa-gates.md` |
| Compare high/low models, subagents, or model-output variants | `references/model-benchmark-decks.md` |
| Preserve citations, assumptions, and source notes | `references/source-notes.md` |
| Understand native overlay attributes | `references/native-contract.md` |
| Add export-safe CSS | `references/export-css.md` |
| Debug exporter issues | `references/troubleshooting.md` |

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

## Native Overlay Hints

Add `data-pptx-native` only to elements that should become editable PowerPoint objects:

```html
<h1 data-pptx-native="text">Quarterly Growth Strategy</h1>

<div class="metric-card" data-pptx-native="shape">
  <strong data-pptx-native="text">+42%</strong>
  <span data-pptx-native="text">Conversion lift</span>
</div>

<table data-pptx-native="table" data-pptx-table-mode="native">...</table>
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

Use `data-pptx-editability="background-only"` for complex panels and decorative visuals, then make only the important text children native.

Do not mark a chip, badge, pill, heatmap cell, or numbered marker as `data-pptx-native="text"` when the same element carries the visible background/border/radius. The exporter hides text-native elements from the raster background, so the box can disappear in PPTX previews; use `shape text` or split box/text instead.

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

For tables where position matters, make browser layout deterministic:

```css
table.report-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}
```

Use `<colgroup>` or explicit first-row widths when column proportions matter. Choose table mode per table:

```html
<table data-pptx-native="table" data-pptx-table-mode="native">...</table>
<table data-pptx-native="table" data-pptx-table-mode="boxy">...</table>
<table data-pptx-native="table" data-pptx-table-mode="raster">...</table>
```

Use `native` for data tables users will edit as tables. Use `boxy` for dense dashboards or layouts where rendered geometry matters. Use `raster` for nested tables, complex cell visuals, images, SVGs, or decorative mini-layouts.

For `boxy` tables with styled headers, use consistent `th`/`td` padding and add `data-pptx-cell-margin-pt="6"` when PPTX text anchors must line up across header and body cells.

When exporting with `--preview-safe=true`, native tables are normally kept in the raster background unless they use `boxy`. For simple tables that must stay editable in Google Slides or PowerPoint preview, use:

```html
<table data-pptx-native="table" data-pptx-table-mode="native" data-pptx-preview-native="true">
  ...
</table>
```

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

Useful fine-tuning attributes:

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

## Export Options

Use this as the default deliverable export unless the user requests a different mode:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

Use `--fallback=balanced|strict|editable` to control how aggressively the exporter keeps objects native when PowerPoint cannot match the CSS exactly:

- `balanced`: default policy; rasterize CSS effects PowerPoint commonly mismatches.
- `strict`: maximize visual fidelity; more objects remain in the raster background.
- `editable`: keep more native shapes and accept approximate PPTX rendering.

Use `--bg-native=keep` only when a PPTX viewer does not show native overlays reliably. The default `--bg-native=hide` avoids duplicated text in PowerPoint.

Use `--preview-safe=true` by default for deliverables that must preview reliably in web viewers such as Google Slides import, browser previews, or Codex artifact previews. It skips native chart/table overlay objects but keeps those HTML elements in the raster background. Turn it off only when editable native chart/table objects are required and the target viewer supports them.

Use `--table-mode=auto|native|boxy|raster` to control editable table output:

- `auto`: default; simple tables become native PowerPoint tables, while risky CSS/table layout can become editable cell-by-cell boxes or raster fallback.
- `native`: force a real PowerPoint table object.
- `boxy`: draw each rendered HTML cell as editable shapes/text boxes using DOMRect positions.
- `raster`: keep the table only in the CSS background.

Never manually compute CSS layout from `left`, `top`, `grid`, `flex`, `padding`, or `clamp()`. The exporter reads `getBoundingClientRect()`, subtracts the current slide rect, and normalizes to the PPTX slide size.

## Validation

Match validation to the change:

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
