# v6 통합본의 장별 질문과 배치

[발표자료 8종 통합본](Reference-Decks-v6.pdf) · [원본 파일 목록](examples.json)

청중이 확인할 질문으로 장을 먼저 고릅니다. PDF는 통합본 쪽수, 원본은 해당 자료 안의 슬라이드 번호입니다. 새 발표자료에는 새 원문에서 확인한 사실만 사용합니다.

## 로그 수집 시범 · 차콜 · kakaopay

[기획](kakaopay/KakaoPay-Log-Pilot.story.json) · [구현](kakaopay/KakaoPay-Log-Pilot.html) · [PPTX](kakaopay/KakaoPay-Log-Pilot.pptx)

| PDF | 원본 | 청중의 질문 | 배치 |
|---:|---:|---|---|
| [1](Reference-Decks-v6.pdf#page=1) | 1 | 운영팀이 요청한 기간과 범위는? | `art-cover` |
| [2](Reference-Decks-v6.pdf#page=2) | 2 | 지연 시간과 누락률은 얼마나 줄었나? | `number-table` |
| [3](Reference-Decks-v6.pdf#page=3) | 3 | 왜 저장 용량이 늘었나? | `branch-path` |
| [4](Reference-Decks-v6.pdf#page=4) | 4 | 연장 승인 범위와 보류할 항목은? | `decision-split` |

## 로그 수집 시범 · 옐로우 · kakaopay-yellow

[기획](kakaopay/KakaoPay-Log-Pilot-Yellow.story.json) · [구현](kakaopay/KakaoPay-Log-Pilot-Yellow.html) · [PPTX](kakaopay/KakaoPay-Log-Pilot-Yellow.pptx)

| PDF | 원본 | 청중의 질문 | 배치 |
|---:|---:|---|---|
| [5](Reference-Decks-v6.pdf#page=5) | 1 | 어떤 시범을 얼마나 더 진행할까? | `type-cover` |
| [6](Reference-Decks-v6.pdf#page=6) | 2 | 두 지표 모두 절반 이하인가? | `bar-comparison` |
| [7](Reference-Decks-v6.pdf#page=7) | 3 | 용량 증가분을 어떻게 해석할까? | `hero-stat` |
| [8](Reference-Decks-v6.pdf#page=8) | 4 | 두 서비스의 운영 범위에 어떤 차이가 있나? | `decision-split` |

## Ceph 오브젝트 스토리지 도입 제안 · ceph-proposal

[기획](ceph-proposal/Ceph-Proposal-Yellow.story.json) · [구현](ceph-proposal/Ceph-Proposal-Yellow.html) · [PPTX](ceph-proposal/Ceph-Proposal-Yellow-v2.pptx)

| PDF | 원본 | 청중의 질문 | 배치 |
|---:|---:|---|---|
| [9](Reference-Decks-v6.pdf#page=9) | 1 | 어떤 업무에 Ceph를 도입하나? | `art-cover` |
| [10](Reference-Decks-v6.pdf#page=10) | 2 | 지금 저장소를 바꾸는 이유와 예산은? | `evidence-pair` |
| [11](Reference-Decks-v6.pdf#page=11) | 3 | 두 종류의 KAGE 중 이번에 옮기는 대상은? | `scope-map` |
| [12](Reference-Decks-v6.pdf#page=12) | 4 | 상용 장비 대신 Ceph를 택할 때 사내에서 맡을 일은? | `option-matrix` |
| [13](Reference-Decks-v6.pdf#page=13) | 5 | 2025년 시험에서 Ceph를 선정한 기준은? | `comparison-table` |
| [14](Reference-Decks-v6.pdf#page=14) | 6 | 센터당 서버 수와 백업 처리량은 어떻게 산정했나? | `paired-stat` |
| [15](Reference-Decks-v6.pdf#page=15) | 7 | 어디에서 복제가 일어나며 관리 서버는 어디에 있나? | `topology-map` |
| [16](Reference-Decks-v6.pdf#page=16) | 8 | 가산 서버 회수 시점과 재활용에 따른 절감액은? | `cost-breakdown` |
| [17](Reference-Decks-v6.pdf#page=17) | 9 | 구매·이전 명세와 예산 간 차액은 얼마인가? | `number-table` |
| [18](Reference-Decks-v6.pdf#page=18) | 10 | 상면비와 무상보증을 반영한 5년 총비용 차이는? | `cost-comparison` |
| [19](Reference-Decks-v6.pdf#page=19) | 11 | 전환 작업이 겹치는 달과 운영 전환 목표 시점은? | `monthly-schedule` |
| [20](Reference-Decks-v6.pdf#page=20) | 12 | 승인할 범위와 발주 전에 해소할 과제는? | `decision-split` |

## Ceph 당직자 교육 · ceph-ops

[기획](ceph-ops/deck.story.json) · [구현](ceph-ops/deck.html) · [PPTX](ceph-ops/Ceph-Ops-GPT-6.2-Astra.pptx)

| PDF | 원본 | 청중의 질문 | 배치 |
|---:|---:|---|---|
| [21](Reference-Decks-v6.pdf#page=21) | 1 | 경보가 울리면 무엇부터 볼까? | `type-cover` |
| [22](Reference-Decks-v6.pdf#page=22) | 2 | 경보 전후에 무엇이 달라졌나? | `ordered-flow` |
| [23](Reference-Decks-v6.pdf#page=23) | 3 | MON 과반과 OSD 장애 위치를 어떻게 확인할까? | `branch-path` |
| [24](Reference-Decks-v6.pdf#page=24) | 4 | PG 상태별로 요청 처리와 보호 수준은 어떻게 다른가? | `decision-table` |
| [25](Reference-Decks-v6.pdf#page=25) | 5 | 어떤 용량 경고에서 쓰기가 막힐 수 있나? | `decision-table` |
| [26](Reference-Decks-v6.pdf#page=26) | 6 | 복구 중 언제 추가 변경을 중단해야 하나? | `stop-go` |
| [27](Reference-Decks-v6.pdf#page=27) | 7 | 호스트 일시 정지와 퇴역 전후에 무엇을 확인할까? | `comparison-table` |
| [28](Reference-Decks-v6.pdf#page=28) | 8 | 다음 호스트 작업을 계속해도 될까? | `decision-tree` |
| [29](Reference-Decks-v6.pdf#page=29) | 9 | RGW에서 어느 요청만 느려졌나? | `evidence-pair` |
| [30](Reference-Decks-v6.pdf#page=30) | 10 | RGW 지연 가설을 어떤 증거로 검증할까? | `checklist` |
| [31](Reference-Decks-v6.pdf#page=31) | 11 | 다음 당직자에게 무엇을 남길까? | `handoff-log` |

## IDC 운영 자동화 · idc

[기획](idc-v2/deck.story.json) · [구현](idc-v2/deck.html) · [PPTX](idc-v2/IDC-Operations-v2.pptx)

| PDF | 원본 | 청중의 질문 | 배치 |
|---:|---:|---|---|
| [32](Reference-Decks-v6.pdf#page=32) | 1 | 두 센터에서 어떤 일을 자동화할까? | `art-cover` |
| [33](Reference-Decks-v6.pdf#page=33) | 2 | 왜 외부 방문자부터 시작할까? | `editorial-index` |
| [34](Reference-Decks-v6.pdf#page=34) | 3 | 현장에서 어떤 정보를 언제 기록할까? | `field-register` |
| [35](Reference-Decks-v6.pdf#page=35) | 4 | n8n과 Jenkins는 어느 지점에서 어떻게 연동할까? | `branch-path` |
| [36](Reference-Decks-v6.pdf#page=36) | 5 | 각 예외를 언제 알리고 어떤 경우에 확인을 요청할까? | `decision-table` |
| [37](Reference-Decks-v6.pdf#page=37) | 6 | 승인번호는 같지만 센터가 다르면 누가 종료할까? | `worked-example` |
| [38](Reference-Decks-v6.pdf#page=38) | 7 | 구축 계획에서 어떤 도구에 작업이 집중될까? | `bar-comparison` |
| [39](Reference-Decks-v6.pdf#page=39) | 8 | 출입기록 대조에 이어 어느 업무를 우선 검토할까? | `grouped-register` |
| [40](Reference-Decks-v6.pdf#page=40) | 9 | AI가 도와도 누가 최종 제출하거나 실행할까? | `evidence-pair` |
| [41](Reference-Decks-v6.pdf#page=41) | 10 | 두 센터에 적용하려면 무엇을 준비하고 시험해야 할까? | `readiness-checklist` |
| [42](Reference-Decks-v6.pdf#page=42) | 11 | 적용 전 확정해야 할 연동 방식과 담당자는? | `decision-split` |

## Snap · GKE 학습 성능 · snap-gke

[기획](snap-gke/deck.story.json) · [구현](snap-gke/deck.html) · [PPTX](snap-gke/Snap-GKE-v6.6.pptx) · [미리보기](snap-gke/preview.png)

| PDF | 원본 | 청중의 질문 | 배치 |
|---:|---:|---|---|
| [43](Reference-Decks-v6.pdf#page=43) | 1 | 추천 모델의 어떤 학습 과정을 개선했나? | `type-cover` |
| [44](Reference-Decks-v6.pdf#page=44) | 2 | 같은 GPU에서 스텝 처리 속도는 얼마나 달라졌나? | `hero-stat` |
| [45](Reference-Decks-v6.pdf#page=45) | 3 | 시청 이력에서 후보를 만들고 학습하기까지 어떤 단계가 있나? | 가로 절차 · `ordered-flow` |
| [46](Reference-Decks-v6.pdf#page=46) | 4 | 중복 계산과 GPU 대기는 각각 왜 생겼나? | `evidence-pair` |
| [47](Reference-Decks-v6.pdf#page=47) | 5 | 구간별 소요 시간은 얼마나 줄었고 어느 구간이 가장 긴가? | `number-table` |
| [48](Reference-Decks-v6.pdf#page=48) | 6 | 같은 처리 속도가 이어지면 GPU 사용량은 얼마나 줄어들까? | 조건과 수치 · `hero-stat` |

## AWS Context · 활성 고객의 정의 · aws-context

[기획](aws-context/deck.story.json) · [구현](aws-context/deck.html) · [PPTX](aws-context/AWS-Context-v6.6.pptx) · [미리보기](aws-context/preview.png)

| PDF | 원본 | 청중의 질문 | 배치 |
|---:|---:|---|---|
| [49](Reference-Decks-v6.pdf#page=49) | 1 | 은행은 어떤 고객을 활성 고객으로 볼까? | 질문형 표지 · `type-cover` |
| [50](Reference-Decks-v6.pdf#page=50) | 2 | 어떤 거래를 얼마나 오래 조회해야 하나? | 조건과 수치 · `hero-stat` |
| [51](Reference-Decks-v6.pdf#page=51) | 3 | 에이전트는 어떤 규칙으로 질의하고 근거를 제시하나? | 세로 절차 · `ordered-flow` |
| [52](Reference-Decks-v6.pdf#page=52) | 4 | 팀은 지표와 권한을 어디에서 관리하나? | `comparison-table` |
| [53](Reference-Decks-v6.pdf#page=53) | 5 | 업무 규칙과 오류 교정에 따라 정확도가 어떻게 달라졌나? | 지표별 열 · `paired-stat` |
| [54](Reference-Decks-v6.pdf#page=54) | 6 | 정식 지원 범위와 미리보기 기능은 어떻게 다른가? | `checklist` |

## OpenAI · GPT-Live-1.2 시연 · gpt-live

[기획](gpt-live/deck.story.json) · [구현](gpt-live/deck.html) · [PPTX](gpt-live/GPT-Live-1.2-v6.6.pptx) · [미리보기](gpt-live/preview.png)

| PDF | 원본 | 청중의 질문 | 배치 |
|---:|---:|---|---|
| [55](Reference-Decks-v6.pdf#page=55) | 1 | 사용자와 AI가 화면을 보며 어떻게 대화할까? | 개념형 표지 · `type-cover` |
| [56](Reference-Decks-v6.pdf#page=56) | 2 | 말하는 도중 화면이 바뀌면 무엇을 인식하나? | 개념 설명 · `hero-stat` |
| [57](Reference-Decks-v6.pdf#page=57) | 3 | 오류율 그래프로 대화 중 화면 전환을 어떻게 시연할까? | `ordered-flow` |
| [58](Reference-Decks-v6.pdf#page=58) | 4 | 세 평가에서 성공으로 센 것은 각각 무엇인가? | `comparison-table` |
| [59](Reference-Decks-v6.pdf#page=59) | 5 | 모바일 요금제와 API에서 영상 입력 지원은 어떻게 다른가? | `paired-stat` |
| [60](Reference-Decks-v6.pdf#page=60) | 6 | 빠른 전환이나 작은 글자, 저장 여부를 어떻게 확인할까? | 점검 항목별 열 · `decision-split` |
