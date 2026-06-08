# Earnings Release Style Profile

분기 실적, IR 업데이트, 경영실적 요약, 투자자 발표용 숫자 중심 덱에 선택한다.
시각적 완성도보다 PowerPoint 미리보기 안정성, 숫자 수정 가능성, 표와 차트의 재현성을 우선한다.

## 선택 기준

- 매출, 영업이익, 마진, MAU, 거래액, 비용, 가이던스처럼 핵심 재무 KPI가 많을 때 사용한다.
- 한 슬라이드 안에 숫자 카드, 추세 차트, 간단한 표, 주석을 함께 배치해야 할 때 적합하다.
- PDF와 PPTX를 모두 배포하고, PPTX는 회의 직전 숫자 수정이 가능해야 할 때 사용한다.
- 미리보기 렌더러가 native chart/table을 불안정하게 처리할 수 있으므로 `--preview-safe=true`를 기본값으로 둔다.

## 1280x720 레이아웃

- 기본 슬라이드는 `width: 1280px; height: 720px; position: relative; overflow: hidden;`로 고정한다.
- 외곽 여백은 좌우 56-72px, 상단 44-56px, 하단 32-44px를 권장한다.
- 제목 영역은 80-104px 안에 끝낸다. 긴 제목은 `data-pptx-text-mode="lines"`로 줄을 고정한다.
- 본문은 12-column grid처럼 생각하되 CSS는 단순한 `grid-template-columns`와 고정 gap을 사용한다.
- 숫자 카드 3-4개를 상단 또는 좌측에 두고, 큰 차트와 표는 2개 이하로 제한한다.
- 표는 40px 이하 행 높이를 피한다. PowerPoint table 최소 행 높이와 줄바꿈 차이를 감안한다.
- 하단 주석과 source는 12-14px로 고정하고, native text로 유지한다.

## 색상

- 배경은 `#FFFFFF`, `#F8FAFC`, `#F1F5F9` 계열의 밝은 중립색을 기본으로 한다.
- 본문 텍스트는 `#0F172A`, 보조 텍스트는 `#475569`, 선과 grid는 `#CBD5E1` 또는 `#E2E8F0`를 쓴다.
- 핵심 accent는 하나만 둔다. 예: `#2563EB` 또는 회사 브랜드 컬러.
- 증가/개선은 `#16A34A`, 감소/주의는 `#DC2626`, 중립 highlight는 `#F59E0B`를 제한적으로 쓴다.
- 복잡한 gradient, glow, blend 효과는 배경 raster에만 남기고 native shape에는 단색 fill과 얇은 border를 쓴다.

## 타입

- 한국어는 `Pretendard`, `Noto Sans KR`, `Malgun Gothic`, `Arial` 순서를 권장한다.
- H1은 34-44px, section label은 13-15px, body는 17-21px, footnote는 12-14px를 기준으로 한다.
- KPI 숫자는 44-60px까지 허용하되 한 줄에 들어가게 폭을 충분히 준다.
- native text에는 padding을 직접 주지 않는다. 배경 panel은 shape 또는 raster, 텍스트는 별도 child로 둔다.
- 숫자는 `font-variant-numeric: tabular-nums;`를 사용해 행과 열의 정렬을 안정화한다.

## 공간

- 카드 gap은 16-24px, chart/table 내부 padding은 16-24px, 표 cell padding은 8-12px로 제한한다.
- 둥근 모서리는 6-8px를 넘기지 않는다. 큰 radius는 PPTX shape에서 다르게 보일 수 있다.
- 그림자보다 border와 배경 대비로 계층을 만든다. shadow가 필요하면 panel을 `background-only`로 둔다.
- dense slide라도 시선 순서는 title, KPI, chart, table, footnote 순서로 유지한다.

## 차트 패턴

- 실적 발표 기본 차트는 bar, line, combo-like small multiples를 우선한다.
- 축, grid, legend는 단순하게 만들고 차트 안 텍스트는 최소화한다.
- 핵심 callout, 단위, 증감률은 별도 `data-pptx-native="text"`로 둔다.
- editable chart가 꼭 필요하면 `data-pptx-native="chart"`와 `data-pptx-chart` JSON을 넣고, 최종 편집본은 `--preview-safe=false`로 별도 export한다.
- 배포/검토용 기본본은 `--preview-safe=true`로 native chart/table overlay를 줄이고 raster 배경 가독성을 보장한다.

## Native와 Raster 권장

- 기본 export는 `--mode=hybrid --fallback=balanced --preview-safe=true`를 권장한다.
- 제목, KPI 숫자, 단위, 짧은 주석, 표 source는 `data-pptx-native="text"`로 둔다.
- 단순 KPI 카드 배경은 `data-pptx-native="shape"`, 복잡한 카드와 chart panel은 `data-pptx-editability="background-only"`로 둔다.
- 표는 실제 `<table>`을 사용하고 `data-pptx-native="table"`을 붙인다.
- 수정 가능한 재무표는 `data-pptx-table-mode="native"`를 쓴다.
- cell 위치와 border가 더 중요한 요약표는 `data-pptx-table-mode="boxy"`를 쓴다.
- nested table, mini chart가 들어간 cell, conditional formatting이 복잡한 표는 `data-pptx-table-mode="raster"`를 쓴다.
- 이미지 crop, 로고, 복잡한 아이콘은 raster 배경에 두고 필요한 label만 native로 만든다.

## 피할 것

- native text 요소에 `padding`, `transform`, `filter`, `mix-blend-mode`, `backdrop-filter`를 직접 적용하지 않는다.
- `vw`, `vh`, `clamp()` 기반 font-size를 피하고 px로 고정한다.
- 슬라이드 전체에 `scale()`, `zoom`, CSS animation, scroll container를 사용하지 않는다.
- chart나 table 위에 absolute overlay를 과도하게 쌓지 않는다. PPTX z-order가 preview에서 달라질 수 있다.
- 복잡한 SVG chart를 native chart처럼 기대하지 않는다. SVG는 raster로 보고, 수정 가능한 값은 별도 text/table/chart JSON으로 제공한다.

## 짧은 패턴

```html
<section class="slide earnings" data-pptx-slide>
  <h1 data-pptx-native="text">Q2 2026 Earnings Summary</h1>
  <div class="kpis">
    <div class="kpi" data-pptx-native="shape">
      <span data-pptx-native="text">Revenue</span>
      <strong data-pptx-native="text">₩1.24T</strong>
      <em data-pptx-native="text">+18% YoY</em>
    </div>
  </div>
  <div class="chart-panel" data-pptx-editability="background-only">
    <p data-pptx-native="text">Revenue trend remains visible in preview-safe raster.</p>
  </div>
  <table data-pptx-native="table" data-pptx-table-mode="boxy">
    <tr><th>Metric</th><th>Q2</th><th>YoY</th></tr>
    <tr><td>Operating profit</td><td>₩182B</td><td>+11%</td></tr>
  </table>
</section>
```

```css
.slide {
  width: 1280px;
  height: 720px;
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
  font-family: Pretendard, "Noto Sans KR", "Malgun Gothic", Arial, sans-serif;
  color: #0f172a;
  background: #f8fafc;
}
h1, h2, p { margin: 0; }
.earnings {
  padding: 52px 64px 40px;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 18px;
}
.kpi, .chart-panel, table {
  background: #ffffff;
  border: 1px solid #dbe3ef;
  border-radius: 8px;
}
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
```
