# 여섯 과제로 발표자료 비교하기

Node.js 24와 로컬 렌더 환경을 준비하고 새 출력 폴더 이름을 지정하세요. 모델당 서버 패치 5회와 Ceph, IDC, 로그 보관, 장애 분석, AWS 기술 소개 각 1회를 실행합니다. 모든 결과물은 한국어 4장입니다. 과제와 확인할 표현은 assets/benchmarks.json에서 읽을 수 있습니다. 운영 수치는 가상 사례입니다. AWS 과제는 2024년 12월 3일 발표 당시의 AWS News Blog 두 글을 요약한 고정 원문입니다.

## 파일에서 재현

```sh
node scripts/benchmark.mjs ../local-result --responses=../raw --model=local-model
```

raw 폴더에 patch-1.txt부터 patch-5.txt, ceph-1.txt, idc-1.txt, logs-1.txt, incident-1.txt, reinvent-1.txt를 둡니다. 각 파일은 모델이 반환한 본문입니다. 응답에 요청 설정 expectedSlides 또는 design이 되풀이된 경우 입력과 정확히 일치할 때만 제거합니다. 자동 형식 보정 이력은 normalizations에, 모델 재작성 횟수는 repairs에 남습니다. 저장된 답을 그대로 쓰고 API를 호출하지 않습니다. 모델명은 사용자가 붙인 식별자입니다. 누락·잘림·실패를 집계에서 빼지 않습니다. 같은 원문의 과거 시도와 수정 이력을 대조하려면 [보관 응답 재검사](replay.md)를 따르세요.

## 사내 모델로 새로 생성

```sh
node scripts/benchmark.mjs ../new-result --models-file=../models.json
```

[호출 환경 설정](internal-llm.md)에 따라 INTERNAL_BASE_URL 및 필요시 INTERNAL_LLM_API_KEY를 설정합니다. 모델 파일은 [{"id":"model-id","input":"text"}] 형식입니다. 이미지와 동영상은 전송하지 않습니다. 과제별로 모델 목록을 먼저 조회합니다. 없는 모델은 대체하지 않고 notRun에 남깁니다. temperature 0, 최대 출력 8192토큰, 요청별 제한 120초, 초안당 수정 최대 2회, 각 호출의 전송 재시도 최대 2회입니다. --case=patch 등으로 한 과제만 지정할 수 있습니다. --keep-raw 는 내부 보관이 허용된 경우만 사용하세요.

## 결과 판독

- benchmark.json의 byModel은 planned, completed, notRun, firstPass, built를 분리합니다. 성공률의 분모를 명시하세요. results.csv의 행은 회차별 결과입니다. 종료 코드 0은 예정된 모든 빌드 성공, 1은 미생성 또는 실패 포함, 2는 입력·환경 오류입니다. 중단 시 직전 완료 과제까지만 집계될 수 있습니다.
- evidenceComplete는 네이티브 텍스트·표·차트에서 지정한 값을 모두 찾은 회차입니다. reviewTerms는 다시 읽어 볼 표현입니다. 동의어와 표의 단위 위치에 따라 경고가 생길 수 있으며 숫자와 의미의 연결은 사람이 확인해야 합니다. ready-for-review도 최종 승인을 뜻하지 않습니다.
- 각 결과의 visual-review/report.json에서 반복 배치, 대비, 글자 면적과 참고 페이지 수를 확인하세요. 사람이 주제에 맞는 시각 구조와 흐름, 잘림을 검토하고 [편집 검사](office-check.md)를 진행합니다.
- calls는 모델 목록 조회를 제외한 전송 횟수, repairs는 추가 작성 횟수입니다. requestMs는 재시도 대기를 포함하며 buildMs는 측정된 빌드 소요 시간입니다. reasoning은 출력 토큰에 중복 가산하지 않습니다.
- 단가를 알면 --rates=../rates.json 을 추가하세요. 예시 형식은 {"currency":"KRW","models":{"model-id":{"input":100,"output":300}}} 입니다. 숫자는 예시이며 100만 토큰당 단가입니다. 모델 식별, 사용량 또는 단가가 누락되거나 전송 재시도가 있으면 해당 비용은 null입니다. 미실행을 포함해 비용이 불완전하면 총액을 비웁니다. costPerEvidenceComplete는 전체 추정 비용을 필수 값이 검출된 회차 수로 나눈 값입니다. 파일 모드에는 모델 시간·토큰·단가를 추정하지 않습니다.

