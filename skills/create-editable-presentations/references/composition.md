# Choose a direction and a composition

Anchor the deck in the audience's task. For each genuine choice, compare alternatives on clarity from the back row, fidelity to the evidence, editing effort and the transition from the previous slide. Prefer an uncomplicated layout when it wins. A different color alone leaves the composition unchanged.

## Direction

Use these as starting points. A supplied brand sets color and typography across any direction. For example, keep KakaoPay yellow and charcoal across diagrams and charts. Reserve saturated color for an entry point, an active path or a decision. On wider-use decks choose a palette that fits the subject.

| Audience situation | Direction | Form and pacing |
|---|---|---|
| Technical conference | conference | Art-directed opening, one claim per technical exhibit, decisive recap |
| Architecture review | engineering | System boundaries, actual paths, failure and recovery at the same scale |
| Incident and operations training | operations | Commands, stop conditions, evidence for the handoff |
| Trend or research talk | editorial | A clear thesis, supporting examples and a restrained grid |
| Data story | analytical | Measured values, comparison bases and a testable implication |
| Keynote | keynote | Dominant type or image and one qualifying sentence |
| Product demo | product | Real interface crops, action and observed result |
| Executive review | executive | Decision, exposure and approval conditions in reading order |
| Investment proposal | proposal | Alternatives, deployment phases, cost basis and remaining risk |
| Short status report | briefing | Scope, result and exception, with compact follow-up actions |

Blend directions by chapter if the audience's task changes. A different, explicitly named direction is valid. Select purpose and audience first, then decide the slide intent and primary evidence. A conference deck can include a decision and a native table. Keep the brand and labels consistent.

The [v5 example index](../assets/README.md) pairs each example with its story, notes, preview and editable source. Use the two log pilot stories to compare an analytical and executive reading of the same facts.

## Plan mixed presentations

Create a story file. Set lang to ko or en. Write an audience question and the reason for the choice for each page, grounded in the source. Use a full outline with a known slide count. Supply a direction to override the proposal from slide intents and clues in the audience and purpose. Review the suggested direction and alternatives against the audience and purpose.

```json
{
  "lang":"ko", "audience":"네트워크 운영팀", "purpose":"전환 전 점검 항목 결정",
  "slides":[
    {"intent":"routing","question":"요청은 어디에서 갈라지나?",
     "evidence":["branches"],"reason":"두 경로에 공통인 승인 지점과 분기 조건을 함께 표시"},
    {"intent":"decision","question":"무엇을 먼저 검증할까?",
     "evidence":["two-states"],"reason":"즉시 검증할 작업과 외부 승인 후 작업을 분리"}
  ]
}
```

```sh
node scripts/plan-story.mjs story.json > storyboard.json
node scripts/create-presentation.mjs authored.html result --source=source.txt --plan=storyboard.json --notes=notes.json --expected-slides=2
```

Review the plan before the second command. Include the unchanged source and use the [final evidence checks](fact-review.md). Only for conversion of an existing deck without an independent source, replace `--source` with `--conversion-only` and record that source verification was skipped. Add `--baseline=previous.pptx` on revisions. Keep the approved plan and the authored source in sync. Provide `notes.json` as an array of objects with non-empty `talk` and a list of `sources` in presentation order.

### Select by meaning

For an on-call exercise, use `symptom` for the observed impact, `investigation` for the first checks, `boundary` for stop and resume conditions (`stop-go`), then `handoff` for the time, action, owner and next check (`handoff-log`). Use a decision table for diagnosis when exact values establish the distinction.


- Use `opening` with `artwork` for an original visual or use type. Use `thesis` for an editorial introduction. Use `focus` when a single number needs its condition. Use `walkthrough` with `capture` for a real annotated screenshot.
- Choose `routing` with `branches` for a decision point, `sequence` with `actors` for exchanged messages, `pipeline` with `parallel` for independent paths, `resilience` with `replicas` for replication and failover, and `topology` for system boundaries. Preserve direction. Keep the operational action distinct from the mechanism.
- Choose `benchmark` with `common-scale` for like-for-like values. Use `trend` with `ordered-series`, `distribution` with `bins`, and `correlation` with `paired-observations`. Use `exact-values` to favor a table for precise lookup when available. Choose `cost` with `basis` for charge components. Use `impact` with `two-metrics` to keep separate maxima separate.
- Use `availability` for a status matrix, `comparison` for two options, `rollout` for phases, `incident` for before and after, `diagnosis` for a decision tree, or `decision` with `two-states` for an immediate and a conditional action.
- Add custom compositions with `"options":["region-map","region-register"]`. Give a useful name and verify every prerequisite (e.g. geographic accuracy). Set `layout` explicitly to a listed candidate when choosing a different alternative. A `comparisonGroup` shared by adjacent pages records intentional repetition. The planner checks declared prerequisites. Verify the actual data and chosen geometry visually.

## Author and validate

### Topic artwork

Leave out decorative art unless the user asks for it. When requested, start with the local image plan and inspect the selection. Use a separate generator only if a new visual is needed and authorized. The prompt is a draft. Treat titles as data, remove internal details, and never send private source text, names or unpublished data to an external service without authorization. Anchor the subject to the topic. For a cloud keynote use an object or physical metaphor. For a chip explanation distinguish the components without implying a real die layout. Avoid fabricated screenshots or product claims. Keep type, values, arrows, source lines and labels outside the picture. Label a conceptual rendering in the note or caption.

Ask for a square image with one focal point and clear margins. Match the slide palette, light direction and materials. Generate only the images that improve comprehension. Inspect each output for stray lettering, invented details or missing components. Use an approved local photo if accuracy matters. Save selected PNG or JPEG files by page, with no symlinks. Set `--art=DIR` in the reference build. A native picture shares the page with editable text. Verify the rendered crop and readability. Retain stronger alternatives when the art distracts.

For bespoke full-bleed compositions, keep the artistic freedom of the authored HTML workflow. Place key subjects outside a clear, high-contrast text area. Use a native image when it needs to be moved separately.

### Authored HTML

Write one self-contained static HTML document with embedded CSS and data URI artwork. Use only trusted source that you authored. Use the exporter markup in [the proposal source](../assets/ceph-proposal/Ceph-Proposal-Yellow.html). Keep one 1280 × 720 `section[data-pptx-slide]` for each planned page and set `data-layout` to its chosen name. Give each object a unique `data-deck-id`, `data-deck-native` of text, shape, image, table or chart, and `data-deck-editability="required"`. Use native thin line shapes for connectors. Use the chart markup of the worked example for an embedded workbook. Place useful sources next to evidence or in notes.

Check the original numbers and their meaning manually for custom HTML. Compare the native export to the HTML and notes. Run [the visual review](design-review.md) for every deck. View the filmstrip, then inspect at full size. A good stack of individual pages may still feel repetitive. Inspect whether titles, page structure and graphical emphasis vary for a reason. Preserve the simpler version when a new visual sacrifices a key qualification.
