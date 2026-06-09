---
name: html-to-editable-pptx
description: Create source-grounded fixed-size HTML/CSS slide decks from documents, URLs, notes, data, or ideas, then QA and export them to PDF plus hybrid editable PPTX using this repository's standalone exporter. Also use for existing HTML-to-PDF/PPTX conversion.
---

# HTML to Editable PPTX

This is the Claude Code entry point for the standalone source-to-editable-deck workflow in this repository.

## Load first

Read these files before authoring or exporting:

- `AGENTS.md`
- `skills/html-to-editable-pptx/SKILL.md`

Read front-end workflow references only when needed:

- source analysis: `skills/html-to-editable-pptx/references/source-analysis.md`
- storyline: `skills/html-to-editable-pptx/references/storyline-design.md`
- deck skeleton: `skills/html-to-editable-pptx/references/deck-skeleton.md`
- slide patterns: `skills/html-to-editable-pptx/references/slide-patterns.md`
- QA gates: `skills/html-to-editable-pptx/references/qa-gates.md`
- source notes: `skills/html-to-editable-pptx/references/source-notes.md`

## Workflow

1. Analyze the source material and build an internal evidence map.
2. Design the storyline and slide plan before writing HTML.
3. Create one HTML file containing fixed `1280x720` slides.
4. Keep CSS design in the raster background.
5. Add native overlays only for objects the user should edit.
6. Run QA:

   ```bash
   node scripts/qa-html-deck.mjs path/to/deck.html
   ```

7. Treat `layout.visible-overflow` warnings as text escaping a bounded chip/card, `layout.group-spacing` warnings as card/panel inset problems, `pptx.native-visual-loss` warnings as PPTX preview risks where a text-only native element should be `shape text` or split box/text, `table.header-alignment`/`pptx.table-text-margin` warnings as native table header/body alignment drift, and `pptx.table-rasterized` warnings as lost table editability.

8. Generate and inspect full-render screenshots:

   ```bash
   node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
   ```

9. Export:

   ```bash
   node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
   ```

10. Check `*.hybrid.manifest.json`, PDF, PPTX, and full-render HTML screenshots.

## Conversion rules

- Existing HTML conversion remains supported.
- Default to `hybrid`, not full-native.
- Do not use the Visualize skill.
- Do not manually compute layout from CSS; the exporter uses Chromium DOMRects.
- Keep `--bg-native=hide` by default to avoid duplicated text.
- Use `--table-mode=boxy` when table geometry matters.
- Use `data-pptx-text-mode="lines"` for critical Korean headings and long text.
- Treat `*-hybrid-slides-png` as background-only debug images, not complete final previews.
