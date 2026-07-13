# Dashboard Style Profile

Use this profile for KPI dashboards, operating reviews, business health views, product metrics, or monitoring decks where the audience needs to scan status quickly.

## When To Use

- The slide needs multiple KPIs, charts, status cards, tables, or variance notes.
- The deck will be reviewed in PowerPoint or Google Slides and key numbers must remain editable.
- The primary value is fast comparison, not decorative storytelling.

## Layout Rules

- Use fixed `1280x720` slides with 48-64px outer margins.
- Keep the top header compact: title, period, optional status chip, and source/date.
- Use a stable grid. Prefer 3-4 KPI cards across the top and 1-2 larger panels below.
- Keep chart panels at least 220px tall after titles, axes, labels, and notes.
- Reserve 12-16px internal padding for dense panels and 16-24px gaps between panels.
- Tune repeated card dimensions to the parent panel. Do not reuse hero-size card min-heights in compact dashboard panels.

## Visual Style

- Use quiet work-focused colors: white or very light gray surfaces, dark text, muted borders.
- Use one primary accent for active/selected metrics, plus restrained green/red/amber for performance state.
- Keep shadows subtle or raster-only. Prefer borders and light tints for panel separation.
- Use tabular numerals for all KPI values.
- Avoid ornamental backgrounds, oversized hero type, and marketing-style card stacks.

## Native / Raster Guidance

- Make titles, KPI labels, KPI values, status chips, table cells, and short variance notes native text.
- Make simple KPI card backgrounds native shapes only when users may edit the card.
- Keep complex charts raster/background-only unless native chart editing is explicitly required.
- If native charts are required, provide `data-pptx-chart` JSON and consider a separate preview-safe export.
- Use `data-pptx-native="table"` with `boxy` mode for dense KPI tables where cell geometry matters.

## QA Focus

- Verify every card and chart stays inside its parent panel in full-render screenshots.
- Check that negative/positive labels do not overlap bars, axes, or panel edges.
- Check dense tables for readable font size and stable column widths.
- Confirm source notes and period labels are not mistaken for data.
