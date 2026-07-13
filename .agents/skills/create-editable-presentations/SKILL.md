---
name: create-editable-presentations
description: Create source-grounded editable presentations from documents, URLs, notes, data, transcripts, reports, existing HTML, or ideas. Use when Codex needs to analyze sources, design a storyline, author canonical fixed-size HTML/CSS slides, run fidelity and editability QA, and deliver an editable PowerPoint or directly create native Google Slides.
---

# Editable Presentation Studio

This is the Codex entry point for the standalone source/idea-to-editable-presentation workflow in this repository. It creates the presentation in HTML/CSS before export; it is not merely an HTML converter.

## Load first

Read these files before authoring or exporting:

- `../../../AGENTS.md`
- `../../../skills/create-editable-presentations/SKILL.md`

Read front-end workflow references only when needed:

- source analysis: `../../../skills/create-editable-presentations/references/source-analysis.md`
- storyline: `../../../skills/create-editable-presentations/references/storyline-design.md`
- deck skeleton: `../../../skills/create-editable-presentations/references/deck-skeleton.md`
- slide patterns: `../../../skills/create-editable-presentations/references/slide-patterns.md`
- QA gates: `../../../skills/create-editable-presentations/references/qa-gates.md`
- source notes: `../../../skills/create-editable-presentations/references/source-notes.md`
- direct Google Slides: `../../../skills/create-editable-presentations/references/google-slides-native.md`

## Workflow

Run all commands below from the repository root.

1. Analyze the source material and build an internal evidence map.
2. Design the storyline and slide plan before writing HTML.
3. Create one presentation-quality HTML file containing fixed `1280x720` slides; its Chromium render is the canonical visual design.
4. Plan editability-required, editability-preferred, visual-only, and fidelity-locked elements.
5. Use stable `data-deck-id`, `data-deck-native`, and `data-deck-editability="required|preferred|visual"` annotations. Legacy `data-pptx-*` aliases remain supported.
6. Make supported business objects native by default, but rasterize the smallest practical region when native output would fail the fidelity gate. Do not simplify the design merely to raise native count.
7. Run QA:

   ```bash
   node scripts/qa-html-deck.mjs path/to/deck.html
   ```

8. Treat `layout.visible-overflow` warnings as text escaping a bounded chip/card, `layout.group-spacing` warnings as card/panel inset problems, `pptx.native-visual-loss` warnings as PPTX preview risks where a text-only native element should be `shape text` or split box/text, `table.header-alignment`/`pptx.table-text-margin` warnings as native table header/body alignment drift, and `pptx.table-rasterized` warnings as lost table editability.

9. Generate and inspect full-render screenshots:

   ```bash
   node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
   ```

10. Deliver the requested target from the same canonical HTML.

   PowerPoint:

   ```bash
   node scripts/export-html-editable-deck.mjs path/to/deck.html dist --profile=powerpoint-editable --theme=light
   node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json
   node scripts/qa-pptx-package.mjs dist/deck.hybrid.pptx
   ```

   Direct native Google Slides, with no PPTX intermediate:

   ```bash
   node scripts/export-html-google-slides-plan.mjs path/to/deck.html dist-slides --profile=google-slides-native --theme=light
   node scripts/qa-google-slides-plan.mjs dist-slides/deck.google-slides.plan.json
   ```

   For direct Slides, read `google-slides-native.md`, execute the validated plan through the connected Drive/Slides tools, then re-read the deck and inspect fresh LARGE thumbnails for every slide. Keep local `planned` and remote `verified` states separate.

11. Check target-specific states and visual outputs. For PowerPoint, reconcile `authored`, `resolved`, and `emitted`. For direct Slides, reconcile `authored`, `planned`, and connector-verified remote objects. Create a separate `preview-fidelity` PPTX only when an import/preview compatibility copy is explicitly needed.

## Conversion rules

- Existing HTML conversion remains supported.
- Default to the `powerpoint-editable` profile (`preview-safe=false`); use `preview-fidelity` (`preview-safe=true`) only for a separate compatibility copy.
- For the primary PPTX, every visible user-facing string must be covered by native text, table, or chart output, and manifest QA must remain at 100% native text-character coverage. Raster regions must not contain readable text.
- Every semantic PPTX chart must emit as a native PowerPoint chart with editable data. Treat a missing/unsupported chart spec or raster chart fallback as a blocker instead of silently accepting it.
- When Google Slides is the requested deliverable, use `google-slides-native`; do not create, upload, import, or convert a PPTX as an intermediate.
- Direct Slides uses an RGB/RGBA visual underlay for CSS-only decoration and recorded fallbacks, with native text, shapes, lines, tables/cells, and images above it. Low transparency requires an explicit recorded exception, and `partial-native` never counts as full-native coverage.
- The underlay DOM capture audit must account for every native candidate with zero visibility violations. Linked Sheets charts require valid canonical chart JSON, explicit source attributes, and `--allow-linked-sheets-charts=true`; their structured data edit surface is Google Sheets.
- A preferred chart may use a recorded visual fallback. A required chart blocks unless the user explicitly authorizes a linked Google Sheets chart workflow.
- Do not claim a direct Slides deck exists or is verified from local plan QA; require connector readback and fresh LARGE thumbnails.
- Treat `--fallback=editable` as diagnostic unless the exported PPTX render still passes the canonical fidelity gate; native coverage alone is not acceptance.
- Do not use the Visualize skill.
- Do not manually compute layout from CSS; the exporter uses Chromium DOMRects.
- Keep `--bg-native=hide` by default to avoid duplicated text.
- Use `--table-mode=boxy` when table geometry matters.
- Use `data-pptx-text-mode="lines"` for critical Korean headings and long text.
- Treat `*-hybrid-slides-png` as background-only debug images, not complete final previews.
