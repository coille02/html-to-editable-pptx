# 사내 텍스트 모델로 PPTX 만들기

원문을 보낼 권한이 있는 사내 서버에서만 사용하세요. 자동으로 접속하는 서버나 기본 모델은 없습니다. 실행 환경에 Node 24, 프로젝트 의존성, 한글 글꼴과 Chromium을 준비합니다. 필요하면 `CHROME_PATH`를 지정합니다. 네트워크가 차단된 작업은 [브리프 작성](guided-authoring.md) 후 로컬에서 직접 빌드할 수 있습니다.

기존 응답이 있다면 [재검증](replay.md)부터 실행하세요. API 연결과 모델 다운로드가 필요 없습니다.

## v6.4의 새 원고와 기록

참조 디자인에서 3장 이상을 요청하면 첫 장은 제목과 짧은 분류만 담는 `cover`, 두 번째 장은 요약 또는 첫 근거로 작성하도록 지시합니다. 이전 원고 재생은 기존 장수를 유지합니다. 목표와 관측값, 제안과 결정, 제외와 미측정을 구분하세요.

각 빌드의 `preview.html`에서 전체 화면을 열고 `build-info.json`에서 버전, 원고 모델, 이미지 출처와 렌더 경로를 확인합니다. 모델 ID의 출처는 게이트웨이 응답과 일치한 경우 `gateway`, 요청값만 확인한 경우 `requested`, 과거 응답은 `replay`, 파일 벤치마크는 `file`로 표시합니다. 직접 만든 원고에만 `create-presentation.mjs --text-model=ID`로 작성자가 확인한 이름을 기록할 수 있습니다. 기록이 없으면 `unknown`입니다.

본문은 한 장에 한 가지 주장과 근거 세 개 이내로 정리합니다. 한국어 본문은 공백과 하단 출처를 빼고 70~95자를 권장합니다. 본문 제목은 ‘도입 배경’과 같은 짧은 주제형으로 정리합니다. 공백 제외 14자 이내를 권장하며 결론은 본문에 남깁니다. 표지 40자, 요약 80자, 일반 본문 110자, 표 140자를 넘으면 검토합니다. 수치와 단위, 날짜, 범위, 예외를 남기고 부연은 노트로 옮깁니다. 첫 응답에서 제목이나 본문 분량이 권장치를 초과하고 수정 기회가 남았다면 짧은 원고를 한 번 요청합니다. 재생하거나 직접 작성한 원고는 자동으로 자르지 않습니다.

삽화를 요청받으면 [SVG 사용법](svg-art.md)을 따르세요. 보관한 응답은 `create-presentation.mjs --svg-dir=DIR`로 재사용할 수 있습니다. `internal-llm.mjs`는 원고 요청을 전송하며 `--svg-model=ID`를 지정한 경우 추가 삽화 요청도 보냅니다.

## 서버와 모델 선택

관리자가 제공한 API 기본 주소를 `INTERNAL_BASE_URL`에, 선택한 모델 ID를 `MODEL_ID`에 설정한 셸에서 실행합니다. 서버가 `/v1`을 쓰면 기본 주소에 포함합니다. 인증이 필요하면 비밀 관리 도구로 `INTERNAL_LLM_API_KEY` 환경변수를 주입합니다. 키를 주소, 모델 이름, 원문, 명령행에 넣지 마세요.

```sh
node scripts/internal-llm.mjs --base-url="$INTERNAL_BASE_URL" --list-models
```

주소는 --base-url 또는 INTERNAL_BASE_URL에서 읽습니다. 목록 조회는 `GET /models`만 호출하고 모델 ID를 JSON으로 출력합니다. 서버가 모델 목록을 제공하지 않으면 관리자가 알려 준 ID로 아래 명령을 바로 실행해도 됩니다. URL에 인증 정보, 쿼리 또는 프래그먼트를 허용하지 않습니다. 리디렉션을 따르지 않습니다. 기본 연결은 HTTPS이며 루프백에서 HTTP를 허용합니다. 그 밖의 평문 HTTP는 `--allow-http`가 필요하며 키와 원문이 암호화되지 않습니다.

## 첫 실행과 반복 비교

입력은 UTF-8 일반 텍스트 또는 마크다운 원문 한 파일입니다. 최대 128 KiB이며 길면 중간을 자르지 않고 중단합니다. 필요한 대목과 수치의 조건을 함께 발췌하세요. 작업 폴더는 매번 새 이름을 씁니다.

