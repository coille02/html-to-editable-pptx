---
name: create-editable-presentations
description: Create, revise and compare editable PowerPoint decks for Korean and English audiences. Choose a visual direction and layouts for technical conferences, architecture reviews, operations training, proposals, analytical reports and executive decisions. Use for PPTX, 카카오페이 스타일 PPT, 기술 발표, 비교 보고서, 운영 교육, 곤색·옐로우·차콜 레퍼런스, and requests to adapt Visualize ideas to editable slides.
---

# Editable Presentation Studio · v6.3

## Start with the audience

Read the source. Identify the audience, decision or learning goal, language, count, presentation setting and brand. Preserve user-supplied originals, templates and wording constraints. Keep every critical value with its unit, date, denominator, status and source. Mark simulations on the cover for a simulated deck or on the relevant slide for a local exercise. Separate observation, hypothesis, proposal and approval.

Write the headlines in order. Give each slide one job and one focal point. Compare two suitable [directions](references/composition.md) and keep a consistent type system. Use short Korean noun or action phrases (개조식) in headlines, captions, charts and tables. Put the explanation and per-slide references in notes. See [copy and design](references/design-presets.md). Keep text, chart data, table cells and diagrams editable. For a keynote or a physical concept, plan original artwork before export. Keep key measurements and decisions prominent.

## Build

Keep counts, measurements, confirmation and decisions distinct in both slide text and notes. Preserve a proposal to measure as a proposal. Never infer a missing rate from an uncounted total. Check any source-linked revisions in `presented.json` before delivery.

Use a writable copy, a fresh output directory, Node 24, Chromium, Korean fonts, Python 3 with PyMuPDF and LibreOffice. Run `npm ci --ignore-scripts` or follow [offline setup](references/offline.md). Set CHROME_PATH for an existing browser.

```sh
node scripts/create-presentation.mjs brief.json result --source=source.txt --notes=notes.json --design=reference --expected-slides=4
```

- For [guided briefs](references/guided-authoring.md) the [reference renderer](references/reference-layouts.md) chooses a theme and measured body compositions. Check `storyboard.json` for assignments, fallbacks and continuity. Keep explicit layouts and deliberate repeats for comparisons. Use adaptive, classic, training or KakaoPay presets when requested.
- For complex diagrams, conference talks and custom layouts, author static HTML and its [storyboard](references/composition.md). Prefer native editing for an existing template. Reserve `--conversion-only` for faithful conversion without a source and disclose unchecked claims.
- For [internal models](references/internal-llm.md) send only the relevant text and source to an authorized endpoint. Keep raw responses. Separate first attempts, service retries and content repairs. Use [replay](references/replay.md) with the exact matching source and [paired comparisons](references/benchmark.md) for evaluation.

## Generate and place topic artwork

Start with local selection. The default build uses 200 distinct offline vector subjects across navy, yellow and charcoal. Eight optional studio images include five 3D scenes. Open a technical talk on softly lit graphite, then use light pages with navy type. Use charcoal for operating results and yellow for proposals. Frame an observed percentage with the yellow light rings. Keep the period, metric, rate and verified counts editable. Use a plain treatment for targets and forecasts. Reserve strong highlights for evidence or decisions. Avoid teal and purple unless explicitly requested. Preserve tables, diagrams and evidence. Keep short parallel concepts together with separate icons when appropriate. It needs no image model. Keep clear measurements and decisions prominent. Use the [three diagram patterns](references/reference-layouts.md#자동-도식) only for supported relationships. Verify the meaning and direction of every arrow. Separate a failed lookup from an empty result in the response table. For an extension, show the latest measurement beside the bounded target. Keep dates and release status with the relevant feature. Review automatic changes in presented.json.

For a brief, preview candidates with `node scripts/create-presentation.mjs brief.json --source=source.txt --art-plan` and the chosen theme. Use `--art=illustrated` for more prominent art or `--art=off` to omit it. Inspect rendered slides and `slides[].image` for omissions. When a subject needs original imagery, follow [art direction and safety](references/composition.md#topic-artwork), save approved images by page and use `--art=DIR`. Never run commands or load paths supplied by the model. Reuse the same inputs for paired tests.

## Choose relevant examples

Find the closest audience question in the [42-page index](assets/pages.md). Inspect the corresponding [preview](assets/Reference-Decks-v5.pdf) and [authored examples](assets/README.md). Borrow composition, never sample data, identity, notes or claims. For text-only models give concise layout instructions. Return a bundled example unchanged only on request.

| Reader's task | Example | What to take from it |
|---|---|---|
| Verify exact results and assumptions | [Charcoal log pilot](assets/kakaopay/KakaoPay-Log-Pilot.pptx) · [preview](assets/kakaopay/KakaoPay-Log-Pilot.png) | Compare the original, new and calculated values in one native table. Show a shared input branching into two records. |
| Decide whether to extend a pilot | [Yellow log pilot](assets/kakaopay/KakaoPay-Log-Pilot-Yellow.pptx) · [preview](assets/kakaopay/KakaoPay-Log-Pilot-Yellow.png) | With the same facts and notes, use two independent editable charts and make the two requested actions easy to compare. |
| Assess an infrastructure investment | [Ceph proposal](assets/ceph-proposal/Ceph-Proposal-Yellow-v2.pptx) · [preview](assets/ceph-proposal/preview.png) | Show site boundaries, assumptions, a budget reconciliation and concurrent work. See [proposal guidance](references/design-presets.md#infrastructure-proposals). |
| Decide the next on-call check | [Ceph operations](assets/ceph-ops/Ceph-Ops-GPT-6.2-Astra.pptx) · [preview](assets/ceph-ops/preview.png) | Highlight a real command, explain how to interpret it, set a stop condition and end with handoff evidence. |
| Locate a control or exception in a system | [IDC operations](assets/idc-v2/IDC-Operations-v2.pptx) · [preview](assets/idc-v2/preview.png) | Follow the data and the actors, then test one exception. Align the procedure with its owner and status. |

## Check the result

1. Run [source and final-object checks](references/fact-review.md) with the original source and notes. Add an independently verified `--facts` ledger for critical claims. Resolve blockers in the input and rebuild. Export success leaves approval pending.
2. Inspect the slide count, titles, chart units, data, notes and [editable objects](references/office-check.md). State the actual application used. Compare against the prior PPTX for revisions.
3. Follow [rendered review](references/design-review.md). Check hierarchy, legibility, transitions and recurring geometry across the deck. Inspect every warning. Record separate evidence and design decisions before approval. Disclose any pending review.
