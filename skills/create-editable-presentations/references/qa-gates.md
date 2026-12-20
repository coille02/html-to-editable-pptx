# QA Gates

Run these gates before exporting, then inspect export outputs and repair if needed.

The HTML/CSS deck and its Chromium render are the canonical visual reference. Exported fidelity is a hard gate; only outputs that pass it should be compared for native coverage. Do not simplify the source design merely to raise the native-object count.

## Korean copy review

For a new Korean deck, run the check on its brief, then on the final PowerPoint. Run from this folder, replacing the example paths. The PPTX reader uses the Node package `jszip`. The JSON reader has no package dependencies.

```bash
node scripts/qa-korean-copy.mjs brief.json
node scripts/qa-korean-copy.mjs deck.pptx --json
```

Review `copy.sentence` for narrative endings, `copy.period` for terminal punctuation and `copy.duplicate` for repeated phrases within one slide. Check slides with no extractable text visually. Keep necessary qualifications, direct quotations and intentional repetition. Compare the title, subtitle and body by meaning as well. Matching text alone cannot detect paraphrases. A visible brief `note` belongs on the slide. Speaker notes are separate and may use full sentences. These checks give advice without rewriting the source or failing a valid deck.

HTML QA applies the same language checks to visible text automatically. Copy findings remain warnings under `--strict`. Run the standalone commands from the skill folder. Use `data-copy-role="label"` on standalone diagram labels that may legitimately recur on parallel branches. Longer repetitions are still reviewed.

## Deterministic HTML QA

Run:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --strict --expected-slides=6 --screenshots=dist/full-render
```

Use the requested count, including cover and appendices. Omit the count flag for an open brief. Strict mode checks for empty main text, missing stable IDs, clipped or overlapping text, explicit lines that wrap again and main text below 18px. Fix each named object and rerun. Legacy conversion can use compatibility mode by omitting `--strict`.

For guided decks, first run `build-brief.mjs` with the original text as `--source`. Check each `[review]` suggestion against the original. A numeric match does not establish the correct subject or meaning. Cross-check actuals, targets, assumptions, missing data and the exact decision by reading the original alongside the slides.

The script checks:

- HTML file exists.
- At least one `[data-pptx-slide]` exists.
- Each slide renders at `1280x720`.
- `@page` exists.
- No lorem ipsum or TODO text appears.
- Every visible DOM/SVG text node on a non-decorative slide is covered by a native text, table, or chart object; readable raster text is a blocker.
- In line mode, wrap each visible phrase in exactly one line marker. Strict QA flags mixed marked and unmarked text and nested markers as `pptx.line-coverage`. Compatibility exports preserve the text in a single editable box and warn about the layout change.
- Possible text-box collisions between visible rendered text elements.
- Text that extends outside a visible chip, card, badge, button, or panel even when CSS `overflow` is `visible`.
- Visible child elements that overflow a parent panel, card, or bounded container.
- Repeated card or row groups that sit too close to a containing panel edge.
- SVG children that render outside the SVG viewport.
- Marker labels, chart labels, or data labels that escape the chart panel.
- Text-only native PPTX elements that also carry visible box styling and may lose their background/border/radius after export.
- Native containers that contain CSS-only child visuals and may hide progress bars, nested tags, SVGs, or rich metric styling from the hybrid background.
- Native table header/body geometry, text inset, alignment, and `boxy` table margin drift risks.
- Raster/background-only HTML tables that will not be editable in PPTX.
- Native tables are real `<table>` elements.
- Native charts include valid `data-pptx-chart` JSON.
- Slide text volume is not suspiciously high.
- Native object count is not suspiciously low.

Treat script errors as blockers. Treat warnings as review prompts. For legacy compatibility, a preferred object without a stable ID is warning-only in automated HTML QA; repair it in every new deck so manifest reconciliation remains stable.
For intentional visible overflow, add `data-qa-visible-overflow-ok="true"` to the element or parent. Otherwise, repair `layout.visible-overflow` by shortening copy, widening the box, increasing height, reducing font size, or splitting the line intentionally.
For intentional tight card packing, add `data-qa-spacing-ok="true"` to the group or parent. Otherwise, repair `layout.group-spacing` by reducing row/card height, reducing gaps, moving the group, or enlarging the parent panel.
For intentional child overflow, add `data-qa-child-overflow-ok="true"` to the parent. Otherwise, repair `layout.child-overflow` by resizing the parent panel, reducing local card dimensions, or moving the child group back inside the panel.
For intentional SVG overflow, add `data-qa-svg-overflow-ok="true"` to the SVG. Otherwise, repair `layout.svg-overflow` by keeping plotted coordinates, labels, and callouts inside the SVG viewBox.
For intentional chart label escape, add `data-qa-chart-label-ok="true"` to the label. Otherwise, repair `layout.chart-label` by clamping marker/data labels to the chart panel and using chart-local coordinates consistently.
Repair `pptx.native-visual-loss` by changing small chips, badges, heatmap cells, and number pills from `data-pptx-native="text"` to `data-pptx-native="shape text"` with explicit `data-pptx-margin-pt`/`data-pptx-valign` when needed, or by leaving the box in the raster background and marking only a child text element as native.
Repair `pptx.native-container-visual-loss` by changing the parent card/panel from `data-pptx-native="shape"` or `shape text` to `data-pptx-editability="background-only"`, then marking only the editable child text as native. This preserves CSS-only progress bars, nested styled spans, SVGs, and rich metric layouts in the raster background.
Repair `table.header-alignment` and `pptx.table-text-margin` by using stable `<colgroup>` widths, matching `th`/`td` text alignment and padding, or setting `data-pptx-cell-margin-pt` on `boxy` tables so PPTX text anchors line up with the rendered cell grid.
Repair `pptx.table-rasterized` by using `data-pptx-native="table"` for editable tables. If `--preview-safe=true` would otherwise skip the native table, add `data-pptx-preview-native="true"` to simple tables that must remain editable.

To generate full-render screenshots for visual review:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
```

