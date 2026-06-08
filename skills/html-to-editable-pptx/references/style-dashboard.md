# Dashboard Style Profile

PPTX로 내보낼 실시간 지표판, 운영 현황판, 임원용 KPI 대시보드에 사용한다. Visualize식 고밀도 정보 표현은 유지하되, PowerPoint 미리보기와 편집 안정성을 우선한다.

## 언제 선택하나

- 한 장에 KPI, 차트, 표, 상태 카드가 함께 들어가는 업무용 dashboard.
- 사용자가 PowerPoint에서 KPI 숫자, 라벨, 표 셀, 차트 데이터를 일부 편집해야 하는 경우.
- PDF/PNG 시각 품질과 PPTX 편집성을 동시에 요구하는 `hybrid` export.
- 웹 대시보드처럼 보이되 발표 자료로 바로 넘길 1280x720 슬라이드.
- 정확한 애니메이션이나 CSS 효과보다, 미리보기 호환성과 텍스트/데이터 편집성이 중요한 경우.

## 1280x720 레이아웃 규칙

- 기본 캔버스는 `1280px x 720px`, `position: relative`, `overflow: hidden`.
- 외곽 안전 여백은 좌우 `48px`, 상하 `40px` 이상으로 잡는다.
- 상단 헤더는 `64px` 안팎으로 제한하고, 날짜/필터/상태 배지는 오른쪽에 배치한다.
- KPI 카드 행은 높이 `112-148px` 범위로 유지한다.
- 차트 영역은 최소 높이 `220px` 이상, 축 라벨을 포함해 충분한 내부 여백을 둔다.
- 표는 한 장당 6-9행, 4-6열 정도를 권장한다.
- 주요 영역은 CSS grid로 배치하되, export 좌표는 DOMRect가 기준이므로 겹침과 음수 여백을 피한다.
- 카드 사이 간격은 `16-24px`로 고정하고, 반응형 viewport 의존 대신 고정 slide 좌표를 사용한다.
- 장식 배경은 raster로 남기고, 사용자가 수정할 수치/텍스트만 native overlay로 올린다.

## 데이터 카드 패턴

- 카드 컨테이너는 단순한 배경색, 얇은 border, 작은 radius를 사용한다.
- 복잡한 glass, blur, gradient shadow가 필요한 카드 배경은 `data-pptx-editability="background-only"`로 둔다.
- KPI 값, 단위, 변화율, 라벨은 각각 `data-pptx-native="text"`를 준다.
- 단순 카드 전체를 PowerPoint 도형으로 편집해야 하면 컨테이너에 `data-pptx-native="shape"`를 준다.
- 작은 상태 pill은 `data-pptx-native="shape text"`와 `data-pptx-margin-pt`를 사용한다.
- 값은 한 줄 고정, 라벨은 1-2줄 고정으로 설계하고 `data-pptx-text-mode="lines"`를 적극 사용한다.

## 차트 패턴

- HTML/CSS 또는 canvas 차트는 PDF/배경 품질용으로 그린다.
- PPTX 편집 가능한 차트가 필요하면 차트 컨테이너에 `data-pptx-native="chart"`와 `data-pptx-chart` JSON을 함께 둔다.
- preview 호환성이 더 중요하면 `--preview-safe=true`로 export하고, 차트는 raster background에 남긴다.
- 막대/선/도넛 등 기본 PowerPoint 차트에 가까운 표현만 native chart 후보로 둔다.
- 복합 축, 커스텀 tooltip, SVG pattern, annotation layer는 raster로 처리한다.
- 차트 제목과 핵심 callout은 별도 native text로 배치하면 PowerPoint 편집이 안정적이다.

## 표 패턴

- 표는 실제 `<table>`을 사용하고 `table-layout: fixed`, `border-collapse: collapse`를 기본으로 한다.
- 사용자가 행/열을 편집해야 하면 `data-pptx-table-mode="native"`를 사용한다.
- dashboard에서 셀 위치와 촘촘한 정렬이 더 중요하면 `data-pptx-table-mode="boxy"`를 우선한다.
- 복잡한 셀 내부 미니차트, 아이콘 묶음, absolute 요소가 있으면 `data-pptx-table-mode="raster"`를 사용한다.
- 열 비율이 중요하면 `<colgroup>`을 명시한다.
- 10px 이하 글꼴, 과도한 줄바꿈, 셀 내부 flex 중첩을 피한다.

