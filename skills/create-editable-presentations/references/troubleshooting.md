# Troubleshooting

## Native text appears doubled

Cause: the raster background still contains the original HTML text, and PPTX native text was drawn on top.

Fix: ensure hybrid background capture hides native elements. The exporter does this automatically for `[data-deck-native]` and legacy `[data-pptx-native]`. Do not set `data-pptx-bg-keep="true"` unless duplication is intentional.

## Final PPTX render differs from PDF or HTML

Cause: PDF/HTML screenshots and hybrid background PNGs are different QA surfaces. Hybrid PPTX output places editable native objects on top of a raster background. The background PNGs may intentionally omit native text, while PowerPoint or a preview renderer may wrap, clip, or position native objects differently from Chromium.

Fixes:

- Inspect the exported `.pptx` itself, not only PDF pages or `*-hybrid-slides-png/`.
- If only the debug background looks blank, check the final PPTX before changing the deck.
- If the final PPTX shows doubled text, do not use `--bg-native=keep` for the primary deliverable.
- If the final PPTX is clipped or shifted, compare the manifest DOMRect entries for affected slides with the HTML screenshots, then reduce native shape overlays, add `data-pptx-text-mode="lines"`, set explicit margins, or rasterize only the text-free decoration of dense panels.
- If visual fidelity is the primary deliverable and editability is secondary, also export `--mode=image` as a visual reference deck.

## Content is missing in a PPTX viewer

Cause: some viewers render the raster background but fail to display native overlays. In default hybrid mode, the exporter hides native HTML elements before taking the background screenshot, so a viewer that skips overlays may appear blank or incomplete.

Fix: export a compatibility hybrid deck:

```bash
node scripts/export-html-editable-deck.mjs deck.html dist-visible --mode=hybrid --fallback=balanced --bg-native=keep
```

This keeps the original HTML content visible in the raster background and still adds editable native overlays. In full PowerPoint this can make text look slightly heavier because the raster text and native text overlap, so use it when viewer compatibility is more important than avoiding duplication.

## Codex preview shows 0/0 slides

Cause: the preview renderer may fail on some native PPTX constructs, especially editable charts and tables. The file can still contain valid slides, but the preview pane may not enumerate them.

Fix: export a preview-safe hybrid deck:

```bash
node scripts/export-html-editable-deck.mjs deck.html dist-preview --profile=preview-fidelity --theme=light
```

This skips native chart/table overlay objects while keeping native text editable and non-duplicated. If text does not render, retry with `--bg-native=keep`; if the preview still fails, use `--mode=image` for preview review and keep the hybrid PPTX as the editable deliverable.

## Text x/y is correct but baseline looks off

Cause: Chromium and PowerPoint use different font/layout engines.

Fixes:

```html
<h2 data-pptx-native="text" data-pptx-margin-pt="0" data-pptx-dy-px="-2">
  Title
</h2>
```

For critical headings, use line wrappers:

```html
<h1 data-pptx-native="text" data-pptx-text-mode="lines">
  <span data-pptx-line>First planned line</span>
  <span data-pptx-line>Second planned line</span>
</h1>
```

## Text wraps differently in PowerPoint

Cause: PowerPoint has different word wrapping and font metrics.

Fixes:

- Use `data-pptx-text-mode="lines"` with explicit `[data-pptx-line]` wrappers.
- Reduce text box width drift with `data-pptx-dw-px`.
- Reduce font size slightly with `data-pptx-font-scale="0.98"`.
- For long text that must remain editable, use `data-pptx-text-mode="lines"`.
- Rasterize long paragraphs when exact line breaks matter more than editability.

## Native table shifts or row heights change

Cause: PowerPoint recalculates table text layout, minimum row height, and wrapping differently from Chromium.

Fixes:

- Use deterministic HTML table layout:

```css
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}
```

- Use `<colgroup>` or first-row widths for important column proportions.
- Try `--table-mode=boxy` or `data-pptx-table-mode="boxy"` when rendered cell positions matter more than editing rows/columns as a real PowerPoint table.
- Use `data-pptx-table-mode="raster"` for nested tables, complex cell visuals, images inside cells, or positioned cell content.
- Check the manifest `table.mode`, `table.grid`, `colW`, `rowH`, and `cells[].box` values to see what Chromium measured.

## Element stays rasterized unexpectedly

Cause: the active fallback policy or an editability hint told the exporter to keep the element in the CSS background.

Fixes:

