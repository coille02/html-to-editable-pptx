# Claude Code Project Notes

This project is a standalone source-to-editable-deck workflow and HTML/CSS to PDF/PPTX exporter. It can be used directly by Claude Code without Codex-specific tooling.

Use the project skill at:

```text
.claude/skills/html-to-editable-pptx/SKILL.md
```

For deck creation:

- Read `AGENTS.md` and `skills/html-to-editable-pptx/SKILL.md`.
- Analyze source material and design a storyline before writing HTML.
- Build one HTML deck with fixed `1280x720` `<section data-pptx-slide>` slides.
- Run `node scripts/qa-html-deck.mjs path/to/deck.html`.
- Run `node scripts/qa-html-deck.mjs path/to/deck.html --screenshots=dist/full-render` and inspect the rendered slides.
- Export with `node scripts/export-html-editable-deck.mjs`.
- Prefer `--mode=hybrid --fallback=balanced --preview-safe=true`.
- Keep `--bg-native=hide` unless duplicated text is acceptable.
- Use style profiles in `skills/html-to-editable-pptx/references/style-*.md` by slide role.

Do not require the Visualize skill. This package is the source of truth.
