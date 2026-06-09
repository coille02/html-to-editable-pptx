# GitHub Copilot Instructions

This repository is a standalone source-to-editable-deck workflow and HTML/CSS slide-to-PDF/PPTX exporter. It does not require the Visualize skill.

When the user asks to create slides, a deck, PDF, or PPTX:

- Read `AGENTS.md` first.
- Use `skills/html-to-editable-pptx/SKILL.md` for the full workflow.
- Use only this package's scripts and references unless the user asks otherwise.
- Analyze provided source material before authoring slides.
- Design a storyline and slide plan with one takeaway per slide.
- Create fixed `1280x720` HTML slides with `<section class="slide" data-pptx-slide>`.
- Preserve CSS visual design through the hybrid raster background.
- Add native PPTX overlays only for editable titles, labels, metrics, callouts, simple shapes, tables, and explicit chart JSON.
- Do not manually calculate layout from CSS. The exporter reads browser DOMRects.
- Run QA before export:

  ```bash
  node scripts/qa-html-deck.mjs path/to/deck.html
  ```

- For real deliverables, generate and inspect full-render screenshots:

  ```bash
  node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
  ```

- Prefer this export command:

  ```bash
  node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
  ```

- Keep `--bg-native=hide` by default to avoid duplicated text.
- Use `--table-mode=boxy` when table alignment matters more than native row/column operations.
- Run `node --check skills/html-to-editable-pptx/scripts/export-html-editable-deck.mjs` after exporter changes.
- Inspect the manifest for warnings, drift, skipped native objects, and table/chart decisions.
- Do not rely on `*-hybrid-slides-png/` alone for visual QA; those are background debug layers with native text hidden.

For style selection, choose from the profile references under `skills/html-to-editable-pptx/references/style-*.md`. Use multiple profiles in one HTML deck by assigning one profile per slide role, while keeping a single deck-wide palette, font stack, footer, and source-note system.
