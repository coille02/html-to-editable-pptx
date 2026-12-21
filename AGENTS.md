# Agent Instructions

This repository contains a standalone source/idea-to-presentation workflow and HTML/CSS presentation exporter. Its primary job is to analyze material, design a storyline, author a polished presentation in canonical HTML/CSS, and deliver either a visually faithful editable PowerPoint or a directly created native Google Slides deck. Existing HTML conversion is a secondary compatibility workflow.

## v6.3 PowerPoint path

From the repository root run `npm run pptx -- brief.json dist-run --source=source.txt --notes=notes.json --design=reference` for new structured PowerPoint decks. Review the resulting source report and actual PowerPoint render. The [Korean trial guide](docs/quality/PPTX-v6.3-Prompts.ko.md) separates authoring, local rendering, and evaluation. Do not check in credentials or model outputs.

## Core workflow

1. Analyze source material before authoring slides.
2. Design a storyline and slide plan with one takeaway per slide. For ordinary Korean or English business briefs, follow `skills/create-editable-presentations/references/guided-authoring.md`. Write the conclusions and evidence in JSON, then run `node scripts/build-brief.mjs brief.json path/to/deck.html --source=notes.txt --expected-slides=4`. Keep the original notes separate. Use custom HTML for required charts, diagrams, branding or other complex visuals.
3. Author one self-contained HTML deck with fixed `1280x720` slides:

   ```html
   <section class="slide" data-pptx-slide aria-label="Slide title">...</section>
   ```

4. Treat the HTML/CSS deck and Chromium render as the canonical visual design.
5. Give meaningful objects stable `data-deck-id` values; classify them with `data-deck-editability="required|preferred|visual"` and request native types with `data-deck-native`. Legacy `data-pptx-*` aliases remain supported.
6. Make supported business objects native by default, but rasterize the smallest practical region when native output would fail the fidelity gate. Never simplify the design solely to raise native count.
7. Check each claim, unit, comparison and decision against the source. Keep observations, targets and proposals distinct.
8. For new decks, use strict QA even if a launcher shows the shorter compatibility command. Inspect each full-render screenshot. Use the requested slide count in both commands. Omit `--expected-slides` if unspecified and `--source` for an idea without notes. Conversion-only QA can omit `--strict`.

   ```bash
   node scripts/qa-html-deck.mjs path/to/deck.html --strict --expected-slides=4 --screenshots=dist/full-render
   ```

9. Export the requested primary editable deliverable with the package-root wrapper.

   PowerPoint:

   ```bash
   node scripts/export-html-editable-deck.mjs path/to/deck.html dist --profile=powerpoint-editable --theme=light
   node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json
   node scripts/qa-pptx-package.mjs dist/deck.hybrid.pptx
   ```

   Direct Google Slides plan, with no PPTX intermediate:

   ```bash
   node scripts/export-html-google-slides-plan.mjs path/to/deck.html dist-slides --profile=google-slides-native --theme=light
   node scripts/qa-google-slides-plan.mjs dist-slides/deck.google-slides.plan.json
   ```

   The default plan is materialized for `720x405pt`. To target another live 16:9 page, pass both `--page-width-pt=<width>` and `--page-height-pt=<height>`; neither option may be supplied alone, and the pair must preserve the canonical HTML aspect ratio.

   Execute the validated plan through the connected Drive/Slides tools, then verify connector readback and fresh LARGE thumbnails for every slide. Local plan QA is not remote completion.

## Front-end workflow references

Use these references as needed:

- `skills/create-editable-presentations/references/guided-authoring.md`
- `skills/create-editable-presentations/references/source-analysis.md`
- `skills/create-editable-presentations/references/storyline-design.md`
- `skills/create-editable-presentations/references/deck-skeleton.md`
- `skills/create-editable-presentations/references/slide-patterns.md`
- `skills/create-editable-presentations/references/qa-gates.md`
- `skills/create-editable-presentations/references/source-notes.md`
- `skills/create-editable-presentations/references/google-slides-native.md`

## Default PPTX policy

- Use the `powerpoint-editable` profile for the primary deck; it uses hybrid output with `preview-safe=false`.
- Create a separate `preview-fidelity` copy with `preview-safe=true` only when web-viewer compatibility is needed.
- Treat visual fidelity to the canonical Chromium render as a hard gate, then maximize semantic native coverage.
- Treat every visible user-facing text string as required native content. `qa-html-deck` must reject visible DOM/SVG text outside a native text, table, or chart object, and manifest QA must report 100% native text-character coverage. Raster regions may contain decoration, but no readable text.
- Emit every semantic chart in the primary PPTX as a native PowerPoint chart backed by editable chart data. Missing or unsupported chart data is a blocker; never silently substitute a raster chart in the primary editable deck.
- Treat `--fallback=editable` as diagnostic unless the exported PPTX render passes that fidelity gate; 100% native coverage alone is not acceptance.
- Keep `--bg-native=hide` unless the user explicitly accepts duplicated raster/native text.
- Use `--table-mode=boxy` when table geometry matters more than PowerPoint row/column editing.
- Use `--mode=image` for visual QA or exact preview fidelity.

## Default Google Slides policy

