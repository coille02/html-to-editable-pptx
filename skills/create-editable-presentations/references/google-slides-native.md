# Direct Native Google Slides

Use this reference when the requested deliverable is a Google Slides presentation created directly in Slides rather than a PowerPoint uploaded or imported through Drive.

## Definition

The direct path is:

1. analyze the source and design the storyline
2. author the canonical fixed-size HTML/CSS deck
3. render and QA the canonical Chromium design
4. generate a target-specific Google Slides build plan and transparent visual-underlay PNGs
5. create a blank native Google Slides file
6. create native Slides objects with `presentations.batchUpdate`
7. verify structure with connector reads and visuals with fresh LARGE thumbnails

It does not create, upload, import, or convert a PPTX. Keep the PowerPoint exporter as a separate target, not as an intermediate step for this workflow.

The canonical HTML/Chromium render remains the visual source of truth. Direct Slides creation is not permission to simplify the HTML design. Preserve difficult CSS in the smallest practical visual layer and place editable semantic objects above it.

## Generate the Local Build Plan

Run HTML QA first, then generate and validate the direct plan:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist-slides/full-render
node scripts/export-html-google-slides-plan.mjs path/to/deck.html dist-slides --profile=google-slides-native --theme=light
node scripts/qa-google-slides-plan.mjs dist-slides/deck.google-slides.plan.json
```

The plan contains:

- stable Google Slides slide and page-element IDs
- `createSlide` and ordered `batchUpdate` requests
- normalized DOMRect geometry and requests compiled for the default 16:9 Slides page
- a mostly transparent full-slide visual underlay for CSS-only decoration and fidelity exceptions
- a per-slide DOM capture audit proving every native candidate was hidden, paint-hidden, or explicitly kept before the underlay screenshot
- local image assets paired with connector `image_uris` values
- authored, planned, and remote-unverified object states, with plan-level status at `qa.remoteStatus`
- required/preferred native-coverage metrics and recorded raster reasons

The plan is not proof that a remote presentation exists. Never relabel `planned` objects as emitted or verified before connector execution and readback.

## Target Resolution Policy

Apply these rules after the common `data-deck-*` contract has been harvested:

| Canonical intent | Direct Slides output | Policy |
|---|---|---|
| `text` | native `TEXT_BOX` plus text and paragraph styles | required by default |
| `shape` | native rectangle, rounded rectangle, ellipse, or simple arc | native only when fill, border, and radius approximation pass fidelity review |
| `shape text` | native shape plus separately editable native text when padding fidelity needs it | both parts remain editable |
| `line` | native `createLine` before node objects | use thin rectangles only when a rail is more faithful than a connector |
| `image` | native Slides image using a locally rendered PNG asset | pre-render exact crop, mask, SVG, or filter appearance |
| `table` | real native Slides table or editable boxy cell shapes/text | prefer `boxy` when exact DOM cell geometry matters; use `native` when row/column operations matter |
| `chart` | linked Google Sheets chart only in an explicit Sheets workflow; otherwise an isolated canonical chart PNG | a preferred chart may rasterize with a reason; a required chart blocks the default plan |
| `raster` / visual priority | transparent visual underlay | exclude from semantic native coverage |

The underlay must be generated with native candidates hidden. It may span the slide to avoid seams, but its opaque pixels should contain only visual decoration and target-specific fallbacks. Set the page's solid background natively so ordinary background pixels stay transparent. Chromium may encode a fully opaque capture as RGB rather than RGBA; accept that encoding only when the plan records a validated large authored visual-region or explicit auto-text compatibility exception.

Do not place a screenshot of the complete slide behind duplicated native text. Inspect the underlay alpha channel or visual output when a new layout family is introduced.

## Coordinates and Fonts

The local plan uses `box.px` and normalized coordinates from the canonical `1280x720` slide. The default direct-create target is the standard Slides widescreen page, `720x405pt`. To materialize a plan for another live page with the same aspect ratio as the canonical HTML, pass both `--page-width-pt=<width>` and `--page-height-pt=<height>` to the plan exporter. The options are required together; omitting both keeps the default.

After creating the presentation, read its live `pageSize` before content writes:

- if it is `720x405pt`, use the compiled requests
- if the size differs but preserves the canonical HTML aspect ratio, stop before content writes and regenerate with both `--page-width-pt=<width>` and `--page-height-pt=<height>`; the current executor does not rewrite an existing request payload
- if the aspect ratio differs, use an intentional 16:9 target or letterbox design; do not stretch the composition

The default `google-safe` font policy maps common Korean desktop fonts such as Pretendard and Malgun Gothic to `Noto Sans KR`. This improves availability but can change wrapping. Preserve explicit `data-pptx-line` breaks and verify Korean titles and dense body text in fresh thumbnails.

Google Slides does not expose reliable write controls for arbitrary CSS letter spacing, exact text-box padding, or PowerPoint-style shrink-to-fit. Record those approximations and treat visible reflow as a fidelity failure, not as an accepted native-count tradeoff.

## Connector Execution

Use the connected Google Drive/Slides tools; do not add OAuth handling or call the public API from the local Node script.

1. Create a native file with Drive create-file using:

   ```json
   {
     "title": "Presentation title",
     "mime_type": "application/vnd.google-apps.presentation"
   }
   ```

2. Read the new presentation. Confirm presentation ID, title, revision, page size, and the live ID of the bootstrap slide.
3. Send the plan's `createSlide` setup batch. Use the planned stable slide IDs and blank layouts.
4. Re-read the presentation, confirm every planned slide exists, then delete only the original bootstrap slide by its live object ID.
5. Execute one slide at a time and keep batches in plan order:
   - page background and transparent visual underlay
   - lines/connectors
   - shapes and images
   - text and tables
6. For a local `createImage` batch, pass the batch's `image_uris` value at the connector-wrapper level. Keep raw request objects structured and camelCase inside `requests[]`.
7. Use the latest revision in write control when the connector exposes it. On failure or retry, read live object IDs first; never replay all create requests blindly.
8. Re-read each completed slide before advancing. For a large deck, validate a representative title, dense, table, chart/image, and high-risk Korean slide before rolling out the remaining layout families.

Each request object must contain exactly one official Slides request key. The plan QA verifies this, stable-ID uniqueness, create-before-use ordering, page bounds, image sidecars, native coverage, and absence of any PPTX upload/import request.

Count an object as fully native only when every editable requested type is satisfied. For example, a `shape text` object needs both a native shape (or line equivalent) and native text. Record incomplete coverage as `partial-native`; never include it in the required or preferred full-native numerator.

## Chart Decisions

The Slides API cannot create an arbitrary data-editable chart from `data-pptx-chart` JSON. It can place a chart that already exists in Google Sheets.

- Preferred chart: preserve the smallest practical chart region as an isolated canonical PNG and record the capability reason. Keep the title, takeaway, labels outside the chart, and surrounding business text native.
- Required chart: fail the default direct plan. Ask for or infer no permission beyond the task. Continue only if the user explicitly approves a linked Google Sheets chart workflow or changes the chart's editability priority.
- Linked Sheets workflow: create and populate the Sheet, create the Sheet chart, then use `createSheetsChart`. Treat that Sheet as part of the deliverable and verify its link mode and data range.
- Simple primitive chart: use editable Slides shapes/lines/text only when a dedicated renderer reproduces the canonical chart and passes thumbnail fidelity. Do not substitute a generic chart merely to raise native coverage.

An existing Sheets chart may be linked only with a two-part opt-in. Put the source on the canonical chart element:

```html
<div data-deck-native="chart"
     data-deck-slides-spreadsheet-id="SPREADSHEET_ID"
     data-deck-slides-chart-id="42"></div>
