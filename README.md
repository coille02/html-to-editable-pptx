# PPTX v6.4 사내 검증

이 브랜치에는 6.4 r7 실행본과 오프라인 설치용 npm 패키지 21개가 있습니다. 이전에 보관한 응답으로 먼저 확인하면 모델을 다시 호출하지 않고도 같은 입력에서 결과가 어떻게 바뀌었는지 볼 수 있습니다.

## 사내 코딩 에이전트에 전달할 요청

```text
PPTX v6.4 배포본을 새 폴더에 설치하고 버전 0.6.4와 체크섬, 한글 렌더링을 확인해 줘. 기존 설치와 결과를 보존하고, 이전 시험에서 보관한 원문과 응답을 같은 과제별로 묶어 재검증해 줘. 입력이 없거나 일치하지 않으면 미실행과 사유를 남겨 줘. 과거 답변을 직접 수정하지 말고 새 모델도 호출하지 마.
이전과 같은 모델·회차·시도별로 복구된 실패, 새 실패, 미검증 건수를 분모와 함께 보고해 줘. 제목과 원문의 수치·단위·기간·제외 조건, 발표자 노트를 대조하고 변경된 페이지와 경고가 있는 페이지를 직접 확인해 줘.
노란 표지와 미색 본문, 표·차트·도식의 색, 여백과 글자 위치, PPTX 개체 편집 여부를 점검해 줘. 기본 실행에서는 삽화를 생략해 줘. 사용한 앱과 확인하지 못한 항목을 적고 원문, 응답, 인증 정보, 결과를 외부로 전송하지 마.
```

## 설치와 환경 확인

Node.js 24, npm 10 이상, Chromium, 한글 글꼴, Python 3, PyMuPDF, Pillow, lxml, LibreOffice가 필요합니다. macOS에서 Chrome을 쓸 경우 필요한 환경 설정은 다음과 같습니다. 브라우저가 다른 위치에 있다면 실제 실행 파일을 지정하세요.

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

`SHA256SUMS`의 SHA-256은 `18d4d3d586baa54575f65c0ff9b28e6040010ac2032ea1e93a669c0503750f5c`입니다. 176개 파일의 무결성과 실행 환경 검사 결과가 모두 정상인지 확인하세요. 오류가 발생하면 설치를 멈추고 원인을 먼저 확인하세요. 이 설치는 npm 패키지 21개를 포함합니다. 브라우저, 글꼴, Python, LibreOffice는 별도 설치합니다.

**소스 브랜치** `codex/presentation-v6.4`에서 시험하려면 위 오프라인 설치 대신 저장소 최상위에서 다음을 실행합니다. 승인된 npm 저장소나 캐시를 사용하세요.

```sh
cd skills/create-editable-presentations
npm ci --ignore-scripts --no-audit --no-fund
node scripts/preflight.mjs --smoke
```

## 이전 응답으로 검증

아래 명령은 설치를 확인한 폴더에서 실행합니다. `task`에 이전에 보관한 한 과제의 실제 경로를 넣으세요. 예시는 4장짜리 로그 보관 과제입니다. 다른 과제는 해당 원문과 응답을 짝지어 요청 장수를 맞추고 새 출력 경로를 사용하세요.

```sh
umask 077
run_dir="$(mktemp -d "$HOME/pptx-v64.XXXXXXXX")"
task="/path/to/previous/results/logs"
node scripts/replay-responses.mjs "$task/source.txt" "$task/runs" "$run_dir/replay-logs" \
  --lang=ko --expected-slides=4 --design=reference --theme=auto --cover=yellow --art=off
```

