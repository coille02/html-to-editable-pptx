# Editable Presentation Studio

End-to-end presentation skill: analyze source material or an idea, design a storyline, author polished fixed-size HTML/CSS slides, QA them, then deliver a visually faithful editable PowerPoint or create a native Google Slides deck directly.

`create-editable-presentations` can start from documents, URLs, reports, pasted notes, meeting transcripts, CSV/JSON/table data, or a vague deck request. Existing HTML conversion is supported as a secondary compatibility workflow.

The HTML/CSS deck and its Chromium render are the canonical visual design. Fidelity to that reference is a hard gate for both targets; within it, supported business objects are recreated natively by default and complex decoration is rasterized only by exception.

This package is standalone. It does not require the Visualize skill.

## v6.9 · Automatic slide design

With `--design=reference --edition=studio`, omit `--style` to let the manuscript guide the design. Studio distinguishes measurements, questions and concept explanations. It also sets longer procedures, comparison tables, three-part evidence and review slides in editable layouts. A short line ending in an isolated word can trigger a full-width explanation. An explicit style keeps the existing art direction.

Read `storyboard.json` for the chosen treatment and reading order. For pages above their copy budget, `diversity.json` lists the excess character count and, where possible, the remaining space for an on-screen note. Keep numbers, conditions and scope visible. Preserve the original manuscript for paired comparisons. Review any separately shortened copy with its speaker notes.

The public checkout contains eight reference decks and the sources and PDFs for twelve additional fictional examples. Generate their editable files locally with the gallery rebuild commands. The yellow log-pilot PowerPoint file is the archived v6.4 baseline. Rebuild its current version from HTML using the [example instructions](skills/create-editable-presentations/assets/kakaopay/README.md).

For a single deck, choose `--audience=executive`, `--audience=engineer` or `--audience=conference`. The [gallery sources](skills/create-editable-presentations/assets/collection68/README.md) include examples of each direction. Use `--edition=classic` for the earlier composition.

