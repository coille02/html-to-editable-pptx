# Timeline / Roadmap Style Profile

시간, 단계, 릴리스, 분기별 계획처럼 순서와 상태를 한 장에서 설명할 때 선택한다. Visualize식으로 polished HTML/CSS를 먼저 만들되, PPTX에서는 PowerPoint 미리보기와 편집 안정성을 우선한다.

## 언제 선택할까

- 날짜, 분기, 스프린트, 마일스톤이 명확한 로드맵.
- 3~8개 주요 지점을 한 축에서 비교해야 하는 일정표.
- 완료/진행/예정 상태를 색, 점, 짧은 라벨로 보여주는 전략 슬라이드.
- 팀, 제품군, 지역처럼 2~4개 swimlane별 흐름을 나눠야 하는 계획.
- 복잡한 Gantt chart, 촘촘한 calendar, 수십 개 업무 항목은 이 프로필보다 table 또는 raster 중심 레이아웃이 안전하다.

## 1280x720 PPTX 레이아웃 규칙

- slide root는 항상 `width: 1280px; height: 720px; position: relative; overflow: hidden;`로 고정한다.
- 안전 영역은 좌우 64px, 상단 48px, 하단 56px 이상 남긴다.
- 제목 영역은 y=48~124 안에 두고, timeline 본문은 y=170~610 안에서 끝낸다.
- 기본 horizontal timeline은 x=120~1160, 중심축은 y=360 전후에 둔다.
- milestone 간격은 최소 120px 이상 유지한다. 8개를 넘으면 축을 2줄 또는 swimlane으로 나눈다.
- 카드형 milestone은 180~240px 폭, 72~120px 높이를 권장한다.
- 날짜/phase label은 짧게 쓰고 `data-pptx-text-mode="lines"`로 줄바꿈을 명시한다.
- 상태 색은 3개 이하로 제한하고, legend가 필요하면 우측 상단 작은 native text/shape로 둔다.
- 배경 장식은 raster에 맡기고, 실제 milestone label, 날짜, 핵심 수치만 native로 만든다.
- `@page { size: 13.333333in 7.5in; margin: 0; }`를 포함해 PDF/PPTX 비율을 맞춘다.

## 표현 패턴

- 축: 얇은 horizontal line을 `data-pptx-native="shape"`와 `data-pptx-shape="line"`으로 만든다.
- milestone dot: 단순 원은 `data-pptx-native="shape"`와 `data-pptx-shape="ellipse"`를 사용한다.
- milestone card: fill, border, radius가 단순하면 `data-pptx-native="shape"`를 써도 된다.
- 복잡한 card: gradient, blur, mask, layered shadow가 있으면 card는 `data-pptx-editability="background-only"`로 두고 text만 native로 둔다.
- 날짜 label: 축 위나 아래에 `data-pptx-native="text"`로 따로 배치한다.
- 단계 구분: phase band는 연한 배경 strip으로 raster 또는 native shape를 사용하고, phase 이름은 native text로 둔다.
- 연결 화살표: 직선 shaft는 native line으로, arrowhead는 단순 `→` native text 또는 raster CSS 장식으로 처리한다.
- 현 위치 표시: `Now`, `Today`, `Current`는 작은 badge로 만들고 `data-pptx-native="shape text"`를 사용한다.
- swimlane: lane 배경은 background-only strip, lane label은 native text, 각 lane milestone은 독립 dot/card로 배치한다.
- dependency: 교차선이 많으면 PPTX 편집성이 떨어진다. 1~2개만 native line으로 표시하고 나머지는 메모나 legend로 축약한다.

## Native / Raster 권장

- 기본 export는 `--mode=hybrid --fallback=balanced`를 권장한다.
- PowerPoint 미리보기에서 table/chart 문제가 의심되면 `--preview-safe=true`를 먼저 켠다.
- milestone title, date, status, owner, KPI는 `data-pptx-native="text"`로 만든다.
- axis, divider, dot, simple card는 `data-pptx-native="shape"`로 만든다.
- 원형 dot에는 `data-pptx-shape="ellipse"`, 축과 divider에는 `data-pptx-shape="line"`을 지정한다.
- 복합 배경, glows, translucent panels, decorative map/path는 `data-pptx-editability="background-only"` 또는 `data-pptx-native="raster"`로 둔다.
- roadmap summary가 표 형태라면 단순 표는 `data-pptx-native="table"`과 `data-pptx-table-mode="native"`를 쓴다.
- cell geometry가 중요한 compact matrix는 `data-pptx-table-mode="boxy"`가 더 안정적이다.
- 세부 일정표가 너무 촘촘하면 table은 `data-pptx-table-mode="raster"`로 두고 핵심 요약만 native overlay로 올린다.
- native text가 배경에서 사라져 preview가 불안하면 export 옵션으로 `--bg-native=keep`을 검토한다.

## 피해야 할 CSS / 구조

- `transform: rotate()`로 날짜나 label을 기울이지 않는다. PowerPoint text box 재현이 불안정하다.
- `clip-path`, CSS triangle, SVG marker로 핵심 arrowhead를 만들지 않는다. 필요하면 raster 장식으로만 쓴다.
- 긴 문장을 milestone card 안에 자동 wrapping으로 넣지 않는다. 명시적 line wrapper를 사용한다.
- `position: sticky`, scroll container, viewport 단위 중심 layout을 쓰지 않는다.
- milestone을 CSS animation, transition, hover state에 의존해 표현하지 않는다.
- filter blur, backdrop-filter, mix-blend-mode는 핵심 객체가 아니라 배경 장식에만 사용한다.
- nested flex/grid가 여러 단계인 card 안에 native text를 깊게 넣지 않는다. native 대상은 얕고 명확하게 둔다.
- 축과 milestone을 하나의 큰 SVG로 합치지 않는다. 편집이 필요한 요소는 HTML element로 분리한다.
- external web font나 remote image에 의존하지 않는다. 로컬 font 또는 system font를 우선한다.

## 짧은 HTML/CSS 패턴

```html
<section class="slide" data-pptx-slide aria-label="Product Roadmap">
  <h1 data-pptx-native="text">Product Roadmap</h1>
  <div class="axis" data-pptx-native="shape" data-pptx-shape="line"></div>

  <div class="milestone m1">
    <div class="dot" data-pptx-native="shape" data-pptx-shape="ellipse"></div>
    <p data-pptx-native="text" data-pptx-text-mode="lines">
      <span data-pptx-line>Q1 Beta</span>
      <span data-pptx-line>Core workflow</span>
    </p>
  </div>

  <span class="arrow" data-pptx-native="text">→</span>
</section>

<style>
@page { size: 13.333333in 7.5in; margin: 0; }
.slide { width: 1280px; height: 720px; position: relative; overflow: hidden; font-family: Aptos, Arial, sans-serif; }
h1 { position: absolute; left: 72px; top: 52px; margin: 0; font-size: 38px; }
.axis { position: absolute; left: 120px; top: 360px; width: 1040px; height: 2px; background: #475569; }
.milestone { position: absolute; top: 300px; width: 190px; text-align: center; }
.m1 { left: 170px; }
.dot { width: 22px; height: 22px; margin: 0 auto 18px; border-radius: 50%; background: #2563eb; }
.milestone p { margin: 0; height: 50px; font-size: 18px; line-height: 1.25; color: #0f172a; }
.arrow { position: absolute; left: 390px; top: 340px; font-size: 24px; color: #475569; }
</style>
```
