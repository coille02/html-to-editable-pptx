---
name: create-editable-presentations
description: Create source-grounded editable presentations from documents, URLs, notes, data, transcripts, reports, existing HTML, or ideas. Use when Claude needs to analyze sources, design a storyline, author canonical fixed-size HTML/CSS slides, run fidelity and editability QA, and deliver an editable PowerPoint or directly create native Google Slides.
---

# Editable Presentation Studio

Use this Claude Code entrypoint for the repository's source-or-idea-to-presentation workflow. Existing HTML conversion is supported, but presentation analysis and authoring are the primary use case.

## Load first

Resolve the repository root as `${CLAUDE_SKILL_DIR}/../../..`. Read before authoring or exporting:

- `${CLAUDE_SKILL_DIR}/../../../AGENTS.md`
- `${CLAUDE_SKILL_DIR}/../../../skills/create-editable-presentations/SKILL.md`

Read only the relevant canonical references when needed:

- source analysis: `${CLAUDE_SKILL_DIR}/../../../skills/create-editable-presentations/references/source-analysis.md`
- storyline: `${CLAUDE_SKILL_DIR}/../../../skills/create-editable-presentations/references/storyline-design.md`
- deck skeleton: `${CLAUDE_SKILL_DIR}/../../../skills/create-editable-presentations/references/deck-skeleton.md`
- slide patterns: `${CLAUDE_SKILL_DIR}/../../../skills/create-editable-presentations/references/slide-patterns.md`
- QA gates: `${CLAUDE_SKILL_DIR}/../../../skills/create-editable-presentations/references/qa-gates.md`
- source notes: `${CLAUDE_SKILL_DIR}/../../../skills/create-editable-presentations/references/source-notes.md`
- direct Google Slides: `${CLAUDE_SKILL_DIR}/../../../skills/create-editable-presentations/references/google-slides-native.md`

## Workflow

Run commands from the repository root.

1. Analyze the source or idea and build an evidence map.
2. Design the storyline and a one-takeaway-per-slide plan. For ordinary Korean or English business briefs, follow `skills/create-editable-presentations/references/guided-authoring.md`. Write the conclusions and evidence in JSON, then run `node scripts/build-brief.mjs brief.json path/to/deck.html --source=notes.txt --expected-slides=4`. Keep the original notes separate. Use custom HTML for required charts, diagrams, branding or other complex visuals.
3. Author one canonical fixed `1280x720` HTML/CSS deck.
4. Give meaningful objects stable `data-deck-id` values and declare `data-deck-native` plus `data-deck-editability="required|preferred|visual"`.
5. Verify claims and units against the source, run HTML QA and inspect full-render screenshots. Use the requested slide count in both commands. Omit `--expected-slides` if unspecified and `--source` for an idea without notes. Conversion-only QA can omit `--strict`.

   ```bash
   node scripts/qa-html-deck.mjs path/to/deck.html --strict --expected-slides=4 --screenshots=dist/full-render
   ```

6. Export only the requested target.

   Primary editable PowerPoint:

   ```bash
   node scripts/export-html-editable-deck.mjs path/to/deck.html dist --profile=powerpoint-editable --theme=light
   node scripts/qa-export-manifest.mjs dist/deck.hybrid.manifest.json
   node scripts/qa-pptx-package.mjs dist/deck.hybrid.pptx
   ```

   Direct native Google Slides plan, without a PPTX intermediate:

   ```bash
   node scripts/export-html-google-slides-plan.mjs path/to/deck.html dist-slides --profile=google-slides-native --theme=light
   node scripts/qa-google-slides-plan.mjs dist-slides/deck.google-slides.plan.json
   ```

7. Reconcile target-specific object states and inspect the exported PDF/PPTX or fresh Slides thumbnails.

## Target rules

- Treat Chromium HTML rendering as the canonical visual design and fidelity as a hard gate.
- For the primary PPTX, keep every visible user-facing string editable and every semantic chart native with embedded editable data. Unsupported text/chart fallback is a blocker.
- Preserve complex, text-free decoration in the smallest practical raster region; do not simplify the design merely to raise native count.
- Use `powerpoint-editable` with `preview-safe=false` for the primary deck. Use `preview-fidelity` only for a separately labeled compatibility copy.
- Keep `--bg-native=hide` for the primary PPTX to avoid duplicated text.
- For Google Slides, create the deck directly from `google-slides-native`; never upload or import a PPTX as an intermediate.
- Do not claim remote Slides completion from local plan QA. Require connector readback and fresh LARGE thumbnails; otherwise return the validated plan/assets as remotely unverified.
- Do not require the Visualize skill or manually calculate layout from CSS. The exporter uses Chromium DOMRects.
