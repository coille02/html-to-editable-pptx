# Applying Visualize to editable slides

Follow any supplied brand template and preserve existing HTML on conversion. For new presentations, choose the layout from the evidence. Use the same typography, margins, source position and accent color throughout the deck.

## Slide composition

Use [composition planning](composition.md) to choose a direction. The table covers the compact brief path. Extend the composition when the source calls for another visual relationship.

Give each slide one takeaway. Put the takeaway in the title, use one dominant visual and keep the qualifier next to the evidence. A change in the question can justify a change in composition. Fit the requested slide count without adding a cover or filler.

| Audience question | Guided layout | PowerPoint treatment |
|---|---|---|
| What is proposed? | `lead` | Pair an action with one large value, its unit and a short caption. Keep that value out of the title. |
| What changed? | `table` | Align the same metrics in native cells or separate the units in paired bar charts. Use `compare` only for like-for-like observations. Distinguish percentages from percentage points. |
| What are the tradeoffs? | `metrics` | Label each figure and its baseline. Preserve the measurement period and scope. |
| How does the system branch? | `architecture` | For a simple split, place the common source above or beside the two paths. For multiple sites, use the topology below. Keep labels and lines editable. |
| What happens when? | `steps` | Use a sequence for ordered phases and a shared calendar for overlapping work. Keep dates with actions. |
| What needs a decision? | `actions` | Emphasize the request. Separate scope, conditions and open issues. Mark proposals explicitly. |

## Korean technical presentations

한국어 기술 발표의 기본 문체는 짧은 개조식이다. 예제의 시각적 구성을 활용하되 문구는 새 자료에 맞춰 쓴다. 사용자가 지정한 문체와 인용 원문을 우선한다.

- 제목은 핵심 결과나 주제 한 줄로 쓴다. 부제는 범위, 조건, 판단 근거를 보탤 때만 한 줄로 둔다. 청중에게 선택을 묻는 장에는 짧은 질문도 가능하다.
- 본문은 항목마다 대상과 동작을 한 가지씩 담고, 같은 목록은 끝맺음을 맞춘다. ‘장애 발생 시 담당자에게 알림을 전송합니다’를 ‘담당자에게 장애 알림’처럼 바꾼다. 어미만 잘라 내거나 모든 항목에 ‘함’을 붙이지 않는다.
- 차트 제목에는 측정 대상과 단위를 담고 핵심 비교는 슬라이드 제목이나 주석 한 곳에만 제시한다. 예를 들어 ‘월별 장애 건수’와 ‘복구 시간 중앙값(분)’처럼 쓴다. 표의 행과 열, 도식의 역할과 화살표도 짧게 적는다.
- 축약할 때 주체, 시점, 부정, 조건, 단위, 비교 기준을 보존한다. ‘승인 후 담당자 실행’과 ‘승인 후 자동 실행’을 구분하고 계획·실측·예시를 표시한다. 중요한 예외는 화면에 남긴다.
- 원인, 배경, 사례 해설은 발표자 노트에서 문장으로 설명한다. 발표 화면의 제목, 부제, 본문, 표, 차트와 도식에 ‘합니다’, ‘입니다’, ‘됩니다’, ‘습니다’ 등 문장형 어미나 불필요한 마침표가 남았는지 검토한다. 인사말, 인용문, 고정 문구, 수치의 소수점과 제품명은 일괄 치환하지 않는다.
- 같은 장의 제목, 부제, 본문, 도식 설명을 연달아 읽고 의미가 겹치면 하나만 남긴다. 부제를 지워도 뜻이 같다면 생략한다. 교육용 질문에는 아래의 근거나 점검 항목으로 답한다.
- 목적에 따라 표와 차트, 절차와 분기, 운영 사례를 선택한다. 색상은 같은 역할에 일관되게 쓰고, 강조색을 핵심 수치나 판단 지점에 집중한다.

## Korean copy review

For a new Korean deck, run the check on its brief, then on the final PowerPoint. Run from this folder, replacing the example paths. The PPTX reader uses the Node package `jszip`. If it is missing, use a writable working copy and install it there with `npm install --no-save --ignore-scripts jszip@3.10.1`. The JSON reader has no package dependencies.

