---
name: html-to-editable-pptx
description: Create fixed-size HTML/CSS slide decks and export them to PDF and hybrid editable PPTX using this repository's standalone exporter. Use when the user asks for slides, PPTX, PowerPoint, PDF, HTML decks, CSS-designed slides, style-profile decks, or HTML-to-PPTX conversion.
---

# HTML to Editable PPTX

This is the Claude Code entry point for the standalone exporter in this repository.

## Load first

Read these files before authoring or exporting:

- `AGENTS.md`
- `skills/html-to-editable-pptx/SKILL.md`

Read a style reference only when it matches the slide role:

- earnings / IR: `skills/html-to-editable-pptx/references/style-earnings-release.md`
- executive summary: `skills/html-to-editable-pptx/references/style-executive-summary.md`
- KPI dashboard: `skills/html-to-editable-pptx/references/style-dashboard.md`
- report summary: `skills/html-to-editable-pptx/references/style-report-summary.md`
- timeline / roadmap: `skills/html-to-editable-pptx/references/style-timeline-roadmap.md`
- process / workflow: `skills/html-to-editable-pptx/references/style-process-flow.md`
- comparison / matrix: `skills/html-to-editable-pptx/references/style-comparison-table.md`
- infographic / one-pager: `skills/html-to-editable-pptx/references/style-infographic-onepager.md`

## Workflow

1. Decide the deck story and assign one style profile per slide role.
2. Create one HTML file containing all slides.
3. Use fixed `1280x720` slide containers.
4. Keep CSS design in the raster background.
5. Add native overlays only for objects the user should edit.
6. Export:

   ```bash
   node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
   ```

7. Check `*.hybrid.manifest.json`, PDF, PPTX, and browser/HTML screenshots.

## Conversion rules

- Default to `hybrid`, not full-native.
- Do not use the Visualize skill.
- Do not manually compute layout from CSS; the exporter uses Chromium DOMRects.
- Keep `--bg-native=hide` by default to avoid duplicated text.
- Use `--table-mode=boxy` when table geometry matters.
- Use `data-pptx-text-mode="lines"` for critical Korean headings and long text.
- Treat `*-hybrid-slides-png` as background-only debug images, not complete final previews.