- `report.json`과 `results.csv`에서 최초 응답의 성공 여부와 수정 후 성공 여부를 나눠 봅니다. 원문과 응답이 일치하지 않으면 비교에서 제외하고 사유를 남깁니다.
- 독립 표지의 기본색은 노랑 `#FFDD12`입니다. 미색 표지가 필요하면 `--cover=warm`으로 바꿉니다. 자동 배치한 미색 본문은 `#FAFAF9` 배경에 Visualize 기본색을 적용합니다. 기존 원고를 자르거나 제목을 자동으로 다시 쓰지 않습니다.
- `preview.html`에서 읽는 순서와 색을 확인하고 실제 PPTX의 여백, 글자 크기, 줄바꿈, 표와 차트의 편집 가능 여부를 비교합니다. `build-info.json`에 버전과 모델, 그림 출처가 기록됩니다.
- 삽화를 요청받은 경우에만 새 출력 폴더를 지정하고 `--art=auto` 또는 `--art=illustrated`를 사용합니다. 자세한 절차는 [응답 재검증](kit/references/replay.md)과 [오프라인 실행 안내](kit/references/offline.md)를 참조하세요.

## 새 모델 시험을 요청한 경우

모델마다 같은 원문 6개로 한국어 발표자료 10개를 만듭니다. 서버 패치는 5회, Ceph·IDC·로그 보관·장애 분석·AWS 기능 소개는 각 1회입니다. 발표자료는 모두 4장입니다. 모델이 4개라면 총 40건을 계획합니다. 사용자 자료를 추가하지 않아도 됩니다.

이후 명령은 위에서 선택한 폴더에서 이어서 실행합니다. 승인된 OpenAI 호환 API 주소를 `INTERNAL_BASE_URL` 환경변수로 공급합니다. 인증이 필요하면 `INTERNAL_LLM_API_KEY`를 사내 비밀 관리 도구에서 주입합니다. 셸 추적은 끄고 인증 설정을 복사하지 마세요.

```sh
umask 077
run_dir="$(mktemp -d "$HOME/pptx-v64-new.XXXXXXXX")"
node scripts/internal-llm.mjs --list-models
```

`$run_dir/models.json`에 시험할 모델을 아래 형식으로 저장합니다. 예시 ID를 실제 값으로 교체하고 모델 수에 맞춰 배열을 작성하세요. 모델 입력은 모두 텍스트입니다. 기본 실행에서는 삽화를 생략합니다.

```json
[
  {"id": "MODEL_ID_1", "input": "text"},
  {"id": "MODEL_ID_2", "input": "text"}
]
```

```sh
node scripts/benchmark.mjs "$run_dir/results" --models-file="$run_dir/models.json" --theme=auto --cover=yellow --art=off
```

내장 가상 자료의 응답을 사내에 보관해도 될 때만 명령 뒤에 `--keep-raw`를 추가하세요. 원문과 응답을 보관하면 다음 버전에서 재호출 없이 검사할 수 있습니다. 파일에 민감한 정보가 있을 수 있으니 결과 폴더는 사내에서만 관리합니다.

- 온도 0, 최대 출력 8,192토큰, 요청당 120초입니다. 같은 모델의 원고 수정 최대 2회와 전송 재시도 최대 2회를 구분합니다. 계획 건수보다 실제 호출 횟수가 많아질 수 있습니다.
- 종료 코드 0은 계획한 PPTX 전부 생성, 1은 실패 또는 미실행 포함, 2는 실행 설정이나 환경 오류입니다. 종료 코드 1이어도 결과를 보존합니다.
- `results/benchmark.json`에서 모델별 `planned`, `completed`, `notRun`, `firstPass`, `built`, `evidenceComplete`를 확인합니다. 성공률 분모는 계획 건수로 고정하고 실패와 미실행을 나눠 기록합니다. `results/results.csv`에 각 회차의 진단과 파일 경로가 있습니다.
- `facts-report.json`에서 내용 검증과 승인 상태를, `visual-review/report.json`에서 렌더링 경고를 확인하세요. 자동 검사 통과 후 실제 내용과 디자인은 사람이 최종 판단합니다.

세부 평가 기준은 [모델 시험 안내](kit/references/benchmark.md)에서 확인할 수 있습니다.
