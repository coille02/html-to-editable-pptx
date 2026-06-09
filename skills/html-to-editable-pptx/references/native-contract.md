# Native Export Contract

Use `data-pptx-native` to opt elements into editable PPTX output.

Use `--fallback=balanced|strict|editable` to choose how the exporter resolves CSS that PowerPoint cannot reproduce:

- `balanced`: default policy; rasterize high-risk CSS effects and keep common native objects.
- `strict`: prefer visual fidelity; more objects stay in the raster background.
- `editable`: prefer editability; more objects become native even when rendering is approximate.

Use `data-pptx-editability="native|background-only|raster-fallback"` for per-element decisions:

- `native`: create a native entry when the requested native type is supported.
- `background-only`: keep the element only in the background screenshot.
- `raster-fallback`: allow the fallback policy to choose raster-only when native rendering is risky.

The manifest records warnings plus decision/reasons metadata. Check it before changing hints.

## Text

```html
<h1 data-pptx-native="text">Market Entry Strategy</h1>
<p data-pptx-native="text">Key messages stay editable in PowerPoint.</p>
```

The exporter reads:

- text content from `innerText`
- position from DOMRect
- font family from computed CSS
- font size from computed CSS px * 0.75
- color, bold, italic, underline, alignment, line-height

Recommended CSS:

```css
h1, h2, p, li {
  margin: 0;
}
```

Avoid putting padding on native text elements. Use a native shape parent and a separate native text child instead.

For long text or headings where line breaks matter, prefer explicit lines:

```html
<p data-pptx-native="text" data-pptx-text-mode="lines">
  <span data-pptx-line>First planned line</span>
  <span data-pptx-line>Second planned line</span>
</p>
```

## Shape

```html
<div class="card" data-pptx-native="shape">
  <strong data-pptx-native="text">+37%</strong>
  <span data-pptx-native="text">YoY growth</span>
</div>
```

The exporter maps background color, border color, border width, rounded rectangle inference, and a simple shadow approximation.

For complex CSS panels, keep the panel background-only and make only the text children native:

```html
<div class="feature-panel" data-pptx-editability="background-only">
  <h2 data-pptx-native="text">Operational Highlights</h2>
  <p data-pptx-native="text" data-pptx-text-mode="lines">
    <span data-pptx-line>Reliable delivery across regions</span>
    <span data-pptx-line>Improved cycle time and forecast quality</span>
  </p>
</div>
```

For circles:

```html
<div class="dot" data-pptx-native="shape" data-pptx-shape="ellipse"></div>
```

For divider lines:

```html
<div class="divider" data-pptx-native="shape" data-pptx-shape="line"></div>
```

## Image

```html
<img src="data:image/png;base64,..." alt="Dashboard screenshot" data-pptx-native="image">
```

Prefer data URIs or local file URLs. Remote images are fragile because the PPTX renderer may not be able to fetch them from Node.

For exact CSS crops, keep the image block rasterized. For simple `object-fit: cover` or `contain`, the exporter passes a matching sizing hint to PptxGenJS.

## Chart

```html
<canvas
  data-pptx-native="chart"
  data-pptx-chart='{
    "type": "line",
    "labels": ["M1", "M2", "M3"],
    "series": [{ "name": "Revenue", "values": [10, 14, 21] }]
  }'>
</canvas>
```

Required fields:

```json
{
  "type": "bar|line|area|pie|doughnut|radar|scatter|bubble",
  "labels": ["A", "B"],
  "series": [
    { "name": "Series name", "values": [1, 2] }
  ]
}
```

Optional fields:

```json
{
  "title": "Chart title",
  "showLegend": true,
  "showValue": false,
  "showCategoryName": false,
  "chartColors": ["2563EB", "7C3AED"],
  "options": {}
}
```

## Table

```html
<table data-pptx-native="table">
  <tr><th>Metric</th><th>Value</th></tr>
  <tr><td>Conversion</td><td>8.4%</td></tr>
</table>
```

Tables are extracted from actual HTML table rows and cells.

Use `data-pptx-table-mode` for table-specific control:

| Value | Result | Use when |
|---|---|---|
| `auto` | default policy | simple tables should stay native, risky CSS can fallback |
| `native` | a real PowerPoint table object | row/column/table editing is important |
| `boxy` | each rendered cell becomes editable shapes/text boxes | exact cell positions matter more than table operations |
| `raster` | table stays only in the CSS background | complex visuals are more important than editability |

The exporter reads final table/cell DOMRects from Chromium, reconstructs the logical table grid, and writes `colW`, `rowH`, `colspan`, and `rowspan` into the PPTX manifest/output. It also maps cell padding to table margins and maps per-side borders, fills, alignment, vertical alignment, font face, font size, bold, italic, underline, and text color.

For `boxy` tables, set `data-pptx-cell-margin-pt` on the table when header and body text anchors must line up in PPTX:

```html
<table data-pptx-native="table" data-pptx-table-mode="boxy" data-pptx-cell-margin-pt="6">
  ...
</table>
```

Keep `th` and `td` text alignment and padding consistent. Different header/body padding can look fine in Chromium but drift after PPTX text boxes are reconstructed.

When `--preview-safe=true` is active, native tables are skipped by default unless they are `boxy`. For simple tables that must remain editable in Google Slides or PowerPoint preview, force the native table overlay:

```html
<table
  data-pptx-native="table"
  data-pptx-table-mode="native"
  data-pptx-preview-native="true">
  ...
</table>
```

Do not use `data-pptx-native="raster"` for tables the user needs to edit. Mark only intentional image-only tables with `data-qa-table-raster-ok="true"`.

Recommended CSS for stable export:

```css
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}
```

Use `<colgroup>` or explicit first-row widths when column proportions must be stable.

## Multiple Native Objects from One Element

Use this for chips or badges:

```html
<span class="badge" data-pptx-native="shape text" data-pptx-margin-pt="4">
  New
</span>
```

Use `shape text` when the same element carries the visible fill, border, or radius. A text-only native element is hidden from the raster background during hybrid export, so its CSS box can disappear in PPTX preview.

For larger cards, separate shape and text children are more predictable.

## Raster-Only Elements

Use no attribute, or explicitly mark:

```html
<div class="glow" data-pptx-native="raster"></div>
<div class="glass-panel" data-pptx-editability="background-only"></div>
```

Raster-only elements remain in the background screenshot and are not editable. `data-pptx-native="raster"` never creates a native entry; it is preserved only as part of the raster background.
