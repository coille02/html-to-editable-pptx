# 편집 가능한 발표자료 예시 v6.8

기존 8종 60장을 유지하고 같은 원고로 [신규 12종 51장](collection68/Collection-v6.8.pdf)을 다시 만들었습니다. [6.7 비교본](collection67/Collection-v6.7.pdf)과 [재생성 방법](collection68/README.md)을 함께 제공합니다. [목차와 원고 경로](collection68/index.json)에서 예시 키를 찾습니다. 아래 표와 기존 PDF의 페이지 번호는 유지합니다.

[60장 통합 PDF](Reference-Decks-v6.pdf) · [질문과 배치로 장 찾기](pages.md)

자료의 성격과 청중이 내려야 할 판단을 먼저 고릅니다. 각 원본의 story.json 파일에는 페이지별 질문, 근거와 배치 후보가 있습니다. HTML은 그중 채택한 안을 실제로 구현한 파일입니다.

| 자료 | 장수 | 예시 키 | 활용 |
|---|---:|---|---|
| [로그 시범 · 차콜](kakaopay/README.md) | 4 | `kakaopay` | 실측표와 목표, 두 경로의 분기 |
| [로그 시범 · 옐로우](kakaopay/README.md) | 4 | `kakaopay-yellow` | 독립된 두 차트, 승인과 보류 |
| [Ceph 도입 제안](ceph-proposal/README.md) | 12 | `ceph-proposal` | 센터별 구성, 비용과 전환 일정 |
| [Ceph 운영 교육](ceph-ops/README.md) | 11 | `ceph-ops` | 조회 명령, 중단 기준, 인수인계 |
| [IDC 운영 자동화](idc-v2/README.md) | 11 | `idc` | 업무 흐름과 예외, 검증과 결정 |
| [Snap · GKE 학습 성능](snap-gke/README.md) | 6 | `snap-gke` | 43~48쪽 · 구간별 실측, 구성비와 전망 |
| [AWS Context · 활성 고객의 정의](aws-context/README.md) | 6 | `aws-context` | 49~54쪽 · 업무 규칙, 집계 절차와 권한 |
| [OpenAI · GPT-Live-1.2 시연](gpt-live/README.md) | 6 | `gpt-live` | 55~60쪽 · 시연 절차, 분모와 성공 기준, 지원 범위 |

기존 링크를 유지하기 위해 설치된 파일의 경로와 이름은 유지합니다. [예시 목록](examples.json)에 현재 버전, 출력 파일명과 각 원본의 위치를 기록합니다. 옐로우 로그 시범 PPTX는 v6.4의 비교본이며 현재 화면은 HTML에서 생성합니다. 배포된 PPTX는 이전 결과와 대조할 때만 읽습니다. 기존 5종은 HTML과 기획안에서, 새 3종은 최초 원고와 근거 자료에서 다시 생성합니다. [이전 통합본](Reference-Decks-v5.pdf)의 1~42쪽은 같은 순서를 유지합니다. 예시의 조직명, 수치, 도식에 쓰인 환경과 인물 역할은 새 자료의 근거로 쓰지 않습니다.

## 1~42쪽 개정 내용

5종의 기존 순서와 27종의 배치를 유지했습니다. 업무에 따라 실측표, 경로도, 투자 비교, 조회 명령, 예외 처리 방식을 다르게 보여 줍니다. 43~60쪽의 기술 발표 세 편은 원본을 유지합니다.

| 통합본 | 자료 | 화면에서 확인할 내용 | 발표자 노트에서 확인할 내용 |
|---|---|---|---|
| 1~4 | 로그 시범 · 차콜 | 기존 경로와 새 경로의 실측표, 이중 기록 경로 | 감소율 계산과 단독 사용 시 해석 한계 |
| 5~8 | 로그 시범 · 옐로우 | 두 차트와 서비스별 요청 | 시범 연장의 조건과 미정 사항 |
| 9~20 | Ceph 제안 | 센터 구성, 제안액과 실제 명세의 차이 | 원시 용량, 처리량 가정, 비용 산식 |
| 21~31 | Ceph 교육 | 조회 명령과 중단 판단 순서 | 경고의 의미와 사례, 확인 범위 |
| 32~42 | IDC 설계 | 예외별 알림 및 종료 조건, 실행 권한 | 가정, 대조 항목과 후속 검증 절차 |

두 로그 예시는 회의록, 당직자 교육은 교육용 요약과 함께 검증합니다. Ceph 제안과 IDC 설계는 별도 원문 파일이 없어 편집 원본, 발표자 노트, 표와 차트 데이터를 기준으로 변환을 확인합니다. 이 두 자료의 사실 승인 상태는 보류입니다.

## 재생성과 검토

Node.js 24와 Chromium, Noto Sans CJK KR 및 Noto Sans Mono를 사용합니다. Python 3, PyMuPDF와 LibreOffice를 준비하면 실제 PowerPoint 파일의 렌더링을 대조할 수 있습니다. 관리형 브라우저가 없으면 CHROME_PATH를 지정합니다. 설치 폴더의 작업용 사본에서 실행합니다.

```sh
npm ci --ignore-scripts
node assets/rebuild-example.mjs kakaopay dist/review-charcoal
node assets/rebuild-example.mjs kakaopay-yellow dist/review-yellow
node scripts/qa-layout.mjs dist/review-charcoal/deck.html --compare=dist/review-yellow/deck.html
```

예시 키 뒤에는 매번 새 출력 경로를 지정할 수 있습니다. 결과에는 발표자료, 스토리보드, HTML, 변환 기록과 렌더링 비교가 포함됩니다. 배포 예시를 교체할 때는 [렌더링 검토 절차](../references/design-review.md)에 따라 각 장을 비교합니다.


## 나머지 자료 재생성

```sh
node assets/rebuild-example.mjs ceph-ops dist/review-ops
node assets/rebuild-example.mjs ceph-proposal dist/review-proposal
node assets/rebuild-example.mjs idc dist/review-idc
```

## 기술 발표 세 편 재생성

각 예시에 최초 원고, 출처 요약, 발표자 노트와 HTML을 보관했습니다. `deck.story.json`에는 실제로 선택한 배치와 장별 질문이 있습니다. 원고와 출처를 이용해 다시 만들고 원래 PPTX의 렌더와 비교합니다.

```sh
node assets/rebuild-example.mjs snap-gke dist/review-snap
node assets/rebuild-example.mjs aws-context dist/review-aws
node assets/rebuild-example.mjs gpt-live dist/review-live
```

## 별도 검증용 가상 예제

[원문](server-patch/source.txt)과 [검토용 근거표](server-patch/ledger.json)를 대조합니다. [원고](server-patch/brief.json)와 [노트](server-patch/notes.json)는 렌더링 확인용입니다. 모델 실험에서는 원문만 입력합니다.

```sh
p=assets/server-patch
node scripts/create-presentation.mjs "$p/brief.json" dist-server --source="$p/source.txt" --notes="$p/notes.json" --facts="$p/ledger.json" --design=reference --expected-slides=4
```
