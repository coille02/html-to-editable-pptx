# 편집 가능한 발표자료 예시 v5

[42장 통합 PDF](Reference-Decks-v5.pdf) · [질문과 배치로 장 찾기](pages.md)

자료의 성격과 청중이 내려야 할 판단을 먼저 고릅니다. 각 원본의 story.json 파일에는 페이지별 질문, 근거와 배치 후보가 있습니다. HTML은 그중 채택한 안을 실제로 구현한 파일입니다.

| 자료 | 장수 | 예시 키 | 활용 |
|---|---:|---|---|
| [로그 시범 · 차콜](kakaopay/README.md) | 4 | `kakaopay` | 실측표와 목표, 두 경로의 분기 |
| [로그 시범 · 옐로우](kakaopay/README.md) | 4 | `kakaopay-yellow` | 독립된 두 차트, 승인과 보류 |
| [Ceph 도입 제안](ceph-proposal/README.md) | 12 | `ceph-proposal` | 센터별 구성, 비용과 전환 일정 |
| [Ceph 운영 교육](ceph-ops/README.md) | 11 | `ceph-ops` | 조회 명령, 중단 기준, 인수인계 |
| [IDC 운영 자동화](idc-v2/README.md) | 11 | `idc` | 업무 흐름과 예외, 검증과 결정 |

기존 링크를 유지하기 위해 설치된 파일의 경로와 이름은 유지합니다. [예시 목록](examples.json)에 현재 버전, 출력 파일명과 각 원본의 위치를 기록합니다. 배포된 PPTX는 이전 결과와 대조할 때만 읽으며 원본 HTML로부터 새로 생성합니다. 예시의 조직명, 수치, 도식에 쓰인 환경과 인물 역할은 새 자료의 근거로 쓰지 않습니다.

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

## 별도 검증용 가상 예제

[원문](server-patch/source.txt)과 [검토용 근거표](server-patch/ledger.json)를 대조합니다. [원고](server-patch/brief.json)와 [노트](server-patch/notes.json)는 렌더링 확인용입니다. 모델 실험에서는 원문만 입력합니다.

```sh
p=assets/server-patch
node scripts/create-presentation.mjs "$p/brief.json" dist-server --source="$p/source.txt" --notes="$p/notes.json" --facts="$p/ledger.json" --design=reference --expected-slides=4
```
