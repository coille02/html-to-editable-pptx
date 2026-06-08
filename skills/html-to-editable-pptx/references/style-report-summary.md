# Report Summary Style Profile

경영 보고서, 월간 리포트, 실적 요약, 프로젝트 상태 보고처럼 읽기 쉬운 요약 슬라이드에 사용한다. Visualize의 정돈된 정보 시각화 감각은 참고하되, PowerPoint에서 제목, 본문, KPI, 표를 안정적으로 편집할 수 있게 단순한 구조를 우선한다.

## 언제 선택하나

- 한 장에 핵심 메시지, 근거 데이터, 요약 표, 다음 액션을 담는 report summary.
- dashboard보다 밀도는 낮고, 설명 텍스트와 executive summary가 더 중요한 경우.
- PDF로 배포하면서도 PowerPoint에서 문구와 수치를 수정해야 하는 경우.
- 차트나 표가 보조 자료이고, 본문 narrative가 중심인 1280x720 슬라이드.
- 미리보기 호환성이 중요한 Teams, Google Drive, web PowerPoint 공유용 deck.

## 1280x720 레이아웃 규칙

- 기본 캔버스는 `1280px x 720px`, `position: relative`, `overflow: hidden`.
- 좌우 안전 여백은 `56-72px`, 상하 안전 여백은 `44-56px`로 dashboard보다 넉넉하게 둔다.
- 제목 영역은 높이 `76-96px` 안에서 정리한다.
- 본문은 2단 또는 3단 grid를 사용하되, 한 단의 최소 폭은 `300px` 이상으로 유지한다.
- 요약 메시지는 한 박스에 3-5개 bullet 이하로 제한한다.
- 차트는 보조 근거로 쓸 때 `360px x 220px` 이상 확보한다.
- 표는 4-7행 정도를 권장하고, 줄바꿈을 예측하기 어렵다면 `boxy` 또는 raster를 검토한다.
- 하단 footnote나 source는 10-12px native text로 분리한다.
- 장식 섹션보다 정보 블록의 정렬, baseline, 여백 일관성을 우선한다.

## 데이터 카드 패턴

- 요약 카드는 단순한 shape와 text children으로 나눈다.
- 핵심 메시지 카드에는 짧은 headline, 1-2줄 설명, 작은 source 라벨만 둔다.
- 카드 배경은 `data-pptx-native="shape"`로 편집 가능하게 만들 수 있지만, 복잡한 음영은 raster로 둔다.
- 긴 설명은 `data-pptx-text-mode="lines"`를 사용해 PowerPoint reflow를 줄인다.
- 숫자와 문장 설명을 한 text box에 섞지 말고, 별도 native text로 분리한다.

## 차트 패턴

- 리포트 요약에서는 차트를 1개 핵심 근거로 제한하는 편이 안정적이다.
- PowerPoint에서 데이터 편집이 필요하면 `data-pptx-native="chart"`와 `data-pptx-chart`를 제공한다.
- 정확한 디자인이 중요하거나 preview 공유가 우선이면 chart는 raster로 두고 제목/라벨만 native text로 둔다.
- 복잡한 annotation, custom legend, small multiples는 raster background가 더 안전하다.
- 차트 색상은 보고서의 의미 체계와 맞추되, PowerPoint 기본 차트로 재현 가능한 팔레트를 사용한다.

## 표 패턴

- 리포트 표는 실제 `<table>`을 사용하고, 열 수를 줄여 PowerPoint 편집성을 높인다.
- 편집 가능한 보고용 표는 `data-pptx-table-mode="native"`를 우선한다.
- 셀 배치와 PDF 시각 정렬이 더 중요하면 `data-pptx-table-mode="boxy"`를 사용한다.
- 주석, 아이콘, 막대가 섞인 복합 표는 `data-pptx-table-mode="raster"`로 두고 핵심 값만 별도 native text로 제공한다.
- `<colgroup>`으로 열 너비를 고정하고, 숫자 열은 오른쪽 정렬한다.
- 헤더 행은 단순 fill과 border만 사용한다.

## KPI 표현 패턴

