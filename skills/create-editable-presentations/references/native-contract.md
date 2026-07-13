# Native Export Contract

The HTML/CSS deck and its Chromium render are the canonical visual design. Native conversion is successful only when the exported object remains faithful to that reference. Within that fidelity constraint, maximize semantic native coverage for objects users will edit.

The `data-deck-*` intent is target-neutral. Resolve it independently for PowerPoint and direct Google Slides; a type supported by one target may need a different native representation or a recorded fallback in the other. Do not reuse a PowerPoint emission claim as proof of a Slides write. Full-native coverage requires every editable requested type; `partial-native` is reported separately and does not count as a full-native success.

Use the target-neutral `data-deck-*` contract for new presentations:

| Attribute | Values | Purpose |
|---|---|---|
| `data-deck-id` | stable unique string within the deck | reconcile authored intent, resolution, and emitted output |
| `data-deck-native` | `text`, `shape`, `shape text`, `image`, `chart`, `table`, `line`, `raster`, `ignore` | request a semantic native object type |
| `data-deck-editability` | `required`, `preferred`, `visual` | declare the object's editing priority |

Every `required` and `preferred` object needs a stable `data-deck-id`. Use:

- `required`: the object must be editable; missing or raster-only output is a blocker unless the user approves an explicit exception.
- `preferred`: keep the object native when its Chromium appearance can be reproduced within the fidelity gate; otherwise record the fallback reason.
- `visual`: appearance is more important than direct editing; use for fidelity-locked decoration and intentional raster regions.

For direct Google Slides, the local plan records `authored` and `planned` states and leaves every object `remote.status="unverified"`. Only connector readback and fresh thumbnail QA can promote the remote state. The direct plan uses native text, shapes, lines, tables or editable cell shapes, and images above a transparent visual underlay. It never uploads or imports a PPTX.

Target capability exceptions remain explicit:

- Google Slides cannot create an arbitrary data-editable chart from `data-pptx-chart` JSON. A preferred chart may use an isolated canonical chart PNG with a reason; a required chart blocks unless an explicit linked Google Sheets workflow is authorized.
- Exact CSS letter spacing, text-box padding, shrink-to-fit, shadows, masks, filters, and arbitrary radii may not have writable Slides equivalents. Preserve design with the smallest practical underlay region and verify Korean wrapping.
- The direct Slides planner honors `data-pptx-table-mode` as a compatibility hint: `native` requests a real Slides table, `boxy` requests editable cell shapes/text, and `raster` preserves the table visually. New decks should still express the semantic intent with `data-deck-native="table"` and the priority with `data-deck-editability`.

Load `google-slides-native.md` for the full direct-target execution and verification contract.

Supported business objects are native by default. That includes text, metrics, solid cards, simple shapes, dividers, connectors, process blocks, images, simple tables, and charts with explicit data. Complex gradients, glows, blur, masks, dense SVG/canvas art, and exact crops remain raster by exception. Never flatten the overall presentation design merely to increase the native count.

## Legacy PPTX Aliases

Existing `data-pptx-*` decks remain supported:

| Canonical | Legacy alias or mapping |
|---|---|
| `data-deck-id` | `data-pptx-id` |
| `data-deck-native` | `data-pptx-native` |
| `data-deck-editability` | `data-pptx-priority` with the same `required`, `preferred`, or `visual` value |

Legacy `data-pptx-editability` remains a renderer decision hint, not an editing-priority alias: `native` forces a supported native approximation, `background-only` keeps the rendered HTML, and `raster-fallback` lets the active fallback policy decide.

Target-specific tuning attributes such as `data-pptx-table-mode`, `data-pptx-chart`, `data-pptx-text-mode`, and `data-pptx-margin-pt` remain valid. When both canonical and legacy intent attributes are present, the `data-deck-*` value is authoritative.

Use `--fallback=balanced|strict|editable` to choose how the exporter resolves CSS that PowerPoint cannot reproduce:

- `balanced`: default policy; rasterize high-risk CSS effects and keep common native objects.
- `strict`: prefer visual fidelity; more objects stay in the raster background.
- `editable`: aggressive diagnostic policy; more objects become native even when rendering is approximate. Do not ship it as the primary deck unless the exported PPTX itself passes the fidelity gate.

Legacy decks may use `data-pptx-editability="native|background-only|raster-fallback"` for per-element decisions:

- `native`: create a native entry when the requested native type is supported.
- `background-only`: keep the element only in the background screenshot.
- `raster-fallback`: allow the fallback policy to choose raster-only when native rendering is risky.

The manifest records each stable ID in `authored`, `resolved`, and `emitted` states, along with warnings and decision/reason metadata:

- `authored`: what the HTML requested, including type and editability priority.
- `resolved`: what the exporter decided after capability and fidelity checks.
- `emitted`: what was actually written to the PPTX.