```sh
node scripts/internal-llm.mjs source.txt runs \
  --base-url="$INTERNAL_BASE_URL" --model="$MODEL_ID" \
  --lang=ko --expected-slides=4 --design=reference --repairs=1
```

비교할 때는 같은 원문과 설정으로 `--model`을 반복합니다. 다음 명령은 모델마다 세 번씩 새 대화를 시작합니다. 각 실행에서 최초 작성 후 한 번까지 수정할 수 있으므로 전체 API 호출은 최대 12회입니다. 한 번만 시험하려면 모델 하나에 `--trials=1 --repairs=0`을 사용하세요.

```sh
node scripts/internal-llm.mjs source.txt comparison \
  --base-url="$INTERNAL_BASE_URL" --model="$MODEL_ID" --model="$SECOND_MODEL_ID" \
  --expected-slides=4 --trials=3 --repairs=1 --max-tokens=4096 --timeout-ms=90000
```

| 옵션 | 기본값과 범위 |
|---|---|
| `--model` | 서로 다른 모델 ID 1~8개. 목록 파일과 함께 쓸 수 없음 |
| `--models-file` | 예시 `[{"id":"my-model","input":"text"}]`. 사내 목록에 정확히 일치하는 모델만 호출하고 없는 모델은 missingModels에 기록 |
| `--format` | 기본 compact. 이전 작성 규격을 요청하려면 legacy 사용 |
| `--network-retries` | 초안별 일시적 오류 재전송 0~3회. 기본 0 |
| `--expected-slides` | 필수. 총 1~40장 |
| `--lang` | `ko` 또는 `en`. 기본은 `ko` |
| `--cover` | reference 독립 표지는 기본 yellow, 미색은 warm. 본문과 원고 요청에 영향을 주지 않습니다. |
| `--theme` | reference 전용. 기본 auto. 직접 지정 시 charcoal, yellow, blueprint, paper, alert, stage, neutral 중 하나 |
| `--design` | 기본은 `reference`. `adaptive`, `kakaopay`, `kakaopay-yellow`, `training`, `classic`도 지원 |
| `--facts=파일` | 선택. 원문과 대조할 지표별 근거 원장 JSON을 로컬 빌드에만 전달 |
| `--trials` | 모델당 기본 1회, 1~10회 |
| `--repairs` | 실행당 기본 1회, 0~2회 |
| `--max-tokens` | 호출당 출력 요청량. 기본 4096, 128~16384 |
| `--timeout-ms` | 호출당 기본 90000밀리초, 100~300000밀리초 |
| `--keep-raw` | 선택. 응답 본문 중 모델의 텍스트만 각 시도 폴더의 `response.txt`로 저장 |

서버는 OpenAI 호환 `POST /chat/completions`에서 `messages`, `temperature=0`, `max_tokens`, `stream=false`를 받고 `choices[0].message.content`에 문자열을 반환해야 합니다. API 응답은 1 MiB로 제한합니다. 출력 토큰 상한은 서버가 적용합니다. 로컬 빌드 시간 제한은 시도마다 240초입니다.

## 모델이 받는 내용과 수정 범위

첫 요청에는 짧은 JSON 형식 안내, 언어·장수·디자인 선택과 원문을 보냅니다. 예시 덱, 저장소, 화면 캡처, 근거 원장, 로컬 파일 경로는 첨부하지 않습니다. 인증 키는 지정한 API의 Bearer 헤더에만 넣고 빌드 하위 프로세스에는 넘기지 않습니다.

기본 형식은 `{"slides":[...]}`입니다. 각 장의 `talk`는 발표자 노트로 옮깁니다. 표지에는 `kind,title,value,caption,body,talk`를 사용하고 나머지 장에는 `kind,title,rows,note,talk`를 사용합니다. 표 머리글은 첫 행에 넣습니다. 표의 같은 지표를 시간순으로 비교할 때만 `compare:true`를 붙이세요. 증감은 프로그램이 계산합니다. 표지에는 짧은 값 하나만 두고 부연 설명은 본문으로 옮기세요. 모델에는 텍스트만 전달합니다.

이전 형식의 응답은 [여섯 가지 슬라이드 형식](guided-authoring.md)을 따르는 JSON 객체입니다. `lang`, `source`, `slides`와 같은 수준에 `notes`를 추가하거나 `{"brief":{…},"notes":[…]}` 구조를 씁니다. 발표자 노트는 슬라이드 순서에 맞춘 객체 배열이며 각 항목에는 설명 문장 `talk`와 비어 있지 않은 출처 문자열 배열 `sources`가 필요합니다. 슬라이드의 `note`는 화면에 보이는 짧은 해석입니다. 모델이 생성한 HTML이나 명령을 실행하지 않습니다.

