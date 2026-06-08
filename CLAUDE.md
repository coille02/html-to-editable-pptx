# Claude Code Project Notes

This project is a standalone HTML/CSS to PDF/PPTX exporter. It can be used directly by Claude Code without Codex-specific tooling.

Use the project skill at:

```text
.claude/skills/html-to-editable-pptx/SKILL.md
```

For deck creation:

- Read `AGENTS.md` and `skills/html-to-editable-pptx/SKILL.md`.
- Build one HTML deck with fixed `1280x720` `<section data-pptx-slide>` slides.
- Export with `node scripts/export-html-editable-deck.mjs`.
- Prefer `--mode=hybrid --fallback=balanced --preview-safe=true`.
- Keep `--bg-native=hide` unless duplicated text is acceptable.
- Use style profiles in `skills/html-to-editable-pptx/references/style-*.md` by slide role.

Do not require the Visualize skill. This package is the source of truth.

