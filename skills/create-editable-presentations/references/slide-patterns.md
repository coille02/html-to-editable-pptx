# Slide Patterns

Use these patterns as PPTX-safe structures. Every pattern assumes a fixed `1280x720` slide with a consistent title, takeaway, footer, and source-note system.

## Title

- Layout: large title, subtitle/context, date or audience, optional small proof point.
- Density: low.
- Native: title, subtitle, date/audience.
- Raster: background image, abstract visual, decorative grid.

## Agenda

- Layout: numbered list of 4 to 6 sections with short descriptors.
- Density: low to medium.
- Native: section names, numbers, simple solid number markers, and plain separators.
- Raster: textured, glowing, masked, or otherwise complex decoration.

## Executive Summary

- Layout: 3 to 5 key messages or pillars, each with one evidence line.
- Density: medium.
- Native: heading, key message labels, metric values, simple solid cards, and plain dividers when their Chromium appearance is preserved.
- Raster: complex icons, gradients, glows, blur, and layered decorative panels.

## Key Insight

- Layout: one large claim plus one chart, metric, or evidence block.
- Density: medium.
- Native: claim, metric, callout labels.
- Native: simple solid background panels when fidelity holds.
- Keep semantic charts editable. Rasterize only text-free panel effects.

## Metric / Stat

- Layout: hero metric, comparison value, explanatory note, small context chart.
- Density: low.
- Native: metric value, label, delta, short note.
- Raster: decorative gradients without labels or data.

## Two-column Argument

- Layout: left side claim/evidence, right side implications/actions.
- Density: medium.
- Native: column headers, bullets, action labels, and simple solid panel geometry.
- Raster: complex iconography and panel effects that cannot be reproduced faithfully.

## Chart + Takeaway

- Layout: title and takeaway at top, chart area, side callouts.
- Density: medium.
- Keep title, annotations and labels native. For PowerPoint supply the same data for the visual marks and the editable chart workbook. Missing chart data blocks export.
- When a separate heading already names a chart, omit the chart JSON title. Match colors, axis ranges and label visibility to the HTML. A native chart can silently introduce duplicate titles or default multicolor bars.
- Never plot dollars, percentages or percentage points on a shared scale. Use separate scales or an exact table. For direct Slides follow the chart policy in `google-slides-native.md`.

## Table

- Layout: simple matrix with clear headers and 3 to 6 columns.
- Density: medium to high.
- Native: table when users must edit cells; key labels and title.
- Raster: text-free decoration only. Keep cell values editable.

## Comparison Matrix

- Layout: criteria rows, option columns, summary recommendation.
- Density: medium.
- Native: criteria labels, option names, scores, and simple solid cell fills when fidelity holds.
- Raster: complex fills, icons, gradients, and heatmap styling when exact fidelity matters.

## Timeline

- Layout: horizontal or vertical milestones with date, event, owner, and gate.
- Density: medium.
- Native: dates, milestone labels, owner tags, simple milestone shapes, and plain connector lines.
- Raster: complex paths, textured lines, glows, masks, and background decoration.

## Process Flow

- Layout: 4 to 7 stages with inputs, outputs, and handoffs.
- Density: medium.
- Native: stage names, handoff labels, bottleneck callouts, simple solid process blocks, and plain connectors/arrows.
- Raster: complex arrows, layered shadows, masks, and background system maps.

## Recommendation / Next Steps

- Layout: decision, rationale, action plan, owners, timing.
- Density: medium.
- Native: recommendation statement, owner/action/date table, and a simple solid decision frame.
- Raster: gradient, glow, masked, or layered decorative framing.

## Appendix / Source Slide

- Layout: source list, methodology notes, assumptions, definitions.
- Density: high but readable.
- Native: section headings and source labels.
- Raster: none unless a source screenshot is included.

## Pattern Rules

- Do not pack more than one main chart or table into a normal content slide unless it is a dashboard.
- Give each slide one conclusion and only the supporting details the audience needs.
- If a slide needs more than 130 words, split it or move detail to appendix.
- Make the slide's editable objects match what a user would naturally revise in PowerPoint.
- Treat the HTML/Chromium render as the canonical visual reference. A native substitution must pass fidelity review before it counts as a quality improvement.
- Prefer native output for supported business objects, but rasterize the smallest practical region when a native approximation would visibly damage the design.
- Do not redesign a pattern into simpler or flatter visuals solely to raise native coverage.
