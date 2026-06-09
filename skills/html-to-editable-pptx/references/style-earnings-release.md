# Earnings Release Style Profile

Use this profile for quarterly results, IR updates, financial performance summaries, board metric reviews, or equity research-style decks.

## When To Use

- The deck centers on revenue, profit, margin, EPS, guidance, user metrics, or segment performance.
- Numeric editability matters for PowerPoint review cycles.
- PDF visual fidelity and PPTX editing both matter.

## Layout Rules

- Use fixed `1280x720` slides with 56-72px side margins.
- Keep the title area within 80-110px.
- Use 3-4 KPI cards near the top or side; put larger charts/tables below.
- Limit each slide to 1-2 main charts or one dense table.
- Keep table rows at least 38-44px high for PowerPoint text stability.
- Use explicit chart baselines and plot areas; clamp labels and callouts inside chart panels.

## Visual Style

- Use white/light gray surfaces, muted borders, and restrained accent colors.
- Use green for improvement, red for decline/risk, amber for caution.
- Avoid heavy gradients, glow, or decorative finance motifs.
- Use tabular numerals and consistent units.

## Chart Patterns

- Bar charts for annual/quarterly comparison.
- Line charts for trend and stock price context.
- Small multiples for segment performance.
- Tables for period-by-period financial statements or assumptions.
- Use callouts only for turning points, guidance beats/misses, or risk thresholds.

## Native / Raster Guidance

- Make titles, KPI values, units, period labels, and short commentary native text.
- Use `shape text` for value badges and status markers.
- Keep complex chart visuals raster/background-only unless native chart editing is required.
- Use `data-pptx-native="table"` for financial tables that users must edit.

## QA Focus

- Verify every number has a period and unit.
- Check that positive/negative signs are visually and semantically correct.
- Inspect full-render screenshots for chart labels crossing panel boundaries.
- Inspect the manifest for unexpected table/chart fallback.