- Check the manifest warnings and the entry decision/reasons metadata first.
- `data-pptx-editability="background-only"` intentionally creates no native entry.
- `data-pptx-native="raster"` intentionally remains in the background and never creates a native entry.
- Use `data-pptx-editability="native"` for supported simple native objects.
- Treat `--fallback=editable` as an aggressive diagnostic. Use it for delivery only after the exported PPTX render—not just the manifest or overflow test—passes the canonical fidelity gate.

## Complex panel looks wrong as a native shape

Cause: PowerPoint does not reproduce complex CSS effects such as gradients, blur, masks, blend modes, filters, and exact shadows.

Fix:

```html
<div class="panel" data-pptx-editability="background-only">
  <h2 data-pptx-native="text">Panel Title</h2>
  <p data-pptx-native="text" data-pptx-text-mode="lines">
    <span data-pptx-line>Editable message line</span>
    <span data-pptx-line>Another editable line</span>
  </p>
</div>
```

Keep the complex panel decoration rasterized and make every user-visible text child native.

## Progress bars or rich metric cards disappear in PPTX

Cause: a parent card or panel was exported as a native `shape` or `shape text`. In hybrid mode that native parent is hidden from the raster background before screenshot capture, so CSS-only children inside it, such as progress bars, nested styled spans, SVG mini diagrams, or rich metric typography, can be removed or flattened in the final PPTX.

Fix:

```html
<div class="card" data-pptx-editability="background-only">
  <div data-pptx-native="text">Editable label</div>
  <div data-pptx-native="text">~9 months</div>
  <div class="progress-track"><div class="progress-fill"></div></div>
</div>
```

Keep the card visual in the raster background. Mark only the text that should be edited as native. Use `boxy` tables for editable table-like grids instead of turning the whole styled panel into one native shape.

## Whole slide appears shifted or scaled

Likely causes:

- PPTX layout aspect ratio does not match HTML viewport.
- Background image is not inserted full-bleed.
- Slide has transform/zoom scaling during export.

Use the default pair:

```text
--width=1280 --height=720 --pptx-width=13.333333 --pptx-height=7.5
```

## PDF columns stretch or panels are clipped on the right

Cause: print/PDF export CSS may be matching generic presentation or animation classes too broadly. Existing HTML decks often add `.reveal` or `.animate` to ordinary cards, panels, and rows. If export CSS treats every `.reveal` element as a slide container, those cards can become page-width blocks, causing two-column layouts to stretch beyond the right edge or overlap adjacent columns.

Fixes:

- Compare HTML full-render screenshots with the exported PDF, not only the hybrid background PNGs.
- Scope PDF container overrides to actual deck containers such as `.slides-container` or `body > .reveal > .slides`, not every `.reveal` descendant.
- Prefer explicit deck classes for slide frameworks and explicit local classes for animated cards.
- For dense two-column business slides, use CSS grid with `minmax(0, 1fr)` columns and explicit `gap` instead of relying on flexible children that can expand under print CSS.
- Keep cards and repeated rows constrained with `min-width: 0`, `max-width: 100%`, and `overflow-wrap: anywhere` where long labels or metrics are present.

## Images do not crop like CSS

Cause: the image did not load with intrinsic dimensions, or the design uses `border-radius`, `clip-path`, filters, or compound crop behavior that a native PPTX picture cannot mirror.

Fixes:

- For simple fit, use `object-fit: cover` or `contain` with percentage or keyword `object-position`; verify the final crop against the Chromium render.
- Use an embedded data URI or local file URL so the exporter can read the image's intrinsic width and height.
- For exact crop/mask/filter, keep that image area rasterized.
- Use a separate native text layer over a rasterized image card.

## Chart is skipped

Cause: `data-pptx-chart` is missing or invalid JSON.

Fix: include valid JSON with `labels` and `series`.

## Auto-text creates too many objects

Use default `--native=annotated`. Add `data-pptx-native="text"` only to elements you want editable.

`--native=auto-text` is a compatibility fallback for unannotated HTML, not the authoring-first default. It assigns mixed inline text to the nearest semantic owner with direct text, suppresses duplicate `strong`/`em`/`span` descendants, and includes visible semantic spans such as footers. Use `data-pptx-auto-text` only when a specific wrapper must own the full text string.

If the manifest reports too many low-value native entries, switch complex containers to `data-pptx-editability="background-only"` and keep `--fallback=balanced` or `--fallback=strict`.