Run `node scripts/qa-export-manifest.mjs path/to/deck.hybrid.manifest.json` after every primary export. Missing emitted output for a required ID, an unexplained preferred fallback, or a native claim with no emitted object is a blocker.

## Text

```html
<h1 data-deck-id="s1-title" data-deck-native="text" data-deck-editability="required">Market Entry Strategy</h1>
<p data-deck-id="s1-message" data-deck-native="text" data-deck-editability="required">Key messages stay editable in PowerPoint.</p>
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
<p data-deck-id="s1-long-copy" data-deck-native="text" data-deck-editability="required" data-pptx-text-mode="lines">
  <span data-pptx-line>First planned line</span>
  <span data-pptx-line>Second planned line</span>
</p>
```

## Shape

```html
<div class="card" data-deck-id="s2-card" data-deck-native="shape" data-deck-editability="preferred">
  <strong data-deck-id="s2-value" data-deck-native="text" data-deck-editability="required">+37%</strong>
  <span data-deck-id="s2-label" data-deck-native="text" data-deck-editability="required">YoY growth</span>
</div>
```

The exporter maps background color, border color, border width, rounded rectangle inference, and a simple shadow approximation.

For complex CSS panels, keep the panel background-only and make only the text children native:

```html
<div class="feature-panel" data-deck-id="s2-feature-visual" data-deck-native="raster" data-deck-editability="visual">
  <h2 data-deck-id="s2-feature-title" data-deck-native="text" data-deck-editability="required">Operational Highlights</h2>
  <p data-deck-id="s2-feature-copy" data-deck-native="text" data-deck-editability="required" data-pptx-text-mode="lines">
    <span data-pptx-line>Reliable delivery across regions</span>
    <span data-pptx-line>Improved cycle time and forecast quality</span>
  </p>
</div>
```

For circles:

```html
<div class="dot" data-deck-id="s2-dot" data-deck-native="shape" data-deck-editability="preferred" data-pptx-shape="ellipse"></div>
```

For divider lines:

```html
<div class="divider" data-deck-id="s2-divider" data-deck-native="shape" data-deck-editability="preferred" data-pptx-shape="line"></div>
```

For a thin HTML bar, the exporter uses the bar's background color and thin dimension as the native line color and width. A bordered line keeps its explicit border color and width.

## Image

```html
<img src="data:image/png;base64,..." alt="Dashboard screenshot" data-deck-id="s3-image" data-deck-native="image" data-deck-editability="preferred">
```

Prefer data URIs or local file URLs. Remote images are fragile because the PPTX renderer may not be able to fetch them from Node.

Keep inline SVG in the raster background by default because preview engines can render native SVG picture objects inconsistently. Use `data-pptx-svg-native="true"` or `data-pptx-editability="native"` only after the target viewer passes final-render QA.

For exact masks, filters, or compound crops, keep the image block rasterized. For simple `object-fit: cover` or `contain`, the exporter uses the loaded image's intrinsic dimensions and preserves percentage or keyword `object-position` values in the native picture geometry/crop.

## Chart

```html
<canvas
  data-deck-id="s4-chart"
  data-deck-native="chart"
  data-deck-editability="required"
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
<table data-deck-id="s5-table" data-deck-native="table" data-deck-editability="required">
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
<table data-deck-id="s5-boxy-report" data-deck-native="table" data-deck-editability="preferred" data-pptx-table-mode="boxy" data-pptx-cell-margin-pt="6">
  ...
</table>
```

Keep `th` and `td` text alignment and padding consistent. Different header/body padding can look fine in Chromium but drift after PPTX text boxes are reconstructed.

When `--preview-safe=true` is active, native tables are skipped by default unless they are `boxy`. For simple tables that must remain editable in Google Slides or PowerPoint preview, force the native table overlay:

```html
<table
  data-deck-id="s5-preview-table"
  data-deck-native="table"
  data-deck-editability="required"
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
<span class="badge" data-deck-id="s6-badge" data-deck-native="shape text" data-deck-editability="preferred" data-pptx-margin-pt="4">
  New
</span>
```

Use `shape text` when the same element carries the visible fill, border, or radius. A text-only native element is hidden from the raster background during hybrid export, so its CSS box can disappear in PPTX preview.

For larger cards, separate shape and text children are more predictable.

## Raster-Only Elements

Use no attribute, or explicitly mark:

```html
<div class="glow" data-deck-id="s7-glow" data-deck-native="raster" data-deck-editability="visual"></div>
<div class="glass-panel" data-deck-id="s7-glass" data-deck-native="raster" data-deck-editability="visual"></div>
```

Raster-only elements remain in the background screenshot and are not editable. `data-deck-native="raster"` and its legacy alias never create a native entry; they are preserved only as visual regions.
