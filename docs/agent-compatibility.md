# Agent Compatibility

Editable Presentation Studio uses plain Markdown instructions plus a normal Node.js/Playwright/PptxGenJS runtime. When this repository or its packaged archive is opened as the workspace root, Codex, Claude Code, GitHub Copilot, and other coding agents can run the same canonical workflow.

## Canonical workflow

All integrations ultimately load:

```text
AGENTS.md
skills/create-editable-presentations/SKILL.md
```

The canonical skill defines source analysis, storyline design, fixed-size HTML authoring, PowerPoint/Google Slides target selection, native text/chart requirements, and validation.

## Codex

Codex discovers:

```text
.agents/skills/create-editable-presentations/SKILL.md
skills/create-editable-presentations/agents/openai.yaml
.codex-plugin/plugin.json
```

Invoke it with `$create-editable-presentations` or ask naturally for an editable presentation.

## Claude Code

Claude Code discovers project skills under `.claude/skills/<skill-name>/SKILL.md`. This repository provides:

```text
CLAUDE.md
.claude/skills/create-editable-presentations/SKILL.md
```

Invoke it with:

```text
/create-editable-presentations
```

If the command is not listed, confirm that Claude Code opened this repository as the workspace root and that the new skill directory exists. Claude Code normally detects edits inside an existing `.claude/skills` directory without a restart.

## GitHub Copilot

Copilot receives repository-wide, path-specific, and agent instructions from:

```text
.github/copilot-instructions.md
.github/instructions/create-editable-presentations.instructions.md
AGENTS.md
```

Ask Copilot to use this repository's Editable Presentation Studio workflow. Copilot does not need a special PPTX extension; it runs the same Node scripts through its coding-agent environment.

## Other coding agents

An agent that supports `AGENTS.md` can follow the repository instructions directly. Otherwise, explicitly ask it to read `AGENTS.md` and `skills/create-editable-presentations/SKILL.md`, then run the package-root scripts.

## Runtime requirements

- Node.js compatible with the installed dependencies
- `npm install`
- Playwright Chromium (`npx playwright install chromium` when not already bundled)
- Local filesystem access for HTML, images, PDF, PPTX, manifests, and plan assets

PowerPoint export and local Google Slides plan generation are portable across agents because they use the local runtime. Direct remote Google Slides creation additionally requires that agent environment to expose an authenticated Google Drive/Slides connector. Without it, return the validated plan/assets and keep remote status unverified.

Installing this npm package only under another project's `node_modules` does not automatically register project skills with every agent. For automatic discovery, install the plugin/skill for that agent or copy the corresponding `.agents`, `.claude`, `.github`, and canonical skill entrypoints into the workspace root.

After changing from an older skill name, open a new agent session or reload the workspace so cached skill inventories and slash-command menus refresh.

## Shared validation

```bash
npm run check:agents
npm run qa:demo
npm run qa:matrix-extended
npm run qa:google-slides-matrix
```

The compatibility check verifies the new slug, skill frontmatter, platform entrypoints, Codex UI metadata, package/plugin identity, and absence of the retired slug in active packaged sources.