On automatic warm pages, [diagram colors](skills/create-editable-presentations/references/reference-layouts.md#역할색) identify repeated destinations, returning owners, management and storage checks, and routing conditions. The layout, labels, and native shapes stay editable. The Visualize light palette also applies to automatically laid-out body slides in the reference design. Comparison bars use lavender and blue. Pale surfaces keep the text in focus. The palette changes only colors. Explicit layouts, custom HTML, artwork and covers keep their authored colors.

Use Node 24, npm 10+, local Chromium, Korean fonts, Python 3 with PyMuPDF and LibreOffice. Set `CHROME_PATH` if necessary. Use the full repository checkout for the following example. Outputs stay in a fresh directory.

```sh
npm ci --ignore-scripts
case_dir=skills/create-editable-presentations/assets/server-patch
npm run pptx -- "$case_dir/brief.json" dist-patch --source="$case_dir/source.txt" --notes="$case_dir/notes.json" --facts="$case_dir/ledger.json" --design=reference --expected-slides=4
```

Open `dist-patch/preview.html` for all pages and `dist-patch/build-info.json` for version and image origins. Open `dist-patch/deck.hybrid.pptx` and review `facts-report.json`, `storyboard.json` and the rendered pages in `visual-review/`. This example uses a fictional pilot. The [eight complete reference decks](skills/create-editable-presentations/assets/README.md) include [60 slides in one PDF](skills/create-editable-presentations/assets/Reference-Decks-v6.pdf), editable PPTX, source HTML, storyboards, notes and previews. Select examples with the [page index](skills/create-editable-presentations/assets/pages.md) and [27 layout choices](skills/create-editable-presentations/references/reference-layouts.md). The separate server-patch exercise is for evaluation. Only use trusted self-contained HTML with the HTML export commands.

- [Model benchmark](skills/create-editable-presentations/references/benchmark.md) · [Saved-response replay](skills/create-editable-presentations/references/replay.md)
- For technical briefings, see [Snap performance measurements](skills/create-editable-presentations/assets/snap-gke/README.md), [AWS metric definitions](skills/create-editable-presentations/assets/aws-context/README.md) and the [GPT-Live demonstration](skills/create-editable-presentations/assets/gpt-live/README.md).
- [Examples and local rebuilding](skills/create-editable-presentations/assets/README.md)

For the offline bundle with all eight decks, run `npm run pptx:offline -- private-kit --with-references --cache="$(npm config get cache)"` with a populated npm cache. On an approved machine, enter the new kit and run `node scripts/preflight.mjs --install --smoke` before adding any other files. The smaller bundle without that flag contains the renderer but no examples.

- [Offline preparation](skills/create-editable-presentations/references/offline.md) · [Model runner](skills/create-editable-presentations/references/internal-llm.md)
- [Final evidence checks](skills/create-editable-presentations/references/fact-review.md) · [Visual review](skills/create-editable-presentations/references/design-review.md)

Run `npm run test:studio` for the studio tests or `npm test` for the full repository suite. The runner contacts a model only with an explicit base URL. Keep model outputs in ignored `private-runs/` directories. For a standalone installation including the environment check, run `npm ci --ignore-scripts` inside `skills/create-editable-presentations`.

## How it works

1. Provide source material or a deck request.
2. The skill analyzes the source and extracts the message, claims, evidence, metrics, risks, and open questions.
3. The skill designs a storyline and slide plan.
4. The skill authors presentation-quality fixed `1280x720` HTML/CSS slides.
5. It classifies objects as editability `required`, `preferred`, or `visual` and assigns stable IDs.
6. It runs content, visual, fidelity, editability, and export QA gates.
7. It delivers the requested target: editable PowerPoint, direct native Google Slides, or both as separate outputs.

## Outputs

- Source-grounded single-file HTML deck
- PDF rendered by Chromium print mode
- Hybrid editable PPTX
- Image-only PPTX for visual QA
- Native-only PPTX for editability-first experiments
- Manifest JSON reconciling authored intent, resolved decisions, and emitted PPTX objects
- Direct Google Slides build-plan JSON with ordered `batchUpdate` requests
- Transparent Slides visual-underlay PNGs and native-image assets
- A remotely created native Google Slides deck after connector readback and thumbnail QA

## Fidelity first, then editability

PowerPoint and Google Slides cannot reproduce every modern CSS effect exactly. Each target resolver therefore keeps complex gradients, glows, blur, masks, exact crops, and dense visual art rasterized while recreating text, metrics, solid cards, simple shapes, dividers, connectors, process blocks, tables, and images natively when fidelity holds.

For the primary editable PowerPoint, readable text is never an allowed raster exception: all visible DOM/SVG text must be covered by a native text, table, or chart object, and manifest QA defaults to 100% native text-character coverage. Every semantic chart must also emit as a native PowerPoint chart with embedded editable data; unsupported or incomplete chart specs fail QA instead of silently becoming chart images.

Do not simplify or flatten the presentation merely to raise the raw native count. Raster fallback should cover the smallest practical visual region, and every required or preferred fallback should be visible in the manifest.

The exporters do not manually calculate CSS layout. They open the HTML in Chromium, read `getBoundingClientRect()` for each `[data-deck-native]` or legacy `[data-pptx-native]` element, subtract the slide rect, and normalize the result to the selected presentation page.

## Install

```bash
npm install
npx playwright install chromium
```

To use an installed Chromium or Chrome instead, set `CHROME_PATH` to its executable. The brief builder, HTML checks and both exporters share this setting. Leave it unset to use Playwright's browser.

For higher-resolution PNGs, pass `--device-scale-factor=2` or `--device-scale-factor=3` to HTML QA or either exporter. The default is `1`. A 1280×720 slide produces a 3840×2160 PNG at 3× while retaining the original slide size and object coordinates. Slides plan QA checks the PNG dimensions against the recorded scale and assumes 1× for legacy plans.

## Guided authoring for shorter prompts

For ordinary Korean and English business decks, give the model the original material, audience, exact count if specified, and the [guided authoring reference](skills/create-editable-presentations/references/guided-authoring.md). The model writes a short JSON brief. The builder handles comparison tables, action lists, metrics, timelines, line breaks, editable object IDs and source footers. Use custom HTML for bespoke visuals, charts, diagrams or brand requirements.

Example request for a smaller model

> 첨부한 운영 메모를 바탕으로 기술 임원용 4장 발표를 만들어 줘. 첫 장과 마지막 장에서 무엇을 승인하고 어디까지 보류할지 분명히 해 줘. 현재 수치와 목표, 확인하지 못한 범위를 구분해 줘. JSON 초안으로 HTML을 만들고 원문 대조와 화면 검사를 거쳐 편집 가능한 PPTX로 내보내 줘.

Run a complete source-to-HTML example from the project root.

```bash
node scripts/build-brief.mjs examples/source-to-board-brief.brief.json dist/board.html --source=examples/source-to-board-brief.md --expected-slides=6
node scripts/qa-html-deck.mjs dist/board.html --strict --expected-slides=6 --screenshots=dist/full-render
npm run test:quality
```

The builder checks for unsupported numeric tokens, including changed signs, units and ranges. With `compare: true` it calculates changes for matched observations. For a target or forecast, keep the label and omit `compare`. Review the field-specific `[review]` suggestions for repeated numbers, costs and proposed actions. These checks cannot verify that a number belongs to the right group or that a recommendation follows from the source. Compare important claims with the original and inspect the rendered result. [Review the before-and-after examples](docs/quality/README.md).

### Repair a failed field

The default build stays offline. To ask a configured model to repair a failed text field, see [field repair and visual review](docs/quality/verification.md). The CLI retries at most three times, checks the entire brief after each replacement and keeps the input file intact. Verify the revised wording against the source.

### Review the rendered PowerPoint

Render the exported PPTX in the target application. Keep the numbered PNGs separate from the full HTML screenshots. Run the command below and open the resulting file locally.

```bash
node scripts/qa-visual-review.mjs dist/full-render dist/powerpoint-png dist/review.html --renderer=PowerPoint --expected-slides=6
```

Every slide starts unreviewed. Inspect the images, record a decision for each slide and download the review before closing the page. Use `--renderer=LibreOffice` for an independent LibreOffice render.

## Test the exporters

Run `npm test` from the repository root to check agent compatibility, regression tests, HTML QA, the editable PPTX matrix and the local Google Slides plan matrix. The tests use temporary output directories and do not write to Google Drive.

The focused tests cover image loading, CLI options, request batches, table alignment, Korean text layout and PNG transparency.

```bash
node --test scripts/export-regression.test.mjs scripts/qa-google-slides-png.test.mjs
```

## Source-first example

The example below starts from source material, not from an already-authored HTML deck:

```text
examples/source-to-board-brief.md
examples/source-to-board-brief.brief.json
examples/source-to-board-brief.html
```

Run QA:

```bash
npm run qa:demo
```

Export:

```bash
node scripts/export-html-editable-deck.mjs examples/source-to-board-brief.html dist-source-board --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist-source-board/source-to-board-brief.hybrid.manifest.json
node scripts/qa-pptx-package.mjs dist-source-board/source-to-board-brief.hybrid.pptx --require-text-audit
```

## Direct native Google Slides

Direct Slides creation does not use a PPTX intermediate. Generate and validate a connector-ready plan from the canonical HTML:

```bash
node scripts/qa-html-deck.mjs examples/korean-ai-work-transformation-90d.html --screenshots=dist-google-slides-native/full-render
node scripts/export-html-google-slides-plan.mjs examples/korean-ai-work-transformation-90d.html dist-google-slides-native --profile=google-slides-native --theme=light
node scripts/qa-google-slides-plan.mjs dist-google-slides-native/korean-ai-work-transformation-90d.google-slides.plan.json
```

When executed through the connected Drive/Slides tools, the plan creates a blank native Slides file, reads its live page size, creates stable slide/object IDs, and applies ordered Slides `batchUpdate` requests. Native text, shapes, lines, tables/cells, and images sit above a mostly transparent visual underlay containing only CSS-only decoration and recorded fidelity fallbacks.

Plans default to the standard widescreen `720x405pt` page. If the live page differs, regenerate with both `--page-width-pt=<width>` and `--page-height-pt=<height>` before content writes. The options are required together and must preserve the canonical HTML aspect ratio; omitting both keeps the `720x405pt` default.

The local plan's `qa.remoteStatus` remains `unverified` until connector execution, presentation and slide readback, and fresh LARGE thumbnail comparison for every slide all succeed. If external writes are unavailable, return the plan and assets without claiming that a remote deck exists.

A preferred chart can use a recorded isolated-raster fallback. A required data-editable chart fails closed unless the user explicitly authorizes a linked Google Sheets chart workflow. Linked charts require source attributes plus `--allow-linked-sheets-charts=true`, and their data remains editable in Google Sheets; the tool never imports a PPTX chart just to raise native coverage.

## Extended generation matrix

This package is fundamentally a source/idea-to-presentation authoring and export workflow, not a generic HTML conversion utility. The extended matrix exercises presentation structure, editability intent, fidelity policy, and export behavior across ten authored fixture decks and eleven PPTX outputs.

The integrated run checks HTML contracts, manifest reconciliation, PPTX package integrity, and targeted OOXML structure. Rendered-slide visual QA remains a separate required review for text overlap, clipping, and final composition.

```bash
npm run qa:matrix-extended
npm run qa:google-slides-matrix
```

The direct-Slides matrix covers twelve cases across eleven authored fixtures: Korean line breaks, mixed scripts, z-order, native and boxy merged tables, required-chart blocking, preferred-chart/table splitting, data-URI images, SVG fallback, automatic text discovery, and both authorized and denied linked-Sheets chart paths.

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

## PowerPoint export commands

Run the Korean demo:

```bash
npm run export:hybrid
```

For new deliverables, the primary policy is `--profile=powerpoint-editable`, which uses hybrid output with `preview-safe=false` so eligible native charts and tables are retained.

Expected outputs:

```text
dist/korean-hybrid-demo.pdf
dist/korean-hybrid-demo.hybrid.pptx
dist/korean-hybrid-demo.hybrid.manifest.json
dist/korean-hybrid-demo-hybrid-slides-png/
```

Export your own deck:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json
```

Useful variants:

```bash
# Separate browser/web-viewer compatibility copy; not the primary editable deck
node scripts/export-html-editable-deck.mjs deck.html dist-preview --profile=preview-fidelity --theme=light

# Static image-only PPTX, highest visual fidelity
node scripts/export-html-editable-deck.mjs deck.html dist --mode=image --theme=light

# Native-only PPTX, more editable but less visually faithful
node scripts/export-html-editable-deck.mjs deck.html dist --mode=native --theme=light

# Table geometry priority
node scripts/export-html-editable-deck.mjs deck.html dist --profile=powerpoint-editable --table-mode=boxy --theme=light

# Keep native objects visible in the raster background, useful only for broken previewers
node scripts/export-html-editable-deck.mjs deck.html dist-preview --profile=preview-fidelity --bg-native=keep --theme=light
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

Tune repeated-card spacing sensitivity with `--min-container-inset=16`. Mark intentional dense layouts with `data-qa-spacing-ok="true"` and intentional visible text escape with `data-qa-visible-overflow-ok="true"`. Fix `pptx.native-visual-loss` by using `data-deck-native="shape text"` for small chips, badges, number pills, and heatmap cells, or by splitting the box and native text into separate elements.

Fix `layout.child-overflow` by resizing the parent panel, reducing local card dimensions, or moving the child group back inside the panel. Fix `layout.svg-overflow` by keeping SVG coordinates inside the viewBox. Fix `layout.chart-label` by clamping labels and markers to the visible chart panel.

Fix `table.header-alignment` or `pptx.table-text-margin` by matching `th`/`td` alignment and padding, adding stable `<colgroup>` widths, or setting `data-pptx-cell-margin-pt` on `boxy` tables. Fix `pptx.table-rasterized` with `data-deck-native="table"`; add `data-pptx-preview-native="true"` when a simple native table must stay editable under `--preview-safe=true`.

After a PowerPoint export, inspect:

- generated PDF
- generated PPTX
- `*.hybrid.manifest.json`, including `authored`, `resolved`, and `emitted` states
- full-render HTML screenshots or browser-rendered HTML for text overlap and composition

Run manifest and PPTX package QA after every primary editable export:

```bash
node scripts/qa-export-manifest.mjs path/to/deck.hybrid.manifest.json
node scripts/qa-pptx-package.mjs path/to/deck.hybrid.pptx --require-text-audit
```

An editable table owns its cell text in both formats. Marking a cell or its inner span as native text does not add a second text box. Slides plan QA flags a text box that repeats a cell's full text with its center inside that cell. Repeated values in separate cells are valid.

Keep the matching manifest beside the PowerPoint file. Package QA compares the saved text with the Chromium snapshot by object and by table position, including gaps left by empty cells. A hidden title, a changed numeric boundary such as `B2 5%` becoming `B 25%`, or a value moving from goal to actual fails the check. Re-export older decks to capture cell positions. With `--require-text-audit` a missing snapshot also fails. Omit this flag for structural checks on legacy files without a snapshot.

Package QA follows every native chart through its slide relationship and `externalData` link, then opens the embedded XLSX to require a real workbook and worksheet. A chart-looking object without that editable data chain fails.

Missing emitted output for a `required` ID is a blocker. A `preferred` fallback must have a fidelity or capability reason. Manifest QA also defaults to `--min-native-text=1` and `--require-native-charts=true`; use weaker values only for an explicitly labeled diagnostic or preview copy, never for the primary editable PPTX.

The `*-hybrid-slides-png/` images are background debug layers with native objects hidden. They can look sparse by design and should not be the only visual QA surface.

After a direct Google Slides plan, validate `*.google-slides.plan.json`, inspect every RGB/RGBA underlay and isolated raster asset, and keep remote status unverified. A low-transparency underlay must name its authored visual-region or explicit auto-text compatibility exception. After connector execution, re-read the presentation and slides and compare fresh LARGE thumbnails against the canonical HTML screenshots before claiming completion.

## Native authoring policy

For new decks, use `data-deck-id`, `data-deck-native`, and `data-deck-editability="required|preferred|visual"`. Existing `data-pptx-*` attributes remain supported as legacy aliases or target-specific tuning hints.

Make required native what users must change:

- titles
- metric values
- labels
- callouts
- important tables users must edit
- chart objects with explicit data users must edit in PowerPoint, or explicitly authorized linked-Google-Sheets charts for direct Slides; an arbitrary required direct-Slides chart otherwise blocks

Prefer native output, when fidelity holds, for solid cards, simple shapes, dividers, connectors, process blocks, images, and secondary labels.

Keep complex or fidelity-locked visual style in the smallest practical raster region:

- gradients
- glows
- blur
- masks
- complex SVG
- precise image crops
- dense charts
- decorative panels

## Skill references

The canonical skill implementation lives at:

```text
skills/create-editable-presentations/SKILL.md
```

Codex discovers the lightweight repository entrypoint at `.agents/skills/create-editable-presentations/SKILL.md`; that wrapper loads the canonical skill above and the repository instructions rather than duplicating the full workflow.

The source-to-deck workflow is split into references:

- `source-analysis.md`
- `storyline-design.md`
- `deck-skeleton.md`
- `slide-patterns.md`
- `qa-gates.md`
- `source-notes.md`
- `google-slides-native.md`

Style profiles remain available under `skills/create-editable-presentations/references/style-*.md`.

## Agent compatibility

This repository includes instruction files for multiple coding agents:

```text
AGENTS.md
.agents/skills/create-editable-presentations/SKILL.md
.github/copilot-instructions.md
.github/instructions/create-editable-presentations.instructions.md
CLAUDE.md
.claude/skills/create-editable-presentations/SKILL.md
docs/agent-compatibility.md
```

- Codex: invoke `$create-editable-presentations`; `.agents/skills/create-editable-presentations/SKILL.md` loads the canonical skill.
- GitHub Copilot: use `.github` instructions plus `AGENTS.md` and the same package-root scripts.
- Claude Code: invoke `/create-editable-presentations`; `CLAUDE.md` and `.claude/skills/create-editable-presentations/SKILL.md` load the canonical skill.
- Other coding agents: read `AGENTS.md` and `skills/create-editable-presentations/SKILL.md` directly.

Opening this repository or packaged archive as the workspace root enables automatic project-level discovery. Installing it only under another project's `node_modules` does not automatically register the skill with every agent; copy/install the relevant agent entrypoint or plugin in that environment. Remote Google Slides execution also requires an authenticated Drive/Slides connector, while local PPTX and Slides-plan generation need only Node.js, dependencies, and Playwright Chromium.

After upgrading from the retired skill name, start a new agent task or reload the workspace so any cached skill inventory uses `$create-editable-presentations` or `/create-editable-presentations`.

Check that the compatibility files still exist:

```bash
npm run check:agents
```

## Validation

Deck-only creation or edits:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json
node scripts/qa-pptx-package.mjs dist/deck.hybrid.pptx --require-text-audit
```

Direct Google Slides creation:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist-slides/full-render
node scripts/export-html-google-slides-plan.mjs path/to/deck.html dist-slides --profile=google-slides-native --theme=light
node scripts/qa-google-slides-plan.mjs dist-slides/deck.google-slides.plan.json
```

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

## License

MIT
