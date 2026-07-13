# Comparison Table Style Profile

Use this profile for options analysis, model comparisons, pricing comparisons, vendor selection, before/after analysis, and decision matrices.

## When To Use

- Two to six options must be compared on the same criteria.
- The user needs to see tradeoffs, scores, recommendations, or fit by use case.
- PowerPoint editability of labels, scores, and recommendation markers matters.

## Layout Rules

- Use a real `<table>` for tabular comparisons whenever possible.
- Use `table-layout: fixed` and explicit `<colgroup>` widths.
- Keep 5 or fewer options on one slide; split if more are needed.
- Keep row height at least 44px for editable PowerPoint output.
- Put the recommended option in one clear visual treatment: header tint, border, or badge.
- Put caveats or scoring rules in a compact note band below the table.

## Visual Style

- Use neutral cells and a single accent for the selected/recommended option.
- Use check, warning, dash, or short text labels rather than long prose inside cells.
- Avoid heatmaps with many colors unless the meaning is obvious.
- Keep score scales visible and consistent.

## Native / Raster Guidance

- Use `data-pptx-native="table"` and usually `data-pptx-table-mode="boxy"` when geometry matters.
- Use native table mode for simple editable data tables.
- Use `shape text` for recommendation badges or score pills.
- Keep complex conditional formatting raster-only only if editability is not required.

## QA Focus

- Verify every option is scored on the same criteria.
- Check header/body alignment and cell padding in QA warnings.
- Confirm no cell text wraps into adjacent rows.
- Label heuristic scores as heuristic when they are not human-reviewed.
