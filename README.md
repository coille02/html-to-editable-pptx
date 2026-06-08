# HTML to Editable PPTX

Agent-ready HTML/CSS slide exporter for PDF and hybrid editable PowerPoint.

`html-to-editable-pptx` turns fixed-size HTML/CSS slide decks into:

- PDF rendered by Chromium print mode
- hybrid editable PPTX
- image-only PPTX for visual QA
- native-only PPTX for editability-first experiments
- manifest JSON with Chromium DOMRect coordinates for debugging

Hybrid editable PPTX means CSS visuals are preserved as raster backgrounds, while selected text, shapes, tables, charts, and images are recreated as editable PowerPoint objects.

This package is standalone. It does not require the Visualize skill.

## Why hybrid

PowerPoint cannot reproduce every modern CSS effect exactly. This exporter keeps CSS design fidelity by rendering the slide in Chromium, then overlays the business-critical editable objects in PPTX.

The exporter does not manually calculate CSS layout. It opens the HTML in Chromium, reads `getBoundingClientRect()` for each `[data-pptx-native]` element, subtracts the slide rect, and normalizes the result to the PPTX slide size.

## Install

```bash
npm install
npx playwright install chromium
```

## Run the demo

```bash
npm run export:hybrid
```

Expected outputs:

```text
dist/korean-hybrid-demo.pdf
dist/korean-hybrid-demo.hybrid.pptx
dist/korean-hybrid-demo.hybrid.manifest.json
dist/korean-hybrid-demo-hybrid-slides-png/
```

## Export your own deck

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
node scripts/export-html-editable-deck.mjs deck.html dist --mode=hybrid --table-mode=boxy --theme=light

# Keep native objects visible in the raster background, useful only for broken previewers
node scripts/export-html-editable-deck.mjs deck.html dist --mode=hybrid --bg-native=keep --theme=light
```

## Authoring model

Every slide should be a fixed `1280x720` section:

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

## Style profiles

The skill includes PPTX-safe style profiles under `skills/html-to-editable-pptx/references/`:

- `style-earnings-release.md`
- `style-executive-summary.md`
- `style-dashboard.md`
- `style-report-summary.md`
- `style-timeline-roadmap.md`
- `style-process-flow.md`
- `style-comparison-table.md`
- `style-infographic-onepager.md`

For real deliverables, create one HTML deck with multiple `<section data-pptx-slide>` slides. Each slide can use a different style profile, while sharing one deck-wide palette, font stack, footer, and source-note system.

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

## Files

```text
.codex-plugin/plugin.json
skills/html-to-editable-pptx/SKILL.md
skills/html-to-editable-pptx/scripts/export-html-editable-deck.mjs
skills/html-to-editable-pptx/references/
scripts/export-html-editable-deck.mjs
examples/
```

## Validation

```bash
node --check skills/html-to-editable-pptx/scripts/export-html-editable-deck.mjs
npm run export:hybrid
```

Inspect:

- generated PDF
- generated PPTX
- `*.hybrid.manifest.json`
- browser-rendered HTML or PDF for full visual review

The `*-hybrid-slides-png/` images are background debug layers with native objects hidden. They can look sparse by design.

## License

MIT
