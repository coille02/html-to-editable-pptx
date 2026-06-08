# Troubleshooting

## Native text appears doubled

Cause: the raster background still contains the original HTML text, and PPTX native text was drawn on top.

Fix: ensure hybrid background capture hides native elements. The exporter does this automatically for `[data-pptx-native]`. Do not set `data-pptx-bg-keep="true"` unless duplication is intentional.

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
node scripts/export-html-editable-deck.mjs deck.html dist-preview --mode=hybrid --fallback=balanced --preview-safe=true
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
- Use `--fallback=editable` only when approximate native rendering is acceptable.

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

Keep the complex panel rasterized and make only the important text children native.

## Whole slide appears shifted or scaled

Likely causes:

- PPTX layout aspect ratio does not match HTML viewport.
- Background image is not inserted full-bleed.
- Slide has transform/zoom scaling during export.

Use the default pair:

```text
--width=1280 --height=720 --pptx-width=13.333333 --pptx-height=7.5
```

## Images do not crop like CSS

Cause: CSS `object-fit`, `object-position`, `border-radius`, `clip-path`, or filters are not perfectly mirrored by native PPTX image rendering.

Fixes:

- For simple fit, use `object-fit: cover` or `contain` only.
- For exact crop/mask/filter, keep that image area rasterized.
- Use a separate native text layer over a rasterized image card.

## Chart is skipped

Cause: `data-pptx-chart` is missing or invalid JSON.

Fix: include valid JSON with `labels` and `series`.

## Auto-text creates too many objects

Use default `--native=annotated`. Add `data-pptx-native="text"` only to elements you want editable.

If the manifest reports too many low-value native entries, switch complex containers to `data-pptx-editability="background-only"` and keep `--fallback=balanced` or `--fallback=strict`.
