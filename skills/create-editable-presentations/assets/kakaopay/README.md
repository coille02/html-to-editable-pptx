# 로그 수집 경로 전환 시범 v6.6

옐로우 PPTX는 v6.4의 비교용 원본입니다. 3·4쪽의 미측정 표현에 검토 경고가 있으므로 개정 HTML과 노트로 다시 생성하세요. 패키지 디렉터리에서 `node assets/rebuild-example.mjs kakaopay-yellow yellow-new`를 실행하면 됩니다.

두 자료는 [가상 회의록](meeting.txt)과 [발표자 노트](notes.json)를 공유합니다. 실제 카카오페이 운영 실적과 무관합니다.

| 청중과 질문 | 발표자료 | 미리보기 | 구성 근거 | 편집 원본 |
|---|---|---|---|---|
| 운영 검토에서 확인할 수치는? | [차콜](KakaoPay-Log-Pilot.pptx) | [4장](KakaoPay-Log-Pilot.png) | [분석 보고](KakaoPay-Log-Pilot.story.json) | [HTML](KakaoPay-Log-Pilot.html) |
| 이번에 승인할 범위는? | [옐로우 비교본](KakaoPay-Log-Pilot-Yellow.pptx) | [4장](KakaoPay-Log-Pilot-Yellow.png) | [의사결정](KakaoPay-Log-Pilot-Yellow.story.json) | [HTML](KakaoPay-Log-Pilot-Yellow.html) |

두 예시 모두 30일 연장은 제안이며 결제 서비스에는 아직 적용하지 않았습니다. 수집 지연 42초에서 17초, 누락률 0.8%에서 0.3%는 실측값입니다. 다음 목표인 누락률 0.2% 이하와 구분합니다. 이중 기록 중 저장 용량이 11% 늘었고 회의록만으로 새 경로 단독 사용 시 용량은 알 수 없습니다.

- 차콜은 수치 대조용 표와 가로 분기, 승인 요청 옆에 실측과 목표를 놓은 마무리를 참고하세요.
- 옐로우는 초와 백분율을 구분한 두 차트와 세로 분기, 비결제와 결제의 결정 조건을 나란히 보여 줍니다. 각 차트에 편집용 통합 문서가 있습니다. 데이터를 바꿀 때 본문의 변화량과 목표 문구도 확인하세요.
- [간단한 입력 원고 1](pilot.charcoal.json)과 [원고 2](pilot.architecture.json)는 입력 형식 학습용입니다. 같은 화면을 다시 만들려면 [예시 생성 명령](../README.md)을 사용합니다.
