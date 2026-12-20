# 사내망용 v5.1 실행 파일 준비

사내 테스트에는 `--with-references`를 사용한다. 공개 레퍼런스 5종 42장의 편집 파일, 통합 PDF, 미리보기, 원본 HTML, 노트와 재생성 도구를 포함한다. 옵션을 생략하면 실행 코드와 27개 배치만 제공한다. 두 방식 모두 사내 설정이나 키, 모델, 브라우저, 글꼴, Node.js, Python, LibreOffice를 복사하지 않는다.

## 준비 환경

대상과 같은 운영체제와 아키텍처에서 먼저 시험한다. 다음 프로그램은 조직이 승인한 설치본으로 준비한다.

- Node.js 24와 npm 10 이상. 잠금 파일과 버전이 일치하는 npm 캐시의 패키지 원본이 필요하다. 기존 설치 폴더만으로는 캐시를 대신할 수 없다.
- Playwright에 맞는 로컬 Chromium. 필요하면 `CHROME_PATH`에 실행 파일 경로를 설정한다. 브라우저와 렌더링 환경 양쪽에 Noto Sans CJK KR, Noto Sans KR, Pretendard, 맑은 고딕 중 하나를 설치한다.
- Python 3과 같은 환경의 PyMuPDF. 실행 파일을 `PYTHON`으로 지정할 수 있다. 기본값은 `python3`이다. LibreOffice의 `soffice` 또는 `libreoffice`를 PATH에 둔다.

## 원본에서 새 폴더 만들기

아래 둘 중 한 방법만 선택한다. 명령은 POSIX 셸 기준이다. `NPM_CACHE`는 이미 채워진 승인된 npm 캐시의 루트 경로다. `npm config get cache`로 확인할 수 있다. 출력 폴더가 이미 존재하면 중단한다.

**대상에 npm 캐시가 없는 경우** 원본에서 필요한 아카이브를 함께 내보낸다.

```sh
node scripts/prepare-offline.mjs private-kit --with-references --cache="$NPM_CACHE"
```

**대상에 일치하는 npm 캐시가 있는 경우** 아카이브 없이 원본과 코드를 내보낸다.

```sh
node scripts/prepare-offline.mjs private-kit --with-references
```

첫 방식은 npm 캐시의 `_cacache/content-v2/sha512`에서 필수 패키지만 SHA-512로 대조해 복사한다. 캐시 전체, 로그, 인증 파일은 복사하지 않는다. 누락 또는 불일치 시 해당 이름과 버전을 확인하고 승인된 캐시를 준비한다. 두 방식 모두 배포본의 잠금 파일은 로컬 패키지 경로만 참조한다. 외부 저장소에 접속하거나 브라우저를 다운로드하지 않는다.

## 반입 후 설치와 점검

생성 결과의 `sha256` 값을 별도 신뢰 경로로 전달한다. 대상의 새 작업 복사본에서 `sha256sum SHA256SUMS` 결과를 그 값과 대조하고 `sha256sum -c SHA256SUMS`로 파일을 확인한다. macOS에서는 `shasum -a 256`을 쓸 수 있다. 해시 목록만으로 배포자를 인증할 수 없다. 검토한 파일만 반입하고 설정 파일을 추가하지 않는다.

```sh
cd private-kit
# 아카이브를 함께 반입했을 때
node scripts/preflight.mjs --install --smoke
# 또는 대상의 캐시를 사용할 때
node scripts/preflight.mjs --install --cache="$NPM_CACHE" --smoke
```

설치는 새 사본에서 한 번만 한다. 빈 임시 폴더에서 `npm ci --offline --ignore-scripts --omit=optional --no-audit --no-fund`를 실행한다. 기존 `node_modules`는 교체하지 않는다. 설치 후 점검만 반복할 때는 `node scripts/preflight.mjs --smoke`를 쓴다. 모의 출력 없이 환경만 확인하려면 `--smoke`를 뺀다.

- 표준 출력은 JSON이다. 성공은 `ok: true`와 종료 코드 0이다. 실패는 종료 코드 1이며 `checks` 또는 `error`를 확인한다. 패키지 버전 0.5.1과 예제 목록 버전 5는 별개다. 원본은 예제 목록에서, 실행본은 `offline.json`에서 목록 버전을 확인한다.
- Chromium이 한글을 실제로 그린 글꼴을 확인한다. `--smoke`는 임시 한글 입력 한 장으로 `--design=reference` 생성, PPTX 구조 검사와 LibreOffice 렌더링까지 실행하고 임시 결과를 삭제한다. 모델 도구는 도움말만 확인한다. 서버 접속, 모델 품질, 실제 문서의 사실 관계와 디자인은 별도 검토 대상이다.
- 점검은 방화벽 기능을 제공하지 않는다. 폐쇄망 검증은 외부 접속이 차단된 환경에서 실행한다. 배포본에 사용자의 원문이나 생성 결과를 다시 넣지 않는다.

## 로컬 브리프 작성

UTF-8 JSON의 최상위에 언어 `lang`(ko 또는 en), 짧은 출처 `source`, 슬라이드 배열 `slides`를 둔다. 각 장은 `kind`, `label`, `title`과 아래 필드를 갖는다. 모든 글과 셀은 문자열이다. `lead` 이외에는 화면에 보일 해석 `note`도 넣는다.

| 종류 | 필드와 순서 |
|---|---|
| lead | `value`, `caption`, `body` |
| metrics | `items`에 지표, 값, 설명 순서로 2~3행 |
| table | `rows`에 머리글 1행과 데이터 2~5행. 각 행은 같은 수의 2~5열 |
| architecture | `items`에 항목, 설명 순서로 공통 시작점과 두 갈래 총 3행 |
| steps | `items`에 시기, 작업, 설명 순서로 3행 |
| actions | `items`에 항목, 설명 순서로 2~4행 |

`notes.json`은 각 장의 `talk` 문장과 출처 배열 `sources`를 담은 객체의 배열이다. 새 결과 경로를 지정한다.

```sh
node scripts/create-presentation.mjs brief.json result --source=source.txt --notes=notes.json --design=reference
```

[근거 검토](fact-review.md)에 따라 수치와 문맥을 확인한다. 생성된 PPTX와 렌더링을 장별로 비교하고 글자 잘림, 대체 글꼴, 표와 차트의 편집 가능 여부를 확인한다. 사내 모델 연결이 필요할 때만 [모델 실행 안내](internal-llm.md)를 따른다.

## 레퍼런스 재생성

설치한 폴더에서 `node assets/rebuild-example.mjs idc dist/review-idc`로 IDC 11장을 재생성한다. 나머지 예시 키는 `kakaopay`, `kakaopay-yellow`, `ceph-proposal`, `ceph-ops`다. 각 실행에 새 출력 경로를 지정한다. 원본 PPTX는 비교 기준으로만 사용한다. 원문을 넣어 새 자료를 만들 때는 레퍼런스의 배치와 문구 길이만 참고하고 사실과 수치는 새 원문을 따른다.

패키지 작성 시 공개 파일의 SHA-256을 `scripts/public-references.json`과 대조한다. 로컬에서 바뀐 예제나 추가 파일을 자동으로 반입하지 않는다. 배포본에 포함할 자료를 바꿀 때는 공개할 파일과 메타데이터를 검토한 다음 해당 항목만 갱신한다.
