# HTML to Editable PPTX

End-to-end source-to-editable-deck skill: analyze source material, design a storyline, author PPTX-ready HTML/CSS slides, QA them, then export PDF and hybrid editable PowerPoint.

`html-to-editable-pptx` can start from documents, URLs, reports, pasted notes, meeting transcripts, CSV/JSON/table data, vague deck requests, or an existing HTML deck.

Hybrid editable PPTX means CSS visuals are preserved as raster backgrounds, while selected text, shapes, tables, charts, and images are recreated as editable PowerPoint objects.

This package is standalone. It does not require the Visualize skill.

## How it works

1. Provide source material or a deck request.
2. The skill analyzes the source and extracts the message, claims, evidence, metrics, risks, and open questions.
3. The skill designs a storyline and slide plan.
4. The skill authors fixed `1280x720` HTML/CSS slides.
5. The skill runs content, visual, editability, and export QA gates.
6. The skill exports PDF and hybrid editable PPTX.

## Outputs

- Source-grounded single-file HTML deck
- PDF rendered by Chromium print mode
- Hybrid editable PPTX
- Image-only PPTX for visual QA
- Native-only PPTX for editability-first experiments
- Manifest JSON with Chromium DOMRect coordinates and export decisions

## Why hybrid

PowerPoint cannot reproduce every modern CSS effect exactly. Hybrid export keeps CSS design fidelity by rendering each slide in Chromium, then overlays business-critical editable objects in PPTX.

The exporter does not manually calculate CSS layout. It opens the HTML in Chromium, reads `getBoundingClientRect()` for each `[data-pptx-native]` element, subtracts the slide rect, and normalizes the result to the PPTX slide size.

## Install

```bash
npm install
npx playwright install chromium
```

## Source-first example

The example below starts from source material, not from an already-authored HTML deck:

```text
examples/source-to-board-brief.md
examples/source-to-board-brief.html
```

Run QA:

```bash
npm run qa:demo
```

Export:

```bash
node scripts/export-html-editable-deck.mjs examples/source-to-board-brief.html dist-source-board --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

## Existing HTML conversion

Existing HTML slide decks are still supported. Every slide should be a fixed `1280x720` section:

```html
<section class="slide" data-pptx-slide aria-label="Executive Summary">
  <h1 data-pptx-native="text" data-pptx-text-mode="lines">
    <span data-pptx-line>CSS design stays intact</span>
    <span data-pptx-line>PowerPoint text stays editable</span>
  </h1>

  <div class="metric-card" data-pptx-native="shape">
    <strong data-pptx-native="text">+42%</strong>
    <span data-pptx-native="text">Revenue growth</span>
  </div>
</section>
```

```css
@page {
  size: 13.333333in 7.5in;
  margin: 0;
}

.slide {
  width: 1280px;
  height: 720px;
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
}
```

## Export commands

Run the Korean demo:

```bash
npm run export:hybrid
```

`export:hybrid` uses the default deliverable policy: `--mode=hybrid --fallback=balanced --preview-safe=true --theme=light`.

Expected outputs:

```text
dist/korean-hybrid-demo.pdf
dist/korean-hybrid-demo.hybrid.pptx
dist/korean-hybrid-demo.hybrid.manifest.json
dist/korean-hybrid-demo-hybrid-slides-png/
```

Export your own deck:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

Useful variants:

```bash
# Static image-only PPTX, highest visual fidelity
node scripts/export-html-editable-deck.mjs deck.html dist --mode=image --theme=light

# Native-only PPTX, more editable but less visually faithful
node scripts/export-html-editable-deck.mjs deck.html dist --mode=native --theme=light

# Table geometry priority
node scripts/export-html-editable-deck.mjs deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --table-mode=boxy --theme=light

# Native chart/table editability priority in a compatible desktop viewer
node scripts/export-html-editable-deck.mjs deck.html dist --mode=hybrid --fallback=balanced --theme=light

# Keep native objects visible in the raster background, useful only for broken previewers
node scripts/export-html-editable-deck.mjs deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --bg-native=keep --theme=light
```

## QA before export

```bash
node scripts/qa-html-deck.mjs path/to/deck.html
```

The QA script checks fixed slide size, `@page`, placeholder text, native text coverage, possible text-box collisions, text escaping visible chips/cards/badges, child elements overflowing parent panels, repeated card groups too close to parent panel edges, SVG elements outside their viewBox, chart labels outside the chart area, text-only native objects that would lose visible box styling in PPTX, native table header/body alignment drift, rasterized tables that will not be editable, native table/chart contracts, empty slides, text density, and suspiciously low editability annotations.

Generate full-render screenshots for visual review:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
```

Tune repeated-card spacing sensitivity with `--min-container-inset=16`. Mark intentional dense layouts with `data-qa-spacing-ok="true"` and intentional visible text escape with `data-qa-visible-overflow-ok="true"`. Fix `pptx.native-visual-loss` by using `data-pptx-native="shape text"` for small chips, badges, number pills, and heatmap cells, or by splitting the box and native text into separate elements.

Fix `layout.child-overflow` by resizing the parent panel, reducing local card dimensions, or moving the child group back inside the panel. Fix `layout.svg-overflow` by keeping SVG coordinates inside the viewBox. Fix `layout.chart-label` by clamping labels and markers to the visible chart panel.

Fix `table.header-alignment` or `pptx.table-text-margin` by matching `th`/`td` alignment and padding, adding stable `<colgroup>` widths, or setting `data-pptx-cell-margin-pt` on `boxy` tables. Fix `pptx.table-rasterized` with `data-pptx-native="table"`; add `data-pptx-preview-native="true"` when a simple native table must stay editable under `--preview-safe=true`.

After export, inspect:

- generated PDF
- generated PPTX
- `*.hybrid.manifest.json`
- full-render HTML screenshots or browser-rendered HTML for text overlap and composition

The `*-hybrid-slides-png/` images are background debug layers with native objects hidden. They can look sparse by design and should not be the only visual QA surface.

## What to make native

Make editable what users will change:

- titles
- metric values
- labels
- callouts
- simple shapes
- simple tables
- explicit chart JSON

Keep visual style in the raster background:

- gradients
- glows
- blur
- masks
- complex SVG
- precise image crops
- dense charts
- decorative panels

## Skill references

The Codex skill lives at:

```text
skills/html-to-editable-pptx/SKILL.md
```

The source-to-deck workflow is split into references:

- `source-analysis.md`
- `storyline-design.md`
- `deck-skeleton.md`
- `slide-patterns.md`
- `qa-gates.md`
- `source-notes.md`

Style profiles remain available under `skills/html-to-editable-pptx/references/style-*.md`.

## Agent compatibility

This repository includes instruction files for multiple coding agents:

```text
AGENTS.md
.github/copilot-instructions.md
.github/instructions/html-to-editable-pptx.instructions.md
CLAUDE.md
.claude/skills/html-to-editable-pptx/SKILL.md
docs/agent-compatibility.md
```

- Codex: use `skills/html-to-editable-pptx/SKILL.md`
- GitHub Copilot: use `.github` instructions plus `AGENTS.md`
- Claude Code: use `CLAUDE.md` and `.claude/skills/html-to-editable-pptx/SKILL.md`

Check that the compatibility files still exist:

```bash
npm run check:agents
```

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

## License

MIT