```bash
node scripts/qa-korean-copy.mjs brief.json
node scripts/qa-korean-copy.mjs deck.pptx --json
```

Review `copy.sentence` for narrative endings, `copy.period` for terminal punctuation and `copy.duplicate` for repeated phrases within one slide. Check slides with no extractable text visually. Keep necessary qualifications, direct quotations and intentional repetition. Compare the title, subtitle and body by meaning as well. Matching text alone cannot detect paraphrases. A visible brief `note` belongs on the slide. Speaker notes are separate and may use full sentences. These checks give advice without rewriting the source or failing a valid deck.

## Infrastructure proposals

Read the [Ceph proposal preview](../assets/ceph-proposal/preview.png) alongside the [editable proposal](../assets/ceph-proposal/Ceph-Proposal-Yellow-v2.pptx). Use the following pages as layout references, adapting their order and count to the new material.

- Slides 1, 2 and 12. Use a full yellow opening and close for the yellow proposal style. Set the decision and budget on the first content slide. Omit the thank-you slide when a decision or next action makes a stronger ending.
- Slides 3–5. Compare alternatives side by side on the same criteria. Show separate and shared systems spatially. Place test conditions next to the results.
- Slides 6–7. Distinguish measurements from capacity estimates. Place independent sites side by side and separate management roles from the data path. Connect only components that actually exchange traffic. Keep node labels, roles and connectors editable.
- Slides 8–10. Pair migration steps with an editable investment chart. Distinguish the price baseline from the hardware reuse savings. Reconcile the purchase table with the proposed amount. State the cost period and warranty assumptions.
- Slide 11. Align milestones and a monthly schedule so concurrent activities occupy the same month column. Confirm that the last month and final row are visible in the rendered PPTX.

When reconstructing a deck, compare rendered slides against the supplied reference. Check that topology, comparison baselines, evidence and timing relationships remain visible. Use the current source for all facts and clear inherited notes and embedded chart workbooks of sample content.

## Typography and color

Design for a fixed 1280 × 720 canvas. In the guided layout the side margins are 68 px, standard headings 45 px, body text typically 22–25 px and sources 15 px. Keep units with their values, avoid splitting Korean terms and shorten copy before reducing type. Use position, size and labels alongside color. Use dark text over yellow and reserve yellow text for dark backgrounds.

Use #FFDD00 to direct attention. For the [charcoal proposal](../assets/kakaopay/KakaoPay-Log-Pilot.png), place the proposal on the left and use the open center of the light trail for the extension period. Use a white table for exact comparisons, emphasize the latest observation and highlight the calculated change column. A dark diagram can show the common input and the two paths. Put the consequence in the title. Give a short approval request a yellow area beside the target, deferral and open items. In this example the yellow area covers about 30% of the closing slide. Adapt that proportion to the message. A long request needs room to breathe in a wider layout. Review the rhythm across the deck using the [rendered comparison](design-review.md).

For a [yellow decision brief](../assets/kakaopay/KakaoPay-Log-Pilot-Yellow.png), balance the time period on the cover with a short statement of measured benefits and tradeoffs. Use two editable column charts on white, one workbook and scale per unit. Put the measured value and next target on the same line beneath the charts. For a vertical fork, put the shared input above the branches and give the consequence and its scope their own area. Show approval and deferral side by side, with the scope of each action in its heading. In a yellow diagram, keep yellow type off white backgrounds. For training, separate the initial check, the decision boundary, the stop condition and the handoff. Honor any supplied brand template.

Keep every title and figure in an editable text object. Use native tables, line shapes and charts with editable data. Show the complete argument in each still frame. Reserve raster artwork for decoration without text. Review the full slide at presentation size for Korean line breaks, consistency of units, overlaps and clipping.

## Attribution

Adapted from [Visualize at 30107703](https://github.com/careerhackeralex/visualize/tree/301077038e988088f720e8f6452c8c8e8cbea6f1/skills/visualize), specifically its slide deck and layout variation guidance, typography, spacing, comparisons and diagrams. See the [MIT license](visualize/LICENSE). These layouts are designed for static, editable PowerPoint slides.