- KPI는 본문을 압도하지 않게 24-36px 크기 native text로 둔다.
- 수치, 단위, 기준 기간, delta를 분리해 편집한다.
- 2-4개의 KPI만 사용하고, 카드 높이와 폭을 동일하게 맞춘다.
- 경영 보고용 delta는 색상과 `+/-` 기호를 함께 사용한다.
- KPI 값은 줄바꿈되지 않도록 충분한 폭을 확보한다.

## Native/Raster 권장

- 기본 export는 `--mode=hybrid --fallback=balanced`.
- 공유 preview가 우선이면 `--preview-safe=true`를 사용해 native chart/table 문제를 피한다.
- 제목, 소제목, bullet, KPI 값, 표 텍스트, action item은 native text 후보로 둔다.
- 복잡한 배경, 인포그래픽, 이미지 crop, gradient panel은 raster로 둔다.
- 표는 단순 보고서 표라면 `data-pptx-table-mode="native"`, 레이아웃 우선 표라면 `boxy`를 쓴다.
- 모든 텍스트를 native로 만들기보다, 사용자가 실제로 수정할 가능성이 높은 요소를 우선한다.
- native overlay가 preview에서 누락되면 `--bg-native=keep`을 마지막 수단으로 확인한다.

## 피해야 할 CSS/구조

- 본문 단락에 `text-align: justify`, 과도한 `letter-spacing`, 음수 margin을 사용하지 않는다.
- 편집할 텍스트에 CSS columns, shape-outside, multi-line clamp를 쓰지 않는다.
- nested flex/grid를 깊게 쌓은 뒤 native text를 내부에 흩뿌리지 않는다.
- 차트와 표를 같은 작은 카드에 억지로 넣지 않는다.
- 작은 글씨의 빽빽한 footnote를 여러 줄 native text로 만들지 않는다.
- 배경 도형과 native text의 z-index가 복잡하게 교차하지 않게 한다.
- 원격 폰트와 원격 이미지에 의존하지 않는다.

## 짧은 패턴 예시

```html
<section class="slide report-summary" data-pptx-slide>
  <header>
    <p class="eyebrow" data-pptx-native="text">Monthly Business Review</p>
    <h1 data-pptx-native="text" data-pptx-text-mode="lines">
      <span data-pptx-line>Retention improved while expansion</span>
      <span data-pptx-line>pipeline remains below plan</span>
    </h1>
  </header>

  <aside class="kpi" data-pptx-native="shape">
    <strong data-pptx-native="text">92.4%</strong>
    <span data-pptx-native="text">Gross retention</span>
  </aside>

  <div class="summary-card" data-pptx-editability="background-only">
    <h2 data-pptx-native="text">Key takeaways</h2>
    <p data-pptx-native="text" data-pptx-text-mode="lines">
      <span data-pptx-line>Enterprise renewals beat plan by 3.1pt.</span>
      <span data-pptx-line>Expansion pipeline needs Q3 coverage recovery.</span>
    </p>
  </div>

  <table class="summary-table" data-pptx-native="table" data-pptx-table-mode="native">
    <colgroup><col style="width:46%"><col><col></colgroup>
    <tr><th>Metric</th><th>Actual</th><th>Plan</th></tr>
    <tr><td>NRR</td><td>108%</td><td>105%</td></tr>
  </table>
</section>
```

```css
:root { --slide-w: 1280px; --slide-h: 720px; }
.slide {
  width: var(--slide-w);
  height: var(--slide-h);
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
  font-family: Pretendard, "Noto Sans KR", "Malgun Gothic", Arial, sans-serif;
}
h1, h2, p { margin: 0; }
.report-summary {
  padding: 52px 64px;
  display: grid;
  grid-template-columns: 1.1fr 300px;
  grid-template-rows: 112px 180px 1fr;
  gap: 22px;
  background: #fbfcff;
  color: #172033;
}
header { grid-column: 1 / -1; }
.eyebrow { margin: 0 0 10px; font-size: 13px; color: #526070; }
h1 { font-size: 34px; line-height: 1.08; }
.kpi { border: 1px solid #d9e0ea; border-radius: 8px; background: #ffffff; padding: 20px; }
.kpi strong { display: block; font-size: 36px; line-height: 1; }
.summary-card { border-radius: 8px; background: #eef4fb; padding: 22px; }
.summary-table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 13px; }
```
