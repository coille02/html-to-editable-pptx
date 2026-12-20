# Storyline Design

Design the story before writing HTML. The storyline decides slide order, evidence density, and visual pattern.

## Narrative Arcs

Pyramid principle executive briefing:

- Start with the recommendation or answer.
- Group supporting reasons into 2 to 4 pillars.
- End with decisions, asks, or next steps.

Problem to insight to recommendation:

- Define the problem.
- Show the evidence that changes interpretation.
- Recommend action and implementation path.

Situation to complication to resolution:

- Establish current state.
- Explain what changed or why current path is risky.
- Present the resolution and decision needed.

Market to pain to solution to proof to ask:

- Frame the market or audience.
- Surface the pain.
- Present the solution.
- Prove feasibility or traction.
- Make the ask.

KPI dashboard narrative:

- Lead with overall health.
- Show the handful of metrics that explain the result.
- Highlight variance, drivers, and risks.
- Close with actions.

Timeline / roadmap:

- Start with destination and current state.
- Sequence milestones, dependencies, and gates.
- Clarify owner, timing, and decision points.

Options comparison:

- Define evaluation criteria.
- Compare options on the same dimensions.
- Explain tradeoffs.
- Recommend one option or a phased path.

Process/system explanation:

- Show the system boundary.
- Break the flow into stages.
- Highlight handoffs, bottlenecks, controls, and improvement levers.

## Slide Planning Contract

Before writing HTML, create a compact slide plan:

```text
Slide:
Title:
Takeaway:
Evidence:
Visual pattern:
Editability-required elements:
Editability-preferred elements:
Visual-only elements:
Fidelity-locked elements:
Source notes:
```

Rules:

- Give each slide one clear takeaway. For Korean technical talks, use a short result, action or question and keep the full explanation in speaker notes.
- Put the takeaway in the title or directly under it when possible.
- Choose visuals that make comparison, causality, sequence, or hierarchy easier to see.
- Avoid slide titles that are only topic labels unless the deck is an appendix.
- Put objects a user must revise in `Editability-required`: titles, key claims, metrics, labels, callouts, recommendations, important tables, and chart data.
- Put supported business geometry in `Editability-preferred`: simple solid cards, dividers, connectors, process blocks, and secondary labels that should stay native when fidelity holds.
- Put complex decoration in `Visual-only`: gradients, glows, blur, masks, dense SVG/canvas art, and exact crops.
- List any brand mark, hero composition, precise crop, complex chart styling, or other appearance that cannot be approximated under `Fidelity-locked elements`.
- Do not simplify the visual concept merely to reduce the visual-only list or increase raw native-object count.
- Do not start HTML until the slide plan covers the full arc.

## Common Slide Order

Board update:

1. Title and decision context
2. Executive summary
3. KPI snapshot
4. Main driver or evidence
5. Risk and mitigation
6. Recommendation and asks
7. Appendix/source notes

Research summary:

1. Title and research question
2. Top findings
3. Evidence by theme
4. Implications
5. Recommended actions
6. Method/source appendix

Strategy recommendation:

1. Recommendation upfront
2. Current state
3. Strategic options
4. Evaluation matrix
5. Roadmap
6. Decision and next steps
