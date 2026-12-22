# 사내 텍스트 모델로 삽화 넣기

참조 디자인의 삽화 후보와 모델에 전송할 문구를 먼저 확인한다. 후보에 따라 제목이 문구에 포함될 수 있다. 이 단계는 모델을 호출하지 않는다.

```sh
node scripts/create-presentation.mjs brief.json --source=source.txt --art-plan
```

## 보관한 SVG 재사용

1. 새 디렉터리 `art`에 후보 번호별로 파일 하나를 넣는다. 첫 장은 `slide-01.svg`, `slide-01.txt`, `slide-01.json` 중 하나를 사용한다.
2. SVG 원문, SVG 하나를 포함한 답변 텍스트, Chat Completions 또는 Responses의 JSON 응답을 사용한다. 링크 파일은 허용하지 않는다.
3. 다음 명령으로 새 출력 폴더에 PPTX를 만든다. 이 경로는 네트워크를 사용하지 않는다.

```sh
node scripts/create-presentation.mjs brief.json out-local --source=source.txt --notes=notes.json --svg-dir=art
```

## 새 SVG 요청

승인된 사내 게이트웨이의 API 기본 주소를 `INTERNAL_BASE_URL`에 설정한다. 인증이 필요하면 기존 비밀 관리 절차로 `INTERNAL_LLM_API_KEY`를 주입한다. 주소는 HTTPS를 사용한다. 로컬 테스트에서는 루프백 HTTP도 허용한다.

```sh
node scripts/create-presentation.mjs brief.json out-new --source=source.txt --notes=notes.json --svg-model="$SVG_MODEL_ID"
```

`SVG_MODEL_ID`에는 게이트웨이가 응답에 그대로 돌려주는 텍스트 모델 ID를 쓴다. `--svg-model`을 지정한 경우에만 `/chat/completions`로 삽화 설명을 전송한다. 덱당 후보를 최대 4장 선택하고 각 후보마다 한 번 요청한다. 타임아웃은 요청당 120초다. 리디렉션, 응답 모델 불일치, 안전 검사 실패 시 빌드를 중단한다.

## 결과 확인

- `storyboard.json`의 `slides[].image`에서 `origin`을 확인한다. 새 요청은 `svg-model`과 모델 ID를 기록한다. 파일을 재사용하면 `svg-file`로 기록한다.
- `svgSha256`은 추출한 SVG 원문, `sha256`은 1024×1024 PNG의 해시다. `skipped`가 있으면 해당 후보는 삽입되지 않았다.
- PowerPoint에서 그림을 선택해 교체할 수 있는지 확인한다. PPTX에는 독립 PNG 그림을 넣는다. SVG의 개별 도형은 편집할 수 없다.

## 허용 형식

파일 하나의 최대 크기는 128 KiB다. SVG 네임스페이스와 `viewBox`가 필요하다. 기본 도형과 경로, 그룹, 내부 그라디언트를 지원한다. 단일 가우시안 블러는 표준편차 12 이하인 경우 최대 4개 도형에 허용한다. 글자, CSS, 스크립트, 애니메이션, 외부 참조, 삽입 이미지는 거부한다. Python 3로 SVG를 검사한 뒤 네트워크를 끈 Chromium에서 PNG로 변환한다.