## KPI 표현 패턴

- 가장 중요한 수치는 32-48px 범위의 굵은 native text로 둔다.
- 보조 변화율은 작은 pill 또는 색상 텍스트로 분리한다.
- 단위와 기준일은 별도 text object로 둬 PowerPoint에서 재배치하기 쉽게 한다.
- 여러 KPI는 같은 너비/높이의 반복 카드로 맞춘다.
- 증감 색상은 두세 가지 명확한 색만 사용하고, 의미를 색상 하나에만 의존하지 않는다.

## Native/Raster 권장

- 기본 export는 `--mode=hybrid --fallback=balanced`.
- PowerPoint/Teams/웹 preview에서 차트나 표가 깨지면 `--preview-safe=true`를 먼저 시도한다.
- native 대상은 KPI 값, 제목, 짧은 라벨, 표, 단순 도형, 핵심 callout으로 제한한다.
- 장식 배경, glow, blur, complex gradient, SVG 아이콘 묶음은 raster로 둔다.
- 편집 우선 버전은 `--fallback=editable`, 미리보기 우선 버전은 `--fallback=balanced --preview-safe=true`.
- 표는 전역 `--table-mode=auto`를 기본으로 하고, dashboard 표에는 개별 `data-pptx-table-mode="boxy"`를 자주 사용한다.
- 중복 텍스트가 보이면 `--bg-native=hide`를 유지하고, native overlay가 안 보이는 previewer에서만 `--bg-native=keep`을 검토한다.

## 피해야 할 CSS/구조

- `filter: blur()`, `backdrop-filter`, `mix-blend-mode`, CSS mask를 편집 대상 요소에 적용하지 않는다.
- native text 요소에 padding을 직접 넣지 말고, shape parent와 text child를 분리한다.
- 차트/표 안에 absolute 레이어를 과하게 중첩하지 않는다.
- `transform: scale()`이나 회전된 text를 핵심 데이터에 쓰지 않는다.
- viewport 기반 `vw`, `vh`, `clamp()`로 위치와 크기를 바꾸지 않는다.
- SVG foreignObject, nested table, canvas pixel reverse engineering에 의존하지 않는다.
- 긴 문장을 native text 한 박스에 몰아 넣지 않는다.

## 짧은 패턴 예시

```html
<section class="slide dashboard" data-pptx-slide>
  <header>
    <h1 data-pptx-native="text">Revenue Operations</h1>
    <span class="pill" data-pptx-native="shape text" data-pptx-margin-pt="4">Q4 Live</span>
  </header>

  <div class="kpi-card" data-pptx-native="shape">
    <strong data-pptx-native="text">+18.4%</strong>
    <span data-pptx-native="text">Net revenue retention</span>
  </div>

  <div class="chart" data-pptx-editability="background-only">
    <p data-pptx-native="text">ARR trend stays in the raster background for preview-safe sharing.</p>
  </div>

  <table class="data-table" data-pptx-native="table" data-pptx-table-mode="boxy">
    <colgroup><col style="width:45%"><col><col></colgroup>
    <tr><th>Segment</th><th>ARR</th><th>Growth</th></tr>
    <tr><td>Enterprise</td><td>$21M</td><td>18%</td></tr>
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
  padding: 40px 48px;
  box-sizing: border-box;
  font-family: Pretendard, "Noto Sans KR", "Malgun Gothic", Arial, sans-serif;
}
h1, h2, p { margin: 0; }
.dashboard {
  display: grid;
  grid-template-columns: 280px 1fr;
  grid-template-rows: 64px 132px 1fr;
  gap: 20px;
  background: #f7f9fc;
  color: #172033;
}
header { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; }
.kpi-card { border: 1px solid #d8dee9; border-radius: 8px; background: #ffffff; padding: 18px; }
.kpi-card strong { display: block; font-size: 40px; line-height: 1; }
.kpi-card span { display: block; margin-top: 12px; font-size: 15px; }
.chart { grid-column: 2; grid-row: 2 / 4; border-radius: 8px; background: #ffffff; padding: 18px; }
.data-table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 13px; }
```
