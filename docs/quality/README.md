# 한국어 발표 초안 비교

GPT-6 Luna에 주제가 다른 가상 자료 두 건을 맡겼다. 같은 과제 안에서는 같은 원문과 장수를 사용했다. 기존 방식은 `91939c9`의 작성 지침을 읽고 HTML을 직접 작성했다. 새 방식은 모델이 내용과 형식을 JSON으로 작성하고 코드가 HTML을 만들었다. 각 시도는 별도 대화에서 실행했다. 초안 작성 모델은 검증이나 내보내기를 하지 않았다.

| 과제 | 원문 | 기존 HTML | 새 방식 첫 시도 | 지침 보완 후 새 초안 |
|---|---|---|---|---|
| 비결제 로그 수집 시범 결과로 기술 임원에게 결정 요청, 4장 | [회의 메모](meeting.txt) | [기존](pilot.baseline.html) | [첫 시도](pilot.initial.json) | [보완 후](pilot.brief.json) |
| 도서관 운영위원에게 분기 실적과 다음 분기 검토 사항 설명, 3장 | [운영 현황](library.txt) | [기존](library.baseline.html) | [첫 시도](library.initial.json) | [보완 후](library.brief.json) |

비교 이미지는 같은 원문으로 작성한 기존판과 보완판의 Chromium 화면이다. 문장과 데이터를 사람이 고쳐 쓰지 않았다. 각 비교 때 별도의 AI 검토자에게 원문과 작성 방식을 가린 두 세트의 화면을 제공했다. 검토자는 근거의 정확성, 의사결정, 가독성, 정보의 우선순위, 반복을 평가했다. 검토 결과를 반영해 지침과 생성 코드를 수정하고 같은 과제로 다시 확인했다. 반복 측정이나 사람 대상 평가를 하지 않았으므로 모델 간 우열이나 일반적인 성공률은 판단할 수 없다.

## 무엇이 달라졌나

- **기술 임원 회의**에서 첫 시도는 제목과 큰 숫자에 30일을 반복했고 마지막 제목이 목표만 강조했다. 검토자는 요청이 분명한 기존판을 선호했다. 첫 장과 끝 장에서 승인할 대상과 보류할 대상을 명시하도록 지침을 바꿨다. 재검토에서는 30일 연장과 결제 확대 보류를 요청하면서 0.2% 이하를 다음 시범의 목표로 구분한 보완판을 선호했다. 기존판은 한 장에 근거를 더 많이 담았고 감소 폭도 직접 표시했다.
- **도서관 실적**에서 첫 시도는 표에 원자료만 실었다. 검토자는 증가율을 보여 준 기존판을 근소하게 선호했다. `compare: true`인 표에서 코드가 기준 시점 대비 증감량과 증감률을 계산하도록 했다. 새 초안의 제목에는 계산한 20%와 12.5%가 있어 처음에는 원문 검사에 걸렸다. 검증기가 해당 표에서 직접 재계산한 값만 그 표의 제목에 허용하도록 보완했다. 재검토에서는 신청자 20% 증가, 참석자 12.5% 증가, 참석률 5%p 하락을 한눈에 볼 수 있는 보완판을 선호했다.

## 초안 검토와 편집 예시

두 모델 초안을 보존하고 편집 예시를 별도 파일로 작성했다. 아래 검토본은 모델을 새로 실행한 결과가 아니다. 생성기는 `[review]` 메시지로 확인할 필드를 알려 준다. 표현의 적절성은 원문과 대조해서 판단한다.

| 검토본 | 초안에서 찾은 문제 | 편집한 내용 |
|---|---|---|
| [로그 수집 시범](pilot.reviewed.json) | 첫 초안은 제목과 강조 수치에 30일을 반복했다. 보완판은 저장 용량 증가를 비용 항목으로 분류했다. | 제목에 운영 범위를 담고 30일을 따로 강조했다. 저장 용량 증가와 금전 비용을 구분했다. 표에서 수집 지연 25초 감소와 누락률 0.5%p 하락을 계산하고 다음 목표를 별도로 제시했다. |
| [도서관 운영 현황](library.reviewed.json) | 미참석 사유 조사와 참석률 추적이 이미 정해진 일처럼 보였다. | 원문에서 검토 중인 빈자리 안내와 편집자가 제안한 조사·추적을 구분했다. 참석률 하락 원인은 확인되지 않았다고 밝혔다. |

검토 메시지는 표현을 바꾸거나 빌드를 차단하지 않는다. 반면 목표나 전망으로 표시한 열에 실제 증감을 계산하려 하면 빌드를 중단한다. 이때는 열 제목을 유지하고 `compare`를 뺀다.

## 다시 확인하는 방법

저장소 루트에서 아래 명령을 실행한다. `npm run test:quality`는 고정된 초안을 다시 빌드한다. 모델 호출이나 주관적 평가를 재실행하지 않는다.

```bash
npm run test:quality
node scripts/build-brief.mjs docs/quality/pilot.reviewed.json dist/pilot.html --source=docs/quality/meeting.txt --expected-slides=4
node scripts/build-brief.mjs docs/quality/library.reviewed.json dist/library.html --source=docs/quality/library.txt --expected-slides=3
node scripts/qa-html-deck.mjs dist/pilot.html --strict --expected-slides=4 --screenshots=dist/pilot-preview
node scripts/qa-html-deck.mjs dist/library.html --strict --expected-slides=3 --screenshots=dist/library-preview
node scripts/export-html-editable-deck.mjs dist/pilot.html dist --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist/pilot.hybrid.manifest.json
node scripts/qa-pptx-package.mjs dist/pilot.hybrid.pptx
node scripts/export-html-editable-deck.mjs dist/library.html dist --profile=powerpoint-editable --theme=light
node scripts/qa-export-manifest.mjs dist/library.hybrid.manifest.json
node scripts/qa-pptx-package.mjs dist/library.hybrid.pptx
```

두 검토본은 PPTX 내보내기 후 텍스트 편집 가능 비율 100%를 확인했다. PPTX를 별도 렌더러로 다시 열어 HTML 및 PDF와 비교했다. PowerPoint 데스크톱 실기 검증과 Google Slides 원격 생성은 수행하지 않았다. 글꼴과 뷰어에 따라 줄바꿈이 달라질 수 있다. 표의 두 시점이 같은 단위와 모집단인지, 문장이 원문의 의미를 유지하는지는 최종 검토자가 확인한다.
