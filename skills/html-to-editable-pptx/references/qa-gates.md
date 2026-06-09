# QA Gates

Run these gates before exporting, then inspect export outputs and repair if needed.

## Deterministic HTML QA

Run:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html
```

The script checks:

- HTML file exists.
- At least one `[data-pptx-slide]` exists.
- Each slide renders at `1280x720`.
- `@page` exists.
- No lorem ipsum or TODO text appears.
- Each non-decorative slide has at least one native text object.
- Possible text-box collisions between visible rendered text elements.
- Text that extends outside a visible chip, card, badge, button, or panel even when CSS `overflow` is `visible`.
- Visible child elements that overflow a parent panel, card, or bounded container.
- Repeated card or row groups that sit too close to a containing panel edge.
- SVG children that render outside the SVG viewport.
- Marker labels, chart labels, or data labels that escape the chart panel.
- Text-only native PPTX elements that also carry visible box styling and may lose their background/border/radius after export.
- Native table header/body geometry, text inset, alignment, and `boxy` table margin drift risks.
- Raster/background-only HTML tables that will not be editable in PPTX.
- Native tables are real `<table>` elements.
- Native charts include valid `data-pptx-chart` JSON.
- Slide text volume is not suspiciously high.
- Native object count is not suspiciously low.

Treat script errors as blockers. Treat warnings as review prompts.
For intentional visible overflow, add `data-qa-visible-overflow-ok="true"` to the element or parent. Otherwise, repair `layout.visible-overflow` by shortening copy, widening the box, increasing height, reducing font size, or splitting the line intentionally.
For intentional tight card packing, add `data-qa-spacing-ok="true"` to the group or parent. Otherwise, repair `layout.group-spacing` by reducing row/card height, reducing gaps, moving the group, or enlarging the parent panel.
For intentional child overflow, add `data-qa-child-overflow-ok="true"` to the parent. Otherwise, repair `layout.child-overflow` by resizing the parent panel, reducing local card dimensions, or moving the child group back inside the panel.
For intentional SVG overflow, add `data-qa-svg-overflow-ok="true"` to the SVG. Otherwise, repair `layout.svg-overflow` by keeping plotted coordinates, labels, and callouts inside the SVG viewBox.
For intentional chart label escape, add `data-qa-chart-label-ok="true"` to the label. Otherwise, repair `layout.chart-label` by clamping marker/data labels to the chart panel and using chart-local coordinates consistently.
Repair `pptx.native-visual-loss` by changing small chips, badges, heatmap cells, and number pills from `data-pptx-native="text"` to `data-pptx-native="shape text"` with explicit `data-pptx-margin-pt`/`data-pptx-valign` when needed, or by leaving the box in the raster background and marking only a child text element as native.
Repair `table.header-alignment` and `pptx.table-text-margin` by using stable `<colgroup>` widths, matching `th`/`td` text alignment and padding, or setting `data-pptx-cell-margin-pt` on `boxy` tables so PPTX text anchors line up with the rendered cell grid.
Repair `pptx.table-rasterized` by using `data-pptx-native="table"` for editable tables. If `--preview-safe=true` would otherwise skip the native table, add `data-pptx-preview-native="true"` to simple tables that must remain editable.

To generate full-render screenshots for visual review:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
```

Use these screenshots to inspect the actual HTML slides with all text visible. Do not rely on `*-hybrid-slides-png/` for text QA because those images are background debug layers with native overlays hidden.

## Content QA

- The deck answers the user's actual request.
- Audience and decision context are clear.
- Every slide has one main takeaway.
- Claims are supported by source material or marked as assumptions.
- Metrics have units, time periods, and comparison bases.
- No placeholder copy, fake numbers, fake citations, or unsupported named entities.
- The final recommendation follows from the evidence.

## Visual QA

- Slides fit `1280x720`.
- No visible text overflow, clipping, or collision.
- Text inside bounded chips, badges, buttons, and cards stays inside the visible box.
- Repeated card groups have enough bottom and side inset inside parent panels.
- Nested metric cards, badges, or repeated components fit the parent panel after local padding and min-height are applied; do not reuse hero-card dimensions inside compact panels.
- Custom SVG/canvas charts use chart-local coordinates consistently. Plot points, axes, labels, and callouts must be clamped to the chart's visible plot/panel area, including the min/max data points.
- Full-render HTML screenshots have been inspected for every slide.
- Font sizes are readable in a projected or PowerPoint view.
- Titles align consistently.
- Footer/source notes follow one system.
- Palette and typography are consistent across slides.
- Dense tables and charts are legible.

## PPTX Editability QA

- Slide titles use `data-pptx-native="text"`.
- Key labels, metric values, callouts, and short bullets are native text.
- Simple cards, badges, dividers, and flow blocks are native shapes only when useful.
- Bounded text objects with their own background, border, or radius use `shape text`, not text-only native.
- Simple tables use `data-pptx-native="table"`.
- Table headers align with body cells; `boxy` tables use consistent cell padding or `data-pptx-cell-margin-pt`.
- Tables that users must edit are native tables, not raster/background-only tables.
- Chart objects include `data-pptx-chart` when native chart editing matters.
- Decorative or complex visuals are intentionally background-only or raster.
- Long headings with controlled wrapping use `data-pptx-text-mode="lines"`.

## Export and Manifest QA

Export:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

Check:

- PDF exists and page count matches slide count.
- Hybrid PPTX exists.
- Manifest exists.
- Manifest slide count matches the HTML slide count.
- Manifest warnings are understood.
- Native objects are present for expected titles, metrics, labels, tables, and callouts.
- Tables and charts were not skipped unexpectedly.

## Repair Loop

If QA fails:

1. Identify whether the failure is content, HTML layout, editability annotation, or exporter behavior.
2. Fix the HTML or native hints first.
3. Rerun `node scripts/qa-html-deck.mjs`, preferably with `--screenshots=...`.
4. Re-export.
5. Re-inspect full-render screenshots, PDF, PPTX, and manifest.
6. Repeat until blocker errors are gone and warnings are intentional.

Use `--mode=image` when checking pure visual fidelity. Use `--bg-native=keep` only for previewers that hide native objects.
