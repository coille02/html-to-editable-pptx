# Guided authoring for short business presentations

For automatic creation with new material, use `--design=reference` and let the renderer select a layout. See [layout choices](reference-layouts.md) for optional per-slide overrides on that path. Use the six standard kinds for legacy designs. For a new reference presentation of at least three slides, use a standalone `cover` on slide 1 and put the key finding on slide 2. Count both toward the requested total. Provide the unchanged original for [final evidence checks](fact-review.md), including the native chart data and notes. Keep future goals and actual values separate. Describe each unapproved action as a proposal, including clauses after a comma. Prefer a meaningful short source label to a bare filename.

The main command defaults to `--design=reference --theme=auto` for JSON. The earlier automatic layout engine is available via `--design=adaptive`. It ranks candidate layouts, measures line fit and tries a different candidate if copy cannot fit. To reproduce a prior design, provide its explicit preset. For a mixed narrative or custom slide use [composition planning](composition.md).

Use this path when a small model can express the story as a brief. It works offline, with the project's existing Node and Playwright dependencies. It produces one editable-export-ready HTML deck. Choose custom HTML for charts, illustrations, complex systems, additional brand templates or other unsupported requests.

For new Korean technical presentations, use concise Korean phrases (개조식) throughout titles, body copy, tables, charts and diagrams. Keep conditions and units visible. Use short questions for training when useful. Put detailed explanations in speaker notes. Honor the user's wording and conversion-only requests. The `note` field appears on screen. Use it for a new implication or a limitation.

## Write one JSON object

Read the original. Lock the requested count. Use short topic titles in the reader's language. Prefer 2–4 words within 14 nonspace characters in Korean or up to six words in English. Keep the conclusion visible in the body, chart or note. Use a distinct label for context or timing. Keep the source units.

**For an approval or decision meeting, write the first and last slides before the middle.**

1. The opening title states both the action and its boundary. If one scope should proceed while another waits, name both. Use the focal value for a different fact that helps the decision. Do not repeat that value in the title. Give the strongest supporting evidence and the main downside in the body.
2. End with an explicit request in the final title. Say what to approve, defer or choose. Use the rows for scope, success criterion and open dependencies. A target already proposed is a success criterion, never a new decision to set the number. Distinguish proposals from approved action.
3. In the middle, prefer a three-column table for paired measurements (metric / before / after), with units in every numeric cell. Use metrics for separate tradeoffs, including a short qualitative status for untested areas. The note explains a consequence or limitation. Do not restate the rows.
4. Read only the opening and closing titles. Could a chair call the right vote? If not, rewrite them. Read each title, focal value, row and note in turn. Replace repetitions with missing evidence or a useful implication. Never add material just to fill a layout.

Name the project in the opening label or headline. Keep the closing note for a useful distinction, such as the current value against the proposed target. A resource increase alone does not establish a financial cost. For a performance update, distinguish changes in counts from changes in rates. Keep the survey population and the comparison period alongside each finding. Label options under consideration as proposals.

```json
{
  "lang": "ko",
  "source": "운영 검토 메모",
  "slides": [
    {
      "kind": "lead", "label": "인프라 운영",
      "title": "인프라 최적화 계획 승인 요청",
      "value": "90일", "caption": "제안한 실행 기간",
      "body": "클라우드 비용 증가로 매출총이익률 3%p 하락\n예산과 절감 목표액 미정"
    }
  ]
}
```

This is a format example. Replace **all** example facts. `lang` is `ko` or `en`. Use a real, concise source locator. A slide may override `source`. Every slide needs **kind, label, title**. The label names the section. The title advances the argument. Add exactly the fields for its kind.

| kind | Additional fields | Layout |
|---|---|---|
| `cover` | Only the common label and title, with its own notes | Standalone first page in `create-presentation.mjs --design=reference` |
| `lead` | `value` short focal number or term, `caption` describing it, `body` giving context | Opening proposal with a focal value |
| `metrics` | `items` of 2–3 triples `[label, value, detail]` and `note` | Independent values, each with context |
| `table` | `rows` with one header row and 2–5 data rows, 2–5 equal-length columns, plus `note` | Compare on matched criteria with explicit units |
| `architecture` | `items` of exactly 3 pairs `[topic, detail]` and `note` | A common root with two distinct branches |
| `steps` | `items` of exactly 3 triples `[period, action, detail]` and `note` | Only for a real sequence |
| `actions` | `items` of 2–4 pairs `[topic, detail]` and `note` | Risks and tradeoffs, or decision and next actions |

