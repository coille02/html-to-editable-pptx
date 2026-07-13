---
applyTo: "**/*.{html,css,js,mjs,md,json,yaml,yml}"
---

# Editable Presentation Studio Task Instructions

Use `AGENTS.md` and `skills/create-editable-presentations/SKILL.md` as the source of truth when editing the exporter, authoring slides, or creating PowerPoint/Google Slides deliverables.

## Authoring

- Analyze source material and design the storyline before writing slides.
- Author one fixed `1280x720` HTML/CSS deck with `@page { size: 13.333333in 7.5in; margin: 0; }`.
- Use stable `data-deck-id`, `data-deck-native`, and `data-deck-editability="required|preferred|visual"`; legacy `data-pptx-*` aliases remain supported.
- Preserve every visible user-facing string as native editable text, table text, or chart text in the primary PPTX.
- Require explicit chart JSON for semantic PPTX charts so PowerPoint receives a native chart with embedded editable data.
- Rasterize only the smallest text-free complex visual region when fidelity requires it.

## QA and delivery

```bash
node scripts/qa-html-deck.mjs path/to/deck.html
node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render
```

Primary editable PowerPoint:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json
node scripts/qa-pptx-package.mjs dist/deck.hybrid.pptx
```

Direct native Google Slides plan, with no PPTX import:

```bash
node scripts/export-html-google-slides-plan.mjs path/to/deck.html dist-slides --profile=google-slides-native --theme=light
node scripts/qa-google-slides-plan.mjs dist-slides/deck.google-slides.plan.json
```

Use `preview-fidelity` only for a separate compatibility copy. Remote Slides creation remains unverified until connector readback and fresh thumbnails pass.
