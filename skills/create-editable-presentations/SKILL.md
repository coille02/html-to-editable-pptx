---
name: create-editable-presentations
description: Create, revise and compare editable PowerPoint decks for Korean and English audiences. Choose a visual direction and layouts for technical conferences, architecture reviews, operations training, proposals, analytical reports and executive decisions. Use for PPTX, 카카오페이 스타일 PPT, 기술 발표, 비교 보고서, 운영 교육, 곤색·옐로우·차콜 레퍼런스, and requests to adapt Visualize ideas to editable slides.
---

# Editable Presentation Studio · v6.9

## Start with the audience

Read the source. Identify the audience, decision or learning goal, language, count, presentation setting and brand. Preserve user-supplied originals, templates and wording constraints. Keep every critical value with its unit, date, denominator, status and source. Mark simulations on the cover for a simulated deck or on the relevant slide for a local exercise. Separate observation, hypothesis, proposal and approval.

Write the titles in order as short topics, such as 도입 배경, 운영 범위 and 전환 일정. Prefer 2–4 Korean words within 14 nonspace characters or up to six English words. Put the takeaway in the body, chart or on-screen note. Avoid repeating the title in its label. Give each slide one job and one focal point. Compare two suitable [directions](references/composition.md) and keep a consistent type system. Use short Korean noun or action phrases (개조식) in headlines, captions, charts and tables. Put the explanation and per-slide references in notes. See [copy and design](references/design-presets.md). Keep text, chart data, table cells and diagrams editable. Use one claim and up to three supporting points. Aim for 70–95 visible Korean characters per body slide. Move context to notes. Check copy above 40 on covers, 80 on summaries, 110 on other body slides and 140 on tables including chart labels and month ticks, excluding spaces and footers. Keep dates, scope and conditions visible. Double these thresholds for English. Keep key measurements and decisions prominent.

## Adapt the story to the audience

For one source and three audiences, use `node scripts/compare-audiences.mjs manuscript comparison` with source.txt, brief.json and notes.json in manuscript. Match originalPage in comparison.json. For one deck, choose `--audience=executive|engineer|conference|auto`. Keep referenced steps in order with `--keep-order`. Inspect audience.json, diversity.json and peer-review.json where present. Use the [12 additional examples](assets/collection68/index.json) alongside the original eight. Never treat their content as source evidence.

## Build

For a new presentation choose `--edition=studio`. Omit `--style` for automatic Studio layout selection on a source-ordered reference deck. Inspect the chosen treatment and reading order in storyboard.json. Automatic layouts distinguish a measurement, a question and a concept. Check the relationship between the cover, second page and closing page. If a slide exceeds its limit, check excess and noteCapacity in diversity.json. Preserve scope and evidence. Keep an exact replay unchanged and supply any shortened variant separately. It is automatic with an audience, story or style. Follow the source's dialogue, evidence and decision structure. Preserve directional diagrams and explicitly supplied pictures. Prefer charcoal type, warm white, and yellow for emphasis. Match the heading, visual and reading order to the slide.