Use `architecture` only when both branches share the same root. Put the root first, then its two branches. Keep the same source, scope and status as the original. All four legacy presets and the adaptive mode support this layout. Use `steps` for a sequence and custom HTML for larger networks.

```json
{
  "kind": "architecture",
  "label": "문의 분류",
  "title": "문의 유형별 담당 팀 배정",
  "items": [
    ["문의 접수", "접수 담당자의 문의 유형 확인"],
    ["기술 지원팀", "로그인 오류 처리"],
    ["배송 지원팀", "배송 지연 확인"]
  ],
  "note": "문의 유형 불명확 시 접수 담당자가 고객에게 재확인"
}
```

**For two observed periods or a before/after comparison**, use a table with `"compare": true` when the same population and units are comparable. Supply the earlier observation first, then the later one. Never use it for targets, different groups, unverified figures or unrelated columns.

Names such as `Plan B` and `Target group` can identify the same cohort over time. A goal such as `전년 목표` still requires a plain table. Check the direction of change against the original wording. An explicit transition such as `from 120 to 100` determines order even if a value recurs. If both directions appear or the source just lists the numbers, verify the order yourself.

```json
{ "kind": "table", "compare": true,
  "rows": [["Metric", "Before", "After"], ["Requests", "400", "500"], ["Error rate", "2%", "1.5%"]] }
```

Include the usual label, title and note. Use 2–3 data rows with nonnegative numbers. Supported suffixes include %, 명, 개, 건, 회, 초, 분, 시간, 원, ms, s, h, MB, GB and TB. The builder adds a labeled calculation column with signed differences and relative changes rounded to one decimal where meaningful. Percentages use percentage points. Only this table's headline may cite its computed changes. Use original observations in the cells. For other comparisons leave out `compare`.

Use strings for all text and table cells, including numbers. `items` and `rows` are arrays of arrays. One example of a pair is `["예산", "승인 한도 미정"]`. For a comparison use a header such as `["지표", "기존", "변경 후"]`. Use a concise implication for `note`. Keep all fields concise. Avoid repeating the title as a note. Never fill a required slot with a made-up fact. Choose another layout if the source is sparse.

## Edit the content first

- Aim for a headline of one or two lines. Keep values short, usually under 8 characters. Use one thought per cell. For Korean technical slides, use one or two short phrases for the body. Do not insert HTML.
- A `lead` allows at most three title lines, four body lines and two caption lines. Name the project in the label. Keep the proposal short, such as “서울권 시범 연장과 전국 확대 보류 제안”. Put the duration in the focal value and the reasons in the body.
- Keep the closing request explicit, such as “시범 연장 승인과 확대 보류 요청”. Label action rows “승인 요청” or “보류 요청”. Reserve “승인 완료” and “보류 결정” for decisions the source confirms.
- Preserve the requested count including sources. Verify each value's subject, unit, period and comparator. For example, a lower rate after a pilot is an observation. Expansion to untested services is a proposal. Keep them distinct.
- For any action you add, mark it explicitly as a new suggestion. If an investigation is only a suggestion, use “조사 여부 검토 제안” or omit it. Distinguish “not stated in the source” from “undecided.” Make the comparison period visible outside the footer.
- Keep signs and units exactly as supplied. If the source says `3%p 하락`, preserve the unit and the direction. At the start of a source line, `- 10%` is a Markdown bullet and `-10%` or `- -10%` indicates a negative value. Cite the calculation and independently confirm derived figures before adding them to a separate verified evidence file. Never edit the original to pass validation.
- Do not force a cover, a timeline or a final slide full of filler. Use different compositions where the argument changes. Preserve facts that would change a decision.

