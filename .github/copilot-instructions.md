# Editable Presentation Studio — GitHub Copilot Instructions

This repository analyzes source material or ideas, designs presentation storylines, authors canonical fixed-size HTML/CSS slides, and delivers editable PowerPoint or direct native Google Slides. It does not require the Visualize skill.

When the user asks for slides, a presentation, PDF, PPTX, or Google Slides:

- Read `AGENTS.md` and `skills/create-editable-presentations/SKILL.md` first.
- Analyze the source and design a one-takeaway-per-slide storyline before authoring HTML.
- For ordinary Korean or English business briefs, follow `skills/create-editable-presentations/references/guided-authoring.md`. Write the conclusions and evidence in JSON, then run `node scripts/build-brief.mjs brief.json path/to/deck.html --source=notes.txt --expected-slides=4`. Keep the original notes separate. Use custom HTML for required charts, diagrams, branding or other complex visuals.
- Create one fixed `1280x720` HTML deck using `<section class="slide" data-pptx-slide>`.
- Give meaningful objects stable `data-deck-id` values and declare `data-deck-native` plus `data-deck-editability="required|preferred|visual"`.
- Treat the HTML/Chromium render as canonical and never simplify the design merely to raise native coverage.
- Keep every visible user-facing string editable in the primary PPTX. Every semantic PPTX chart must be native and backed by embedded editable data; unsupported text/chart fallback is a blocker.
- Keep complex text-free decoration in the smallest practical raster region.

Verify claims and units against the source, run HTML QA and inspect screenshots. Use the requested slide count in both commands. Omit `--expected-slides` if unspecified and `--source` for an idea without notes. Conversion-only QA can omit `--strict`.

```bash
node scripts/qa-html-deck.mjs path/to/deck.html --strict --expected-slides=4 --screenshots=dist/full-render
```

For the primary editable PowerPoint:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json
node scripts/qa-pptx-package.mjs dist/deck.hybrid.pptx
```

Use `preview-fidelity` only for a separately labeled viewer-compatibility copy. Keep `--bg-native=hide` for the primary deck.

For Google Slides, create a direct native plan without a PPTX intermediate:

```bash
node scripts/export-html-google-slides-plan.mjs path/to/deck.html dist-slides --profile=google-slides-native --theme=light
node scripts/qa-google-slides-plan.mjs dist-slides/deck.google-slides.plan.json
```

Do not claim remote Slides completion from local plan QA. Require connector structure readback and fresh LARGE thumbnails; otherwise return the validated plan/assets as remotely unverified.

Use style profiles under `skills/create-editable-presentations/references/style-*.md`. Do not manually calculate layout from CSS; the exporter reads Chromium DOMRects.
