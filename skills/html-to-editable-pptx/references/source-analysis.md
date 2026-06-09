# Source Analysis

Use this reference before authoring slides from source material. The output is an internal evidence map that drives the storyline and slide plan.

## Extraction Pass

Read all available material first. Then extract:

- Thesis: the main message the deck should prove.
- Claims: statements that need support.
- Evidence: source quote, row, metric, event, chart, or observation supporting each claim.
- Metrics: values, units, base period, comparison period, and denominator.
- Entities: organizations, products, teams, customers, competitors, regions, systems.
- Chronology: dates, milestones, releases, incidents, trend periods.
- Stakeholders: decision makers, impacted users, operating teams, investors, customers.
- Risks: blockers, tradeoffs, uncertainty, data quality limits, compliance or operational risk.
- Actions: recommendations, owners, timing, dependencies, next decisions.
- Gaps: facts that are missing, ambiguous, stale, or unsupported.

Keep an internal evidence map with this shape:

```text
claim:
evidence:
source/location:
confidence: high|medium|low
slide use:
notes:
```

## Source Type Rules

URLs:

- Fetch or browse the URL when access is available.
- Capture title, publisher/site, publication date when relevant, and retrieval date if the deck needs citations.
- Prefer primary sources over summaries.
- If access fails, use only user-provided excerpts and mark missing details.

PDFs, reports, and documents:

- Extract executive summary, section headings, tables, charts, footnotes, and appendices.
- Preserve page numbers or section names for source notes.
- Separate author claims from your interpretation.

Pasted notes:

- Treat notes as user-provided source material, not final slide copy.
- Infer structure, remove repetition, and identify open questions.
- Preserve phrases that look like approved messaging.

Meeting transcripts:

- Extract decisions, unresolved questions, owners, dates, objections, and repeated pain points.
- Do not attribute sensitive opinions to named people unless the user asks for speaker attribution.
- Convert rambling discussion into decision-ready claims.

CSV, JSON, and tables:

- Inspect columns, units, time periods, missing values, and outliers.
- Compute only simple, explainable transformations unless the user asks for analysis.
- State formulas or assumptions when deriving rates, deltas, or rankings.

Vague deck requests:

- Infer audience, purpose, and likely narrative arc from the prompt.
- Use general domain knowledge only for framing, not for invented metrics.
- Ask a concise question only when the missing input would make the deck misleading.

Existing HTML decks:

- Treat the HTML as source and artifact.
- Preserve existing slide intent where possible.
- Run QA and export flow even if upstream analysis is abbreviated.

## Grounding Rules

- Use real source material whenever it exists.
- Never fabricate numbers, dates, customer names, quotes, market sizes, or performance claims.
- If a useful claim is unsupported, label it as an assumption or remove it.
- Prefer fewer well-supported claims over a dense deck with weak evidence.
- Keep source notes short on slides; move detailed citations to appendix/source slides when needed.