JSON 구문·형식, 노트, 원문 근거, 텍스트 넘침 등 수정 가능한 오류가 있으면 같은 모델에 문제와 전체 JSON 재작성을 요청합니다. 직전 JSON이 유효하고 32 KiB 이하면 해당 초안도 함께 보냅니다. 전송 실패, 시간 초과, HTTP 408·429·500·502·503·504는 `--network-retries` 범위에서 같은 요청만 재전송합니다. 이 과정은 원고 수정 횟수를 사용하지 않습니다. 서버가 처리 중인 요청도 시간 초과 후 재전송하면 중복 비용이 생길 수 있습니다. 인증 실패나 리디렉션에는 재전송하지 않습니다. 각 시도에서 `transport`는 실제 호출 기록, `repairs`는 로컬 형식 복구 항목입니다. 모델이 원고를 다시 쓴 횟수는 `byModel[].repairs`입니다. 다른 모델로 자동 전환하지 않습니다.

## 보고서 읽기

새 작업 폴더의 `report.json`을 확인하세요. `options.sourceSha256`과 원장을 썼을 때의 `options.factsSha256`으로 비교 대상의 입력이 같았는지 확인할 수 있습니다. `plannedRuns`와 `completedRuns`가 같은지 먼저 봅니다. `firstPass`와 `finalPass`는 최초와 최종 **PPTX 생성과 자동 검사 통과 횟수**입니다. 예를 들어 최초 0회, 최종 1회는 수정 후에만 통과한 경우입니다. `byModel`에는 모델별 통과 횟수와 API 호출 수가 기록됩니다. `runs`의 각 항목은 모델, 반복 번호, 최초와 최종 통과 여부, 실패 유형, 개별 시도 목록과 최종 PPTX의 상대 경로를 담습니다. 실패한 실행의 `pptx`는 `null`입니다.

- `attempts`의 `latencyMs`는 API 왕복 시간, `buildMs`는 로컬 생성 시간입니다. `tokens`는 서버가 보고한 입력·출력·합계이며 미제공 값은 `null`입니다. 수정 비용을 비교할 때는 시도별 사용량을 합산합니다.
- `parse`, `schema`, `build`와 `qa.structural`을 구분합니다. `json`은 구문, `schema`와 `notes`는 형식, `evidence`는 근거, `layout`은 배치 문제입니다. `truncated`가 계속되면 출력 한도와 요청 장수를 확인합니다. `http`, `redirect`, `timeout`, `network`, `api_format`은 서버와 연결 설정을 점검합니다. `ledger`는 원장 자체를 확인해야 합니다. `input_changed`는 실행 중 원문 또는 원장이 달라진 경우이므로 동일한 입력을 준비해 다시 실행하세요.
- 각 시도의 `attempt.json`을 보관합니다. 형식을 통과하면 `brief.json`, `notes.json`과 빌드 결과도 저장합니다. 원문 일부와 민감한 수치가 남을 수 있으므로 결과 폴더를 원문과 같은 수준으로 보호하세요. 실패 폴더의 부분 결과물은 배포하지 마세요.
- 종료 코드 0은 모든 실행의 최종 구조 검사 통과 또는 목록 조회 성공을 뜻합니다. 한 건 이상 최종 실패하면 1, 설정·입력 오류 등으로 작업을 진행하지 못하면 2입니다.

**자동 통과 후에도 내용 및 시각 검토는 대기 상태입니다.** 원문의 조건·수치·출처와 노트를 직접 대조합니다. 최종 PPTX에서 표와 차트의 편집 가능 여부를 확인하고, [렌더링 검토](design-review.md)에 따라 글자 잘림, 겹침, 읽는 순서와 장별 강조를 점검하세요.

## 실제 서버 없이 점검

```sh
node --test scripts/internal-llm.test.mjs
```

테스트는 로컬 루프백 모의 서버에서만 실행합니다. 원문과 다른 수치를 반환한 뒤 올바른 JSON으로 수정해 실제 편집형 PPTX를 생성합니다. 모의 응답을 사용하므로 사내 모델의 성능이나 디자인 품질은 이 결과로 판단할 수 없습니다.
