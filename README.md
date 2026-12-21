# PPTX v6.3 사내 모델 시험

모델마다 같은 원문 6개로 한국어 발표자료 10개를 만듭니다. 서버 패치는 5회, Ceph·IDC·로그 보관·장애 분석·AWS 기능 소개는 각 1회입니다. 발표자료는 모두 4장입니다. 모델이 4개라면 총 40건을 계획합니다. 사용자 자료를 추가하지 않아도 됩니다.

## 사내 코딩 에이전트에 전달할 요청

아래 문단을 복사하고 시험할 모델의 정확한 ID를 함께 전달하세요.

```text
PPTX v6.3 사내 시험을 실행해 줘. 아래 실행 절차에 따라 새 폴더에서 버전 0.6.3과 체크섬을 확인하고 설치 및 한글 렌더링 검사를 먼저 해 줘. 기존 설치와 결과는 보존해 줘.
지정한 모델 ID만 사용하고 서버 목록에 없으면 미실행으로 기록해 줘. 인증키, 서버 주소와 사용자 설정은 보고서나 화면에 출력하지 마. 모델에는 내장 시험 원문과 작성 규격만 텍스트로 전달해 줘. 참고 PPT, 이미지, 정답 예시와 채점표는 보내지 마.
기본형으로 여섯 과제 전부를 실행하고, 생성된 PPTX와 노트 및 모든 실패 기록을 사내에 보관해 줘. 직접 응답을 수정하거나 성공할 때까지 재실행하지 마. 태스크별 입력, 모델, 최초 성공, 수정 후 최종 성공, 근거 검사, 미실행, 요청 시간, 입력·출력 토큰, 재시도 수를 표로 정리해 줘.
각 모델의 첫 성공 자료와 경고가 있는 자료는 전 장을 렌더링해 검토해 줘. 원문 수치와 조건, 제목의 정확성, 노트, 이미지 적합성, 줄바꿈·가림, PPTX 편집 가능 여부를 따로 기록해 줘. 사용한 앱과 미검증 항목도 명시해 줘. 외부 저장소에는 아무것도 올리지 마.
```

## 설치와 환경 확인

Node.js 24, npm 10 이상, Chromium, 한글 글꼴, Python 3과 PyMuPDF, LibreOffice가 필요합니다. macOS에서 Chrome을 쓸 경우 필요한 환경 설정은 다음과 같습니다. 브라우저가 다른 위치에 있다면 실제 실행 파일을 지정하세요.

```sh
export CHROME_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
```

**오프라인 배포본**은 압축을 푼 최상위 폴더에서 실행합니다. `kit` 폴더에는 파일을 추가하지 마세요. 최초 설치 때는 `--install`을 사용하고, 설치된 사본을 다시 점검할 때는 이 옵션을 빼세요.

```sh
cd kit
shasum -a 256 SHA256SUMS
shasum -a 256 -c SHA256SUMS
node scripts/preflight.mjs --install --smoke
```

`SHA256SUMS`의 SHA-256은 `0991d748323a34e6ea4f58f0adda487839d8b911a071944efc61e1c659001a48`입니다. 168개 파일의 무결성과 실행 환경 검사 결과가 모두 정상인지 확인하세요. 오류가 발생하면 설치를 멈추고 원인을 먼저 확인하세요. 이 설치는 npm 패키지 21개를 포함합니다. 브라우저, 글꼴, Python, LibreOffice는 별도 설치합니다.

**소스 브랜치** `codex/presentation-v6.3`에서 시험하려면 위 오프라인 설치 대신 저장소 최상위에서 다음을 실행합니다. 승인된 npm 저장소나 캐시를 사용하세요.

```sh
cd skills/create-editable-presentations
npm ci --ignore-scripts --no-audit --no-fund
node scripts/preflight.mjs --smoke
```

## 사내 모델 호출

이후 명령은 위에서 선택한 폴더에서 이어서 실행합니다. 승인된 OpenAI 호환 API 주소를 `INTERNAL_BASE_URL` 환경변수로 공급합니다. 인증이 필요하면 `INTERNAL_LLM_API_KEY`를 사내 비밀 관리 도구에서 주입합니다. 셸 추적은 끄고 인증 설정을 복사하지 마세요.

```sh
umask 077
run_dir="$(mktemp -d "$HOME/pptx-v63.XXXXXXXX")"
node scripts/internal-llm.mjs --list-models
```

`$run_dir/models.json`에 시험할 모델을 아래 형식으로 저장합니다. 예시 ID를 실제 값으로 교체하고 모델 수에 맞춰 배열을 작성하세요. 모델 입력은 모두 텍스트입니다. 그림은 로컬에서 선택합니다.

```json
[
  {"id": "MODEL_ID_1", "input": "text"},
  {"id": "MODEL_ID_2", "input": "text"}
]
```

```sh
node scripts/benchmark.mjs "$run_dir/results" --models-file="$run_dir/models.json" --theme=auto --art=auto --keep-raw
```

내장 가상 자료의 응답을 사내에 보관해도 될 때만 `--keep-raw`를 사용하세요. 원문과 응답을 보관하면 다음 버전에서 재호출 없이 검사할 수 있습니다. 파일에 민감한 정보가 있을 수 있으니 결과 폴더는 사내에서만 관리합니다.

- 온도 0, 최대 출력 8,192토큰, 요청당 120초입니다. 같은 모델의 원고 수정 최대 2회와 전송 재시도 최대 2회를 구분합니다. 계획 건수보다 실제 호출 횟수가 많아질 수 있습니다.
- 종료 코드 0은 계획한 PPTX 전부 생성, 1은 실패 또는 미실행 포함, 2는 실행 설정이나 환경 오류입니다. 종료 코드 1이어도 결과를 보존합니다.
- `results/benchmark.json`에서 모델별 `planned`, `completed`, `notRun`, `firstPass`, `built`, `evidenceComplete`를 확인합니다. 성공률 분모는 계획 건수로 고정하고 실패와 미실행을 나눠 기록합니다. `results/results.csv`에 각 회차의 진단과 파일 경로가 있습니다.
- `facts-report.json`에서 내용 검증과 승인 상태를, `visual-review/report.json`에서 렌더링 경고를 확인하세요. 자동 검사 통과 후 실제 내용과 디자인은 사람이 최종 판단합니다.

## 보관 응답 재검증

`--keep-raw`를 사용한 경우 다음은 로그 보관 과제의 예입니다. 새 모델을 호출하지 않습니다. 원문과 같은 과제의 `runs`를 한 쌍으로 사용하고 매번 새 결과 폴더를 지정하세요.

```sh
task="$run_dir/results/logs"
node scripts/replay-responses.mjs "$task/source.txt" "$task/runs" "$run_dir/replay-logs" --lang=ko --expected-slides=4 --design=reference --theme=auto --art=auto
```

같은 입력으로 삽화 우선 결과를 보려면 출력 경로를 변경하고 `--art=illustrated`를 선택합니다. 재검증 절차는 `references/replay.md`, 세부 평가 기준은 `references/benchmark.md`에 있습니다.