Use these screenshots to inspect the actual HTML slides with all text visible. Do not rely on `*-hybrid-slides-png/` for text QA because those images are background debug layers with native overlays hidden.

For PPTX deliverables, inspect a render of the final `.pptx` itself. The hybrid debug PNG directory is not the final deck: native objects are intentionally hidden from those backgrounds and then redrawn as editable PPTX overlays. A final PPTX render can expose problems that HTML, PDF, and debug backgrounds do not show, including duplicated native text, missing overlay text, native tables clipped at the right edge, and large panels pushed below the slide.

HTML screenshots are necessary but not sufficient. Exported PDF pages must also be visually inspected because the exporter applies print/PDF CSS that can differ from the browser screen render. This is especially important for existing HTML decks that use generic animation or framework classes such as `.reveal`, `.animate`, or `.slides`; those classes may be present on ordinary cards and panels as well as presentation containers.

To generate a pre-export PDF-style visual QA surface:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --pdf-screenshots=dist/pdf-render-check
```

Inspect these screenshots for right-edge clipping, missing panels, and column overlap before exporting the final PDF.

## Content QA

- The deck answers the user's actual request.
- The opening names the subject. Each headline adds evidence or a conclusion. Read them aloud in order.
- The closing request distinguishes what is already known from what still needs approval. Compare current and target values side by side where relevant.
- Evidence retains the correct population and denominator. A change in storage use alone cannot establish money spent.
- Audience and decision context are clear.
- Every slide has one main takeaway.
- Claims are supported by source material or marked as assumptions.
- Metrics have units, time periods, and comparison bases.
- No placeholder copy, fake numbers, fake citations, or unsupported named entities.
- The final recommendation follows from the evidence.

## Visual QA

- Slides fit `1280x720`.
- No visible text overflow, clipping, or collision.
- Exported PDF pages show the same left/right column content visible in the HTML full-render screenshots.
- Two-column, comparison, dashboard, and timeline slides do not stretch beyond the right edge in the exported PDF.
- Cards, panels, and rows with generic animation classes such as `.reveal` do not become page-width elements under print/PDF CSS.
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

- Every required or preferred object has a stable `data-deck-id`.
- Slide titles use `data-deck-native="text"` and `data-deck-editability="required"` (legacy `data-pptx-*` aliases remain valid).
- Every user-visible string, including titles, labels, metric values, callouts, recommendations, bullets, footers, sources, and table/chart labels, is native editable text or belongs to a native table/chart.
- Simple solid cards, badges, dividers, connectors, and process blocks are preferred native shapes when their Chromium appearance is preserved.
- Bounded text objects with their own background, border, or radius use `shape text`, not text-only native.
- Complex cards with nested progress bars, styled metric stacks, SVGs, mini charts, or mixed inline emphasis keep the parent background-only and make every user-visible child string native.
- Simple tables use `data-deck-native="table"`.
- Table headers align with body cells; `boxy` tables use consistent cell padding or `data-pptx-cell-margin-pt`.
- Tables that users must edit are native tables, not raster/background-only tables.
- Every semantic chart includes valid `data-pptx-chart` JSON and emits as a native PowerPoint chart with embedded editable data; raster chart fallback is a blocker for the primary editable deck.
- Decorative or complex visuals are intentionally background-only or raster.
- Long headings with controlled wrapping use `data-pptx-text-mode="lines"`.
- Native coverage is measured across required and preferred semantic objects; visual-only decoration is excluded from the denominator.
- A preferred object may rasterize only with a recorded fidelity or capability reason. A required raster fallback is a blocker unless explicitly approved.

## Export and Manifest QA

Export:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json
node scripts/qa-pptx-package.mjs dist/deck.hybrid.pptx --require-text-audit
```