- When the requested deliverable is Google Slides, use `google-slides-native` and create the native presentation directly; do not create/upload/import a PPTX as an intermediate.
- Keep the canonical HTML/Chromium render as the fidelity reference. Use the visual underlay only for CSS-only decoration and recorded target exceptions; low transparency must have an explicit authored visual-region or auto-text compatibility exception.
- Require the underlay DOM capture audit to account for every native candidate with zero visibility violations.
- Permit `createSheetsChart` only with explicit source attributes plus `--allow-linked-sheets-charts=true`; disclose that chart data is edited in Google Sheets.
- Read the live Slides page size before writes. Plans default to `720x405pt`; if the live size differs, stop and regenerate with both `--page-width-pt=<width>` and `--page-height-pt=<height>`. The pair is required together and must preserve the canonical HTML aspect ratio; never pretend existing requests were rescaled.
- Make required text and supported business geometry native. A preferred chart may use a recorded visual fallback; a required chart blocks unless the user explicitly authorizes a linked Google Sheets chart workflow.
- Use `--table-mode=boxy` for exact cell geometry and `--table-mode=native` when row/column operations are more important, then verify the real thumbnail.
- Keep planned and remote states separate. Claim success only after connector structure readback and fresh LARGE thumbnail QA.
- If connector writes are unavailable or blocked, return the validated plan/assets and state that remote creation is unverified. Never silently switch to PPTX import.

## What to make native

- Required native: titles, key text, metric values, labels, callouts, recommendations, and important tables. Chart data is natively editable in PowerPoint or in an explicitly authorized linked-Google-Sheets workflow; otherwise a required direct-Slides chart is a blocker.
- Preferred native when fidelity holds: solid cards, simple shapes, dividers, connectors, process blocks, images, and secondary labels.
- Raster by exception: gradients, glows, blur, masks, complex SVG/canvas, precise image crops, dense charts, and fidelity-locked decoration.
- For long headings or Korean text, use `data-pptx-text-mode="lines"` and explicit `data-pptx-line` wrappers.

## Style profiles

Before creating a deck, choose slide profiles from:

- `skills/create-editable-presentations/references/style-earnings-release.md`
- `skills/create-editable-presentations/references/style-executive-summary.md`
- `skills/create-editable-presentations/references/style-dashboard.md`
- `skills/create-editable-presentations/references/style-report-summary.md`
- `skills/create-editable-presentations/references/style-timeline-roadmap.md`
- `skills/create-editable-presentations/references/style-process-flow.md`
- `skills/create-editable-presentations/references/style-comparison-table.md`
- `skills/create-editable-presentations/references/style-infographic-onepager.md`

Use one HTML deck with multiple `<section data-pptx-slide>` slides for real deliverables. Each slide may use a different profile, but the deck must share one typography, palette, footer, and source-note system.

## Validation

Deck-only creation or edits:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --strict --screenshots=dist/full-render
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json
node scripts/qa-pptx-package.mjs dist/deck.hybrid.pptx
```

Direct Google Slides deck creation:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --strict --screenshots=dist-slides/full-render
node scripts/export-html-google-slides-plan.mjs path/to/deck.html dist-slides --profile=google-slides-native --theme=light
node scripts/qa-google-slides-plan.mjs dist-slides/deck.google-slides.plan.json
```

After remote execution, re-read the deck and every high-risk slide and inspect fresh LARGE thumbnails for all slides.

Skill, reference, README, or example changes:

```bash
node --check skills/create-editable-presentations/scripts/export-html-editable-deck.mjs
node --check skills/create-editable-presentations/scripts/qa-html-deck.mjs
node --check skills/create-editable-presentations/scripts/qa-pptx-package.mjs
node --check skills/create-editable-presentations/scripts/export-html-google-slides-plan.mjs
node --check skills/create-editable-presentations/scripts/qa-google-slides-plan.mjs
npm run qa:demo
```

Exporter, QA script, table/chart conversion, or package script changes:

```bash
node --check skills/create-editable-presentations/scripts/export-html-editable-deck.mjs
node --check skills/create-editable-presentations/scripts/qa-html-deck.mjs
node --check skills/create-editable-presentations/scripts/export-html-google-slides-plan.mjs
node --check skills/create-editable-presentations/scripts/qa-google-slides-plan.mjs
npm run qa:demo
npm run qa:matrix-extended
npm run qa:google-slides-matrix
node scripts/qa-html-deck.mjs examples/source-to-board-brief.html --screenshots=dist/full-render
npm run export:hybrid
node scripts/qa-pptx-package.mjs dist/korean-hybrid-demo.hybrid.pptx
npm run export:image
npm run export:native
```

Agent compatibility changes:

```bash
npm run check:agents
```

Inspect:

- `*.pdf`
- `*.hybrid.pptx`
- `*.hybrid.manifest.json`
- full-render HTML screenshots
- `*-hybrid-slides-png/`
- `*.google-slides.plan.json`
- `*-google-slides-assets/`

The `*-hybrid-slides-png` files are background-only images with native elements hidden. They may look sparse by design; use the final PDF/PPTX or a browser screenshot of the HTML for complete visual review.

The Google Slides `*-background.png` assets are RGB/RGBA visual underlays with planned native objects hidden. They should normally be mostly transparent; low transparency requires an explicit recorded exception. Black areas in some local viewers may represent transparency. Judge the completed direct deck only from fresh Slides thumbnails plus connector structure readback.