```

Also keep a valid canonical `data-pptx-chart` JSON on the element so the HTML/Chromium design and source data remain available for comparison. Then generate with `--allow-linked-sheets-charts=true`. Missing attributes, invalid IDs, invalid canonical chart JSON, `NOT_LINKED_IMAGE`, or an omitted flag fall back or fail according to the object's editability priority. A linked chart is native in Slides, but its data edit surface is Google Sheets; the plan records a structured `editSurface` with the spreadsheet and chart IDs.

## Final Verification

Local plan QA is necessary but not sufficient. Keep `qa.remoteStatus: unverified` until every step below succeeds:

1. Re-read the full presentation from the connector.
2. Confirm title, slide count, page size, slide IDs, and all required planned object IDs.
3. Confirm editable text, shapes, lines, tables, and images exist as their expected Slides element types.
4. Confirm the bootstrap slide and unresolved placeholders are gone.
5. Fetch a fresh LARGE thumbnail for every slide after the final write.
6. Compare thumbnails with the canonical HTML screenshots for missing visual regions, duplicated text, font substitution, Korean rewrap, table growth, image crop, and layer order.
7. Report native coverage, every preferred/required raster exception, and remote verification status separately.

Do not call a presentation complete merely because `batchUpdate` returned successfully. API success without readback and thumbnail review is an unverified write.

## Fallback Route

If the direct connector is unavailable or external writes are blocked, return the validated local plan and assets and state that remote creation remains unverified. Offer a separately QA'd PPTX import only when the user accepts that compatibility route. Never silently switch from direct Slides creation to PPTX upload/import.
