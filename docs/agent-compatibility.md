# Agent Compatibility

This package can be used by Codex, GitHub Copilot, Claude Code, and other coding agents because the runtime is a normal Node/Playwright exporter and the source-to-deck workflow is plain Markdown.

## Codex

Codex uses:

```text
skills/html-to-editable-pptx/SKILL.md
```

The package also includes `.codex-plugin/plugin.json` for local Codex plugin packaging.

Suggested prompt:

```text
Use the html-to-editable-pptx workflow. Analyze this source, design a storyline, create a fixed-size HTML deck, run QA, export PDF and hybrid PPTX, then inspect the manifest.
```

## GitHub Copilot

Copilot uses repository custom instructions:

```text
.github/copilot-instructions.md
.github/instructions/html-to-editable-pptx.instructions.md
AGENTS.md
```

Suggested prompt:

```text
Use this repository's source-to-editable-PPTX workflow. Create one HTML deck, run QA, export PDF and hybrid PPTX, then inspect the manifest for warnings.
```

## Claude Code

Claude Code uses project memory and project skills:

```text
CLAUDE.md
.claude/skills/html-to-editable-pptx/SKILL.md
```

Suggested prompt:

```text
/html-to-editable-pptx
Turn these operating notes into a 6-slide board brief, run QA, then export PDF and hybrid PPTX.
```

If the slash skill is not shown, ask Claude Code to read `.claude/skills/html-to-editable-pptx/SKILL.md` and follow it.

## Shared commands

Run QA:

```bash
node scripts/qa-html-deck.mjs path/to/deck.html
```

Export:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --theme=light
```

For table-heavy slides:

```bash
node scripts/export-html-editable-deck.mjs path/to/deck.html dist --mode=hybrid --fallback=balanced --preview-safe=true --table-mode=boxy --theme=light
```

## Notes

- The exporter requires `npm install` and Playwright Chromium.
- The Visualize skill is not required.
- Hybrid PPTX output is partially editable: the CSS background is rasterized, and annotated objects are native PowerPoint overlays.
- The background debug PNGs intentionally hide native overlays; use PDF/PPTX/browser screenshots for complete visual QA.