Keep comparison bounds visible. Write `0.2% 이하` or `≤0.2%` for an upper limit. A shortened target such as `목표 0.2%` prompts review. A reported outcome needs its own evidence. Use explicitly stated years for quarter comparisons. A quarter can inherit a single, unambiguous reporting year. Preserve negative levels and check that the verb agrees with the endpoints, including `-5%에서 -3%로 상승` and `fell from 42s to 17s`.

Prefer the original “다음 분기” for a pending plan. If you spell out the next quarter, keep its review or pending status in the same field. Never use a future plan as evidence of observed results.

## Build and check

Save the draft as `brief.json`. Pass the original plain text or Markdown separately. Replace 4 with the actual requested total.

Choose a presentation style with the command line. Keep it out of the JSON. Use charcoal for numerical reviews, yellow for a visual pitch, training for operations, or classic for the earlier navy and mint design. Two short matched observations per metric can be displayed as two independent sets of bars in yellow. Three metrics, zero values, extreme ratios or long labels call for a table. Preserve the unit next to every observation. In a diagram the first item is the common root. Keep consequences in the root detail when they apply to both branches.

Create a separate JSON array of presenter notes. Each slide has one object with a full explanation in `talk` and an array of source names or URLs in `sources`. Run from a working copy where dependencies are installed. The output directory must be new.

```bash
node scripts/create-presentation.mjs brief.json result --source=notes.txt --notes=notes.json --expected-slides=4 --design=kakaopay-yellow
```

The editable file is `result/deck.hybrid.pptx`. For a revision add `--baseline=previous.pptx`. Inspect the HTML screenshots and complete the [design review](design-review.md) on the final PPTX. To diagnose a brief before export, run the two commands below.

```bash
node scripts/build-brief.mjs brief.json deck.html --source=notes.txt --expected-slides=4
node scripts/qa-html-deck.mjs deck.html --strict --expected-slides=4 --screenshots=dist/full-render
```

For PDF, CSV or a transcript, supply a faithful text extract with the original units. For idea-only work save the user’s stated objectives in the source file and avoid unsourced figures. The builder treats Korean year–month pairs, ISO dates and supported ranges as complete periods. It distinguishes `3%포인트` from `3%` and checks explicit change directions and before/after pairs. Verify which metric each number belongs to, especially when values recur or the time order is implicit.

Read every `[review]` message even when the build succeeds. Each points to a field that may repeat a headline number, imply a monetary cost or present a proposed action as settled. Check the source, revise only if warranted, and rebuild. These messages are suggestions. Silence does not validate the story.

On failure fix the field named in the error. If a column is a target or forecast, keep its label and omit `compare`. Shorten prose, simplify a header or change the layout while retaining essential evidence. Do not shrink the type, hide overflow, invent an input, or skip a failing check. Inspect all screenshots. Use the main skill's requested export and verification branch.

For a complete worked example, compare the [fictional source](../assets/kakaopay/meeting.txt) with the four-slide [charcoal brief](../assets/kakaopay/pilot.charcoal.json) and [yellow brief](../assets/kakaopay/pilot.architecture.json). The [two v5 references](../assets/kakaopay/README.md) use this material with authored layouts. To reproduce those slides, use the corresponding example command. A guided brief can yield a different design. Use the new source for any new content.

## Repair a single field

When a trusted repair program is available, add `--repair-command=PATH --repaired-brief=dist/revised.json` to the build command. Use new output paths. The program receives the failing slide and field as JSON on stdin. It returns one JSON string. The builder checks the entire draft again after each change and stops after three calls. It sends the original notes only with `--repair-include-source`. Use that flag only when authorized. Check the revised field and all warnings against the original. If the error concerns the full structure or multiple ambiguous cells, edit the JSON directly.

The training brief illustrates the guided input schema. The v5 training slides use authored layouts and a separate story. For an operations lesson, compare the [Ceph example](../assets/ceph-ops/README.md), [brief](../assets/ceph-ops/brief.json) and [speaker notes](../assets/ceph-ops/notes.json). Look at how a two-branch diagram separates possible causes and how the handoff records what remains unknown. Adapt the sequence to the evidence in the current request.