For a new reference deck of three or more slides, count a standalone `cover` as slide 1. Default to a yellow (#FFDD12) standalone cover and warm white (#FAFAF9) reading pages. Use the [Visualize body palette](references/reference-layouts.md#역할색) for automatic layouts. Keep labels consistent across diagrams, tables and editable charts. Use `--cover=warm` for the earlier warm white cover with a yellow accent. Keep combined lead openings in their original layout. Preserve an explicitly requested theme. Keep readable type and shorten the copy before shrinking it. Give the first finding to slide 2. Keep the requested slide count. Preserve an existing lead-first deck on replay and use `lead` for a combined opening when requested.

Keep counts, measurements, confirmation and decisions distinct in both slide text and notes. Preserve a proposal to measure as a proposal. Never infer a missing rate from an uncounted total. Check any source-linked revisions in `presented.json` before delivery.

Use a writable copy, a fresh output directory, Node 24, Chromium, Korean fonts, Python 3 with PyMuPDF and LibreOffice. Run `npm ci --ignore-scripts` or follow [offline setup](references/offline.md). Set CHROME_PATH for an existing browser.

```sh
node scripts/create-presentation.mjs brief.json result --source=source.txt --notes=notes.json --design=reference --edition=studio --expected-slides=4
```

- For [guided briefs](references/guided-authoring.md) the [reference renderer](references/reference-layouts.md) chooses a theme and measured body compositions. Check `storyboard.json` for assignments, fallbacks and continuity. Keep explicit layouts and deliberate repeats for comparisons. Use adaptive, classic, training or KakaoPay presets when requested.
- For complex diagrams, conference talks and custom layouts, author static HTML and its [storyboard](references/composition.md). Prefer native editing for an existing template. Reserve `--conversion-only` for faithful conversion without a source and disclose unchecked claims.
- For [internal models](references/internal-llm.md) send only the relevant text and source to an authorized endpoint. Keep raw responses. Separate first attempts, service retries and content repairs. Use [replay](references/replay.md) with the exact matching source and [paired comparisons](references/benchmark.md) for evaluation.

## Generate and place topic artwork

Omit decorative illustrations, photography and icons by default. Preserve user-provided originals and meaningful charts, tables and diagrams. Add art only when explicitly requested. For local artwork use `--art=auto` to select from the library or `--art=illustrated` to prioritize images. Keep the period, metric, rate and verified counts editable. Use the [three diagram patterns](references/reference-layouts.md#자동-도식) only for supported relationships. Verify every arrow. Separate a failed lookup from an empty result. Keep dates and release status with the relevant feature. Review automatic changes in presented.json.

For requested illustrations, preview candidates with `node scripts/create-presentation.mjs brief.json --source=source.txt --art-plan` and the chosen theme. Use `--art=illustrated` for more prominent art or `--art=off` to omit it. Inspect rendered slides and `slides[].image` for omissions. When a subject needs original imagery, follow [art direction and safety](references/composition.md#topic-artwork), save approved images by page and use `--art=DIR`. Never run commands or load paths supplied by the model. Reuse the same inputs for paired tests.

For a stored SVG response use [local SVG import](references/svg-art.md) with `--svg-dir=DIR`. Use `--svg-model=ID` only for authorized new illustration requests. Verify each converted PNG as a separate picture. Keep chart labels and measured values outside artwork.

## Choose relevant examples

Find the closest audience question in the [60-page index](assets/pages.md). Inspect the corresponding [preview](assets/Reference-Decks-v6.pdf) and [authored examples](assets/README.md). Borrow composition, never sample data, identity, notes or claims. For text-only models give concise layout instructions. Return a bundled example unchanged only on request.

| Reader's task | Example | What to take from it |
|---|---|---|
| Verify exact results and assumptions | [Charcoal log pilot](assets/kakaopay/KakaoPay-Log-Pilot.pptx) · [preview](assets/kakaopay/KakaoPay-Log-Pilot.png) | Compare the original, new and calculated values in one native table. Show a shared input branching into two records. |
| Decide whether to extend a pilot | [Yellow log pilot](assets/kakaopay/KakaoPay-Log-Pilot-Yellow.pptx) · [preview](assets/kakaopay/KakaoPay-Log-Pilot-Yellow.png) | With the same facts and notes, use two independent editable charts and make the two requested actions easy to compare. |
| Assess an infrastructure investment | [Ceph proposal](assets/ceph-proposal/Ceph-Proposal-Yellow-v2.pptx) · [preview](assets/ceph-proposal/preview.png) | Show site boundaries, assumptions, a budget reconciliation and concurrent work. See [proposal guidance](references/design-presets.md#infrastructure-proposals). |
| Decide the next on-call check | [Ceph operations](assets/ceph-ops/Ceph-Ops-GPT-6.2-Astra.pptx) · [preview](assets/ceph-ops/preview.png) | Highlight a real command, explain how to interpret it, set a stop condition and end with handoff evidence. |
| Locate a control or exception in a system | [IDC operations](assets/idc-v2/IDC-Operations-v2.pptx) · [preview](assets/idc-v2/preview.png) | Follow the data and the actors, then test one exception. Align the procedure with its owner and status. |
| Explain benchmark gains | [Snap on GKE](assets/snap-gke/Snap-GKE-v6.6.pptx) · [preview](assets/snap-gke/preview.png) | Compare stage times and the overall duration. Label any forecast separately. |
| Define a business metric | [AWS Context](assets/aws-context/AWS-Context-v6.6.pptx) · [preview](assets/aws-context/preview.png) | Open with a question, show the lookup window and walk through the calculation. |
| Demonstrate an AI feature | [GPT-Live](assets/gpt-live/GPT-Live-1.2-v6.6.pptx) · [preview](assets/gpt-live/preview.png) | Align each action with a visible check. Show the denominator and the success criterion for each evaluation. |

## Check the result

Open `preview.html` for full HTML screenshots. Use `build-info.json` to locate the Office render and check version, author model, image origins and skipped art. `deck-hybrid-slides-png/` contains background layers only. For a standalone cover, check the picture, title and summary on the actual Office pages.

1. Run [source and final-object checks](references/fact-review.md) with the original source and notes. Add an independently verified `--facts` ledger for critical claims. Resolve blockers in the input and rebuild. Export success leaves approval pending.
2. Inspect the slide count, titles, chart units, data, notes and [editable objects](references/office-check.md). State the actual application used. Compare against the prior PPTX for revisions.
3. Follow [rendered review](references/design-review.md). Check hierarchy, legibility, transitions and recurring geometry across the deck. Inspect every warning. Record separate evidence and design decisions before approval. Disclose any pending review.
