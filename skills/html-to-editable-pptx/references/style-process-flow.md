# Process Flow Style Profile

업무 절차, 의사결정 흐름, 운영 모델, value chain처럼 단계 간 이동과 책임 영역을 설명할 때 선택한다. HTML/CSS로 보기 좋은 흐름도를 만들되, PPTX export에서는 직선, 단순 도형, 명확한 text box를 우선한다.

## 언제 선택할까

- 3~7개 단계로 이어지는 business process 또는 product workflow.
- 입력, 처리, 검토, 승인, 출력처럼 순서가 중요한 설명.
- 부서, 시스템, 고객 여정 등 2~4개 swimlane에 작업을 나눠야 하는 경우.
- 단계별 책임자, 산출물, KPI를 짧게 붙여야 하는 운영 슬라이드.
- 복잡한 BPMN, 거대한 architecture map, 자유형 network graph는 이 프로필보다 raster 중심 diagram이 안전하다.

## 1280x720 PPTX 레이아웃 규칙

- slide root는 `width: 1280px; height: 720px; position: relative; overflow: hidden;`로 고정한다.
- 안전 영역은 좌우 64px, 상하 48px 이상 둔다.
- 제목과 subtitle은 y=44~126에 배치하고 flow canvas는 y=150~640 안에서 끝낸다.
- horizontal flow는 4~6단계를 권장하고, step card 폭은 150~190px로 제한한다.
- vertical flow는 좌측 label, 우측 detail 구성을 쓰고 step 간 y 간격을 80px 이상 둔다.
- swimlane flow는 lane 2~4개, lane 높이 105~150px를 권장한다.
- lane header는 좌측 120~160px 고정 폭으로 두고, lane content는 나머지 영역에 grid로 맞춘다.
- arrow는 1방향 중심으로 유지한다. 되돌이 loop는 최대 1개만 표시한다.
- 긴 설명은 card 밖 note 영역이나 summary table로 빼고, step 안 text는 2줄 이하로 제한한다.
- 단계 번호, 단계명, owner, output label은 모두 분리된 native text로 둔다.
- `@page { size: 13.333333in 7.5in; margin: 0; }`를 포함한다.

## 표현 패턴

- step card: 단순 rounded rectangle은 `data-pptx-native="shape"`로 만든다.
- step title: card 내부의 별도 child에 `data-pptx-native="text"`를 지정한다.
- number badge: 작고 단순한 원/rect는 `data-pptx-native="shape text"`를 사용할 수 있다.
- connector shaft: 수평/수직 직선은 `data-pptx-native="shape"`와 `data-pptx-shape="line"`으로 만든다.
- arrowhead: exporter의 line arrow 재현에 의존하지 말고 `→` native text 또는 raster 장식으로 둔다.
- decision: diamond를 CSS transform으로 만들지 말고, 안정성이 중요하면 rect card에 `Decision` label을 붙인다.
- yes/no branch: 2갈래 이하로 제한하고 branch label은 native text로 line 근처에 배치한다.
- swimlane: lane band는 background-only 또는 단순 native shape, lane label은 native text로 분리한다.
- handoff: lane을 넘어가는 connector는 orthogonal line처럼 보이게 수평/수직 segment로 나눈다.
- data handoff: 작은 output chip을 step card 하단에 두고 `data-pptx-native="shape text"`를 쓴다.
- table-like responsibility matrix가 필요하면 flow 옆에 작은 table을 붙이고 `data-pptx-table-mode`를 명시한다.

## Native / Raster 권장

- 기본 export는 `--mode=hybrid --fallback=balanced`를 권장한다.
- previewer 호환성이 중요하면 `--preview-safe=true`를 사용한다.
- step card, simple lane band, divider, connector는 `data-pptx-native="shape"`로 둔다.
- connector에는 `data-pptx-shape="line"`을 명시한다.
- step title, labels, branch text, owner, output은 `data-pptx-native="text"`로 둔다.
- 장식성 background, gradient mesh, shadow stack, complex icon cluster는 `data-pptx-editability="background-only"`로 둔다.
- system screenshot, product image, detailed icon set은 `data-pptx-native="image"` 또는 raster background로 처리한다.
- 프로세스 표는 편집성이 중요하면 `data-pptx-native="table" data-pptx-table-mode="native"`를 쓴다.
- lane/cell 위치가 정확해야 하는 책임 매트릭스는 `data-pptx-table-mode="boxy"`를 쓴다.
- nested table, mini chart, 복잡한 cell layout은 `data-pptx-table-mode="raster"`가 안전하다.
- PowerPoint에서 native overlay가 사라져 보이면 `--bg-native=keep`으로 export해 배경 가시성을 유지한다.

## 피해야 할 CSS / 구조

- 핵심 connector를 SVG path, marker, `clip-path`, border triangle에만 의존하지 않는다.
- `transform: rotate(45deg)` diamond나 rotated label을 쓰지 않는다.
- deep nested flexbox 안에서 native text를 추출하게 만들지 않는다.
- step card 안에 long paragraph, auto-fit text, dynamic height를 넣지 않는다.
- CSS grid의 auto-placement에 의존하지 말고 column/row 크기를 명시한다.
- `filter`, `backdrop-filter`, `mix-blend-mode`, opacity stack은 native shape 대상에 쓰지 않는다.
- dashed connector를 너무 많이 쓰지 않는다. PPTX preview에서 선 스타일이 달라 보일 수 있다.
- 단계 순서를 색상만으로 표현하지 않는다. 번호나 label을 같이 둔다.
- arrow가 서로 교차하는 layout을 만들지 않는다. 교차가 필요하면 단계 구조를 다시 나눈다.
- remote icon font나 external SVG sprite에 의존하지 않는다.

## 짧은 HTML/CSS 패턴

```html
<section class="slide" data-pptx-slide aria-label="Approval Process">
  <h1 data-pptx-native="text">Approval Process</h1>

  <div class="step s1" data-pptx-native="shape">
    <span class="num" data-pptx-native="shape text">1</span>
    <p data-pptx-native="text">Request</p>
  </div>

  <div class="link l1" data-pptx-native="shape" data-pptx-shape="line"></div>
  <span class="head h1" data-pptx-native="text">→</span>

  <div class="step s2" data-pptx-native="shape">
    <span class="num" data-pptx-native="shape text">2</span>
    <p data-pptx-native="text">Review</p>
  </div>
</section>

<style>
@page { size: 13.333333in 7.5in; margin: 0; }
.slide { width: 1280px; height: 720px; position: relative; overflow: hidden; font-family: Aptos, Arial, sans-serif; }
h1 { position: absolute; left: 72px; top: 52px; margin: 0; font-size: 38px; }
.step { position: absolute; top: 278px; width: 176px; height: 112px; border-radius: 8px; background: #f8fafc; border: 1px solid #cbd5e1; }
.s1 { left: 150px; }
.s2 { left: 430px; }
.num { position: absolute; left: 18px; top: 18px; width: 30px; height: 30px; border-radius: 50%; background: #2563eb; color: #fff; text-align: center; font-size: 16px; line-height: 30px; }
.step p { position: absolute; left: 18px; top: 62px; margin: 0; font-size: 22px; color: #0f172a; }
.link { position: absolute; left: 342px; top: 334px; width: 64px; height: 2px; background: #64748b; }
.head { position: absolute; left: 397px; top: 318px; font-size: 24px; color: #64748b; }
</style>
```