Keep the companion manifest next to the PPTX. The editable export records Chromium text independently of the native entries. Package QA checks visible shape text, table captions and the row and column of each nonempty cell, preserving gaps in native and boxy tables. It also checks boxy text positions against the measured cell coordinates. Old manifests without cell coordinates support only ordered content checks. Re-export to enable position checks. For a legacy package without a snapshot, omit `--require-text-audit` to allow structural checks.

Write visible table values directly in the cells. The exporters ignore `data-pptx-text` overrides on `td`, `th` and `caption`. In-flow CSS strings such as a minus sign in `::before` can become editable text. If `pptx.generated-text` flags a counter or separately positioned label, author it as an explicit text element and rerun QA. Keep private drafts out of the HTML. Hiding text with CSS does not guarantee redaction across formats. Check spacing, line breaks, chart values and layout in the rendered files.

Create a separate compatibility copy only when needed:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist-preview --profile=preview-fidelity --theme=light
```

Check:

- `summary.coverage.nativeTextCharacters` is exactly `1`; the default manifest threshold is `--min-native-text=1`.
- Every non-visual object requesting `chart` emitted the `chart` type; the default gate is `--require-native-charts=true`.

- PDF exists and page count matches slide count.
- Render or open the exported PDF and inspect every page for right-edge clipping, missing panels, and column overlap.
- Hybrid PPTX exists.
- Final PPTX render/open check has been inspected for every slide.
- Manifest exists.
- Manifest slide count matches the HTML slide count.
- Manifest reconciles every stable ID across `authored`, `resolved`, and `emitted` states.
- Manifest warnings are understood.
- PPTX package QA reports no duplicate slide-object IDs, missing content-type parts, broken internal relationships, unreferenced charts, or chart parts without a valid embedded XLSX workbook/worksheet.
- Native objects are present for expected titles, metrics, labels, tables, and callouts.
- Tables and charts were not skipped unexpectedly.
- Every required object is emitted natively; every preferred fallback has a recorded reason.
- No PPTX slide has missing right-side content, doubled text, cropped native objects, or body content pushed under the footer.

## Direct Google Slides QA

Generate and validate the local direct plan without creating a PPTX:

```bash
node scripts/export-html-google-slides-plan.mjs path/to/deck.html dist-slides --profile=google-slides-native --theme=light
node scripts/qa-google-slides-plan.mjs dist-slides/deck.google-slides.plan.json
```

Local plan blockers:

- target is not `google-slides-direct` or the create-file MIME is not the native Slides MIME
- any connector payload uploads, imports, or converts a PPTX
- a request object has zero or multiple Slides request keys
- an object ID is invalid, duplicated, or referenced before its create request
- geometry is non-finite or outside the expected page bounds
- a local `createImage` lacks a matching connector-level `image_uris` sidecar
- a required object resolves only to the visual underlay
- a raster fallback has no capability or fidelity reason
- a chart silently becomes a linked Sheets chart without an explicit linked-Sheets workflow
- the plan claims remote emitted/verified state before connector execution

Inspect the generated visual-underlay PNGs. They should be mostly transparent for ordinary native-heavy slides; native candidate text and shapes must not be duplicated in the underlay. Opaque pixels may preserve CSS-only decoration, exact crops, complex panels, or recorded chart/fidelity fallbacks.

After direct connector execution:

- re-read presentation ID, title, page size, slide order, revision, and slide/object IDs
- confirm every required planned object exists as an editable Slides element
- confirm the bootstrap slide and unresolved placeholders are gone
- fetch a fresh LARGE thumbnail for every slide
- compare thumbnails with canonical HTML screenshots for duplicate text, missing underlay regions, Korean rewrap, font substitution, table growth, image crop, and layer order
- keep local planned coverage separate from remotely verified coverage

An accepted `batchUpdate` response is not a fidelity result. Remote Slides delivery remains incomplete until both structure readback and thumbnail verification pass.

## Repair Loop

If QA fails:

1. Identify whether the failure is content, HTML layout, editability annotation, or exporter behavior.
2. Fix the HTML or native hints first.
3. Rerun `node scripts/qa-html-deck.mjs`, preferably with `--screenshots=...`.
4. Re-export.
5. Rerun `node scripts/qa-export-manifest.mjs ...` and reconcile authored, resolved, and emitted objects.
6. Rerun `node scripts/qa-pptx-package.mjs ...` and repair any OOXML package-integrity error.
7. Re-inspect full-render screenshots, PDF, PPTX, and manifest.
8. Repeat until blocker errors are gone and warnings are intentional.

Use `--mode=image` when checking pure visual fidelity. Use `--bg-native=keep` only for previewers that hide native objects.
