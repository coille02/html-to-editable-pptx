# Model Benchmark Decks

Use this reference when the deck compares outputs from high-capability, low-cost, fast, or specialized models, subagents, prompts, workflows, or tool variants.

## Source Discipline

- Give every model the same source packet, task, output contract, and uncertainty rules.
- Preserve each model's raw output as an appendix or side artifact before synthesizing.
- Do not let later models see earlier model outputs unless the benchmark explicitly measures critique or refinement.
- State retrieval dates, source limits, and any missing data once, then reuse those notes across the deck.
- Keep investment, medical, legal, or other high-stakes model comparisons framed as research/process quality, not as advice.

## Evaluation Rubric

Use criteria that match the user's real decision, not generic "best model" language. Common dimensions:

- Evidence fidelity: uses the given numbers and sources accurately.
- Balance: presents upside, base, downside, and uncertainty.
- Risk identification: names material risks and missing checks.
- Actionability: turns analysis into next decisions or observable triggers.
- Slide-readiness: produces concise claims, tables, chart ideas, and source notes.
- Cost/speed fit: identifies where a cheaper/faster model is sufficient.

Keep scores explainable. A low-cost model can be the best fit for first-pass summaries, extraction, checklists, or variant generation even when a frontier model is better for final synthesis.

## Storyline Pattern

1. Define the shared task and source packet.
2. Show the underlying evidence or benchmark dataset.
3. Compare model outputs on the same rubric.
4. Explain qualitative differences with short examples.
5. Recommend a workflow by use case, such as:
   - high-capability model for final synthesis, risk framing, and nuanced judgment
   - mid-tier model for most production drafts
   - low-cost or fast model for extraction, outline alternatives, QA checklists, and batch variants
6. Close with limitations, next tests, and source/output paths.

## Visual Patterns

- Scorecard table: one row per model, one column per evaluation criterion.
- Use-case matrix: rows are tasks, columns are model tiers, cells show recommended/acceptable/avoid.
- Output-difference cards: quote or paraphrase one concise difference per model.
- Evidence-to-recommendation flow: shared data on the left, model outputs in the center, workflow recommendation on the right.

## QA Notes

- Avoid implying a benchmark proves future real-world performance beyond the tested task.
- Label heuristic scores as heuristic when they are not human-reviewed.
- Show both quality and operating fit; a slower expensive model is not always the recommended choice.
- Keep raw model outputs discoverable so reviewers can audit the synthesis.