## 같은 응답으로 디자인 비교

두 버전의 파일 모드에서 같은 원문, 프롬프트, 모델명, 회차, 첫 응답을 사용하세요. v6.4의 기본 테마는 `--theme=auto`이며 삽화는 기본적으로 끕니다. 그림 효과만 보려면 같은 응답으로 `--art=illustrated`와 `--art=off`를 별도 폴더에서 비교하세요. 실제 생성 모델은 다시 호출하지 않습니다. 표지와 본문, 동일한 렌더, 전체 실패를 구분하세요. 동일한 모델이 작성한 응답에 특정 테마만 강제하려면 새 폴더를 지정하고 `--theme=paper`처럼 입력하세요. 원문에 제시된 제안·기간·수치와 노트는 유지합니다.

```sh
node scripts/benchmark.mjs ../new --responses=../raw --model=local-model --theme=auto
node scripts/compare-designs.mjs ../old ../new ../comparison.json
```

버전별 benchmark.json과 하위 검증 파일을 함께 보관하세요. 실패를 포함한 전체 실행 수와 양쪽에서 성공한 실행 수를 따로 확인합니다. 검증 실패 시 종료 코드 2로 중단합니다. 첫 응답 해시는 실행 기록에 의존하므로 원본 응답 파일의 해시도 보관하세요. 검증된 슬라이드의 표지 색상은 실제 렌더의 8×4 영역별 대표색으로 비교합니다. 색상 비율이나 배경 수를 종합 품질 점수로 환산하지 마세요. 같은 장의 제목, 수치, 그림 적합성, 대비와 여백, 흐름, 발표자 노트를 함께 보세요.


### 본문 단위 비교

`matchedBodyPages`로 원고와 노트가 대응하는 본문 수를 확인합니다. `changedBodyCompositions`는 배치 이름 변화, `changedBodyPNGs`는 실제 렌더 변화, `labelOnlyBodyChanges`는 이름만 달라진 경우입니다. `distinctBodyLayouts`와 `distinctBodyCompositions`는 두 버전에서 함께 성공한 자료를 기준으로 봅니다. 실패한 회차를 버리지 말고 별도로 집계하세요. 같은 시계열을 반복 비교할 때는 일정한 배치가 읽기 좋습니다. 본문 종류 수 자체는 점수가 아닙니다. 시각 경고와 수치 근거를 점검한 뒤 대표 사례를 나란히 검토하세요.

## 순서를 가린 비교

같은 원문과 응답을 고정합니다. 신규 과제와 긴 자료는 별도로 집계합니다. pages.json에 비교할 페이지 목록을 작성합니다. 항목마다 고유한 id를 사용하세요. 같은 페이지 쌍을 뒤집어도 한 번만 넣을 수 있습니다. 양쪽의 원문 해시가 다르면 비교를 거부합니다.

```json
[{"id":"one","before":"old/result","after":"new/result","page":2}]
```

```sh
node scripts/blind-review.mjs prepare pages.json ballot
node scripts/blind-review.mjs score ballot/key.json votes.json
```

평가자에게는 ballot/review 폴더만 전달합니다. index.html에서 핵심 전달, 가독성, 읽는 순서를 기준으로 선택과 이유를 저장합니다. 동일 PNG는 별도 집계합니다. 비교 전에 장을 선정하고, 변경된 장만 평가한 경우 범위를 밝힙니다. 사람과 모델의 표를 분리합니다.

자동 편집으로 문구가 바뀌면 원래 입력과 실제 표시 문구를 함께 보존합니다. 원문과 원래 응답의 일치를 확인한 뒤 문구와 발표 노트가 같은 본문만 순수한 디자인 변화로 집계합니다. 바뀐 문구는 별도 검토하세요.
