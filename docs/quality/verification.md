# Repair a brief and review its rendered slides

Run these commands from the repository root after installing the dependencies. Use a new output directory for each repair run.

## Check the draft first

```bash
node scripts/build-brief.mjs draft.json dist/check.html --source=notes.txt --expected-slides=4
```

The builder checks monetary claims, decision status and target values in addition to quantities and units. It can reject a statement such as “the board approved the pilot” when the source mentions only budget approval. These rules recognize common English and Korean phrases. They cannot resolve every paraphrase or identify every subject by meaning. Check the source even after a successful build.

| Source | Draft | Expected behavior |
|---|---|---|
| 저장 용량 11% 증가 | 저장 용량 +11% | Accept |
| 누락률 목표 0.2% 이하 | 누락률 목표 ≤0.2% | Accept |
| 누락률 목표 0.2% 이하 | 누락률 목표 0.2% | Request review of the missing upper bound |
| 누락률 목표 0.2% 이하 | 실적 0.2% 이하 | Reject unless the result has independent evidence |
| 수익률이 -5%에서 -3%로 상승 | 수익률이 -5%에서 -3%로 하락 | Reject |
| Latency fell from 42s to 17s | Latency rose from 42s to 17s | Reject |
| 시범 연장과 확대 보류를 제안했다. | 시범 연장을 승인하고 확대는 보류해 주세요. | Accept the request |
| 시범 연장과 확대 보류를 제안했다. | 시범 연장을 승인했습니다. | Reject the unsupported decision |
| 2026년 3분기 운영 현황. 다음 분기에는 안내 방안을 검토 중이다. | 2026년 4분기 검토 사항 | Accept the review period |
| 2026년 3분기 운영 현황. 다음 분기에는 안내 방안을 검토 중이다. | 2026년 4분기 실적 | Reject the unsupported reporting period |

## Enable bounded repair

Skip this step for manual editing. Choose a trusted local program or configure the bundled chat completion adapter. The adapter has no default provider. It requires an HTTPS base URL or a loopback HTTP URL. It appends `/chat/completions`. Set `BRIEF_REPAIR_API_KEY` through the environment only if the endpoint requires authentication.

```bash
export BRIEF_REPAIR_BASE_URL=https://model.example.org/v1
export BRIEF_REPAIR_MODEL=your-model-id
node scripts/build-brief.mjs draft.json dist/retry/deck.html \
  --source=notes.txt --expected-slides=4 \
  --repair-command=scripts/repair-openai.mjs \
  --repaired-brief=dist/retry/revised.json
```

The chosen command receives one JSON object on standard input. It contains `lang`, `slideNumber` starting at 1, the complete failing `slide`, `field`, `value`, `error` and `attempt`. Array positions in paths such as `items[1][0]` start at 0. The slide can contain sensitive material, including its own source label. The separate notes file stays local unless you add `--repair-include-source` and authorize the provider to receive `sourceText`.

The command returns one nonempty JSON string on standard output, such as `"시범 연장을 제안합니다"`. The builder replaces just that field and reruns validation and layout. The command can run up to three times per build. Each invocation has a 30-second timeout and a 64 KiB output limit. The bundled adapter requires a complete response within 25 seconds. It rejects truncated output.

The builder stops on structural errors, ambiguous table overflow, invalid tool responses and exhausted retries. Keep the original brief and compare it with the revised JSON. A successful rebuild cannot establish whether a shorter sentence omitted an important condition.

## Inspect the two renderings

```bash
node scripts/qa-html-deck.mjs dist/retry/deck.html --strict --expected-slides=4 --screenshots=dist/retry/html
node scripts/export-html-editable-deck.mjs dist/retry/deck.html dist/retry --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist/retry/deck.hybrid.manifest.json
node scripts/qa-pptx-package.mjs dist/retry/deck.hybrid.pptx --require-text-audit
```

Keep the matching manifest beside the PPTX. For hybrid and image decks it supplies the expected dimensions for the embedded slide PNGs. The package check follows each picture relationship and checks the linked capture. Without a manifest it has no reference dimensions.

Export each slide of the actual PPTX to PNG in PowerPoint. Save the images in `dist/retry/pptx`. Use consecutive numbers ending each filename, such as `Slide1.png`. Background assets omit the native layers. An HTML-derived PDF also cannot demonstrate how the PPTX renders.

```bash
node scripts/qa-visual-review.mjs dist/retry/html dist/retry/pptx dist/retry/review.html \
  --renderer=PowerPoint --expected-slides=4
```

If you use LibreOffice, convert the PPTX itself to PDF in a separate folder, rasterize its pages and specify `--renderer=LibreOffice`. Record the renderer accurately. The CLI checks the file identities and numbering, but cannot infer the renderer or verify the meaning of each image.

Open the HTML offline. Click each image to inspect it at full size. Compare hierarchy, line breaks, margins, table emphasis, chart scales, legends and image crops. Record **Pass** or **Revise** for every pair. Download the review before closing the page. The JSON records the renderer, image hashes, sizes, notes and decisions. Unreviewed pages keep the result incomplete. Repeat after changing a slide.

## Repeat the checks

Run `npm test` for the fixed briefs, controlled model responses, browser tests, PPTX exports and Slides plan checks. This command does not call a live model or publish a deck. For a model evaluation, replay saved inputs first with repair disabled. Report first-pass success separately from recovered builds. Record unavailable renders as unreviewed.
