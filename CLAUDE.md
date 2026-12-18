# Claude Code Project Notes

This repository is the standalone Editable Presentation Studio. It runs with ordinary Node.js, Playwright Chromium, and PptxGenJS; Codex-specific tooling is not required.

Invoke the project skill naturally or with:

```text
/create-editable-presentations
```

Claude Code discovers it at `.claude/skills/create-editable-presentations/SKILL.md`. That entrypoint must load `AGENTS.md` and the canonical `skills/create-editable-presentations/SKILL.md` before authoring or exporting.

Target rules:

- Analyze source material and design the storyline before writing canonical fixed `1280x720` HTML/CSS slides.
- For ordinary Korean or English business briefs, use `skills/create-editable-presentations/references/guided-authoring.md` and `scripts/build-brief.mjs`. Pass the original notes via `--source` when available and the requested count via `--expected-slides` to both build and QA. Inspect `--strict` HTML QA screenshots before export.
- Use `powerpoint-editable` for the primary PPTX. Every visible user-facing string must remain editable, every semantic chart must be a native PowerPoint chart with embedded data, and manifest/package QA must pass.
- Create a separate `preview-fidelity` PPTX only for viewer compatibility; never present it as the primary editable output.
- For Google Slides, use `google-slides-native` directly and never import a PPTX. Keep remote status unverified until connector readback and fresh thumbnails pass.
- Keep `--bg-native=hide` for primary PPTX output and preserve only text-free complex decoration in raster regions.
- Use style profiles under `skills/create-editable-presentations/references/style-*.md` by slide role.

Do not require the Visualize skill. If Google connector writes are unavailable, return the validated local plan/assets and disclose that remote creation is unverified.
