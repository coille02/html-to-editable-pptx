# 보관한 응답으로 다시 검사하기

보관 기록에 응답 해시가 있으면 원본 바이트와 대조합니다. 불일치 시 종료 코드 2로 비교를 중단합니다. 기록이 없는 구버전은 responseVerified가 null이며 원본 응답 파일이 변경되지 않았는지 별도 확인하세요.

기존 원문과 응답을 같은 컴퓨터에서 재검사합니다. 모델을 호출하지 않으므로 API 주소와 인증키가 필요하지 않습니다. 과거 모델 ID를 유지합니다. 현재 서비스 목록에 없는 모델의 응답도 처리합니다.

## 1. 원문과 입력 폴더 지정

실행 폴더에서 시작하세요. `ARCHIVE`를 이전 평가의 실제 응답 폴더로 바꾸세요. 서버 패치 과제와 다른 과제는 원문별로 분리하세요.

```sh
ARCHIVE="/path/to/deliverables/model-responses"
SOURCE="assets/server-patch/source.txt"
RUN="private-runs/replay-$(date +%Y%m%d-%H%M%S)-$$"
```

- `<모델>/base/run-001/attempt-1/response.txt` 형식을 그대로 사용합니다. `supplement`와 `reference-principle`도 구분합니다. 실행기 결과 폴더와 한 건의 `response.txt`가 있는 폴더도 받습니다.
- `response.txt`에는 모델이 작성한 답변 전문이 있어야 합니다. 원문과 응답은 UTF-8로 저장하세요. 원문은 128 KiB, 응답 한 건은 1 MiB까지 읽습니다.
- `report.json`과 `attempt.json`을 보존하세요. 이전 원문 해시가 있으면 입력과 대조합니다. 불일치 시 `source_mismatch`로 중단합니다. 해시를 확인할 수 없는 응답은 `sourceVerified=false`로 표시합니다. 검증 전에 원문이 맞는지 확인하세요.
- v5.3부터 한 번의 실행을 `report.json`의 `options.runId`로 구분합니다. 같은 실행에서 모델 ID와 회차가 같은 기록을 여러 경로에 보관하면 `duplicate_trial`로 중단합니다. 실행 ID가 없는 기록은 모델 ID·실험군·회차가 겹치면 구분할 수 없습니다. 원본과 백업을 분리하고 이전 독립 실행은 각각 별도 입력으로 재검증하세요. 응답 내용이 같아도 서로 다른 회차는 유지합니다.
- 모델 ID와 회차는 원래 실행 기록에서 확인합니다. 중단된 실행은 모델 순서와 모델당 회차 수로 복원하고, 기록이 없으면 폴더명을 사용합니다. 모델을 알 수 없으면 `unknown`으로 분리합니다. 회차 번호가 없는 단일 응답은 1회차로 간주합니다. 이전 기록의 `runs[].finalPass`가 없으면 마지막 시도에 실패 정보가 있더라도 `originalFinalPass=null`로 둡니다.
- 입력 안의 심볼릭 링크를 허용하지 않습니다. 새 출력 폴더는 입력 폴더 밖에 두세요. 응답을 보관하지 않은 시도는 과거 기록만으로 복원할 수 없습니다.

## 2. 원고 검사

```sh
node scripts/replay-responses.mjs "$SOURCE" "$ARCHIVE" "$RUN-check" \
  --expected-slides=4 --lang=ko --design=reference --validate-only
```

`--validate-only`는 JSON 복구, 구조 및 원문 검사를 실행합니다. PPTX 생성, 최종 근거표 검증과 시각 검수는 생략합니다. `firstValid`는 첫 응답이 통과한 회차 수, `anyValid`는 한 번이라도 통과한 회차 수입니다.

## 3. PPTX 재생성

[실행 환경](offline.md)을 준비하세요. 아래 명령은 보관한 모든 응답을 다시 처리합니다. 서버 패치 과제에서는 제공된 근거표를 사용합니다. 다른 과제에는 해당 과제의 근거표를 지정하거나 `--facts`를 생략하세요.

```sh
node scripts/replay-responses.mjs "$SOURCE" "$ARCHIVE" "$RUN-build" \
  --expected-slides=4 --lang=ko --design=reference \
  --facts=assets/server-patch/ledger.json
```

출력 폴더의 `report.json`에서 모델과 실험군별 `groups`를 확인하세요. `results.csv`에는 보관한 시도별 결과를 한 행씩 기록합니다. `runs[].attempts[].pptx`는 생성된 파일의 상대 경로입니다. 응답이 없는 시도도 분모에 유지합니다. 시작하지 않은 회차는 집계하지 않습니다.

| 항목 | 의미 |
|---|---|
| `trials` / `attempts` | 회차 수와 수정 시도를 포함한 전체 시도 수 |
| `originalKnown` / `originalUnknown` | 이전 최종 결과가 있는 회차 수와 없는 회차 수 |
| `originalPass` | 이전 최종 성공이 확인된 회차 수 |
| `firstPass` / `lastPass` | 첫 응답, 마지막 보관 시도에서 각각 PPTX 생성에 성공한 회차 수 |
| `anyPass` | 첫 시도와 수정 시도 중 하나 이상 빌드에 성공한 회차 수 |
| `comparableFailures` / `comparableSuccesses` | 모델과 이전 최종 결과를 알고 원문이 확인된 응답으로 재검사한 과거 실패·성공 회차 수. 성공 회차는 과거에 통과한 응답 자체도 재검사해야 함 |
| `recovered` | 비교 가능한 실패 회차 중 이번에 하나 이상 빌드에 성공한 회차 수 |
| `regressed` | 비교 가능한 성공 회차 중 이번에 어떤 시도도 빌드에 성공하지 못한 회차 수 |
| `missing` / `sourceUnverified` | 없거나 읽지 못한 응답 수와 원문 해시를 확인하지 못한 시도 수 |

보관된 회차의 빌드 성공률은 `anyPass / trials`, 과거 실패 복구율은 `recovered / comparableFailures`, 과거 성공 회귀율은 `regressed / comparableSuccesses`입니다. 분모가 0이면 산정 불가로 기록하세요. 응답이 전부 누락됐거나 원문 확인이 안 된 응답을 재검사한 회차는 복구·회귀 분모에서 제외합니다. CSV에는 한 회차의 값이 시도마다 반복됩니다. 회차 집계에는 JSON의 `groups`를 사용하세요.

종료 코드 0은 각 회차에서 하나 이상 통과, 1은 실패한 회차가 남음, 2는 입력 또는 실행 설정 오류입니다. 코드 1에서도 두 보고서를 확인하세요. 수정 응답은 과거의 피드백을 받고 작성됐습니다. 새 모델의 실시간 수정 성공률은 [별도 시험](internal-llm.md)으로 측정하세요.

출력에 원고와 발표자료가 포함될 수 있습니다. 사내 작업 폴더에 보관하고 성공한 PPTX의 렌더, 노트와 편집성을 직접 확인하세요.
