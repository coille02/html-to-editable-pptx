# Executive Summary Style Profile

임원 보고, 의사결정 요약, 전략 업데이트, 프로젝트 현황 보고처럼 한눈에 판단해야 하는 덱에 선택한다.
이 프로필은 편집 가능한 핵심 문장과 안정적인 미리보기를 우선하며, 장식보다 정보 계층을 중시한다.

## 선택 기준

- 의사결정자에게 결론, 근거, 리스크, 다음 액션을 1-3장 안에 전달해야 할 때 사용한다.
- 숫자보다 메시지 구조가 중요하고, 발표 직전 문구 수정 가능성이 높을 때 적합하다.
- 카드, decision matrix, status table, timeline, compact chart가 함께 들어가는 보고서에 맞다.
- 배포용 PPTX는 `--preview-safe=true`를 기본으로 하고, PowerPoint 편집본은 필요 시 별도 export한다.

## 1280x720 레이아웃

- 슬라이드는 `1280x720` 고정 16:9로 만들고, 모든 내용은 slide 안에서 완결한다.
- 외곽 여백은 64px 기준, 정보 밀도가 높으면 56px까지 줄인다.
- 상단 92-116px는 제목, subtitle, status chip에 사용한다.
- 본문은 2-column 또는 3-column 구조가 안정적이다. 한 슬라이드에 4개 이상의 큰 영역을 만들지 않는다.
- 핵심 결론은 좌상단 또는 상단 full-width band에 배치한다.
- 하단에는 owners, date, decision needed, next step처럼 회의 후 행동으로 이어지는 정보를 둔다.
- 발표자가 읽을 문장은 2줄 이하로 유지하고, 긴 설명은 raster 배경이 아니라 editable text box로 분리한다.

## 색상

- 기본 배경은 `#FFFFFF` 또는 `#F6F8FB`, 텍스트는 `#111827`, 보조 텍스트는 `#4B5563`를 사용한다.
- 주요 accent는 `#1D4ED8`, status green은 `#15803D`, risk amber는 `#D97706`, blocker red는 `#B91C1C`를 권장한다.
- 의사결정 영역은 accent fill보다 얇은 border, 왼쪽 rule, 작은 status chip으로 강조한다.
- 여러 hue를 쓸 수 있지만 한 슬라이드 안에서 의미 없는 rainbow palette는 피한다.
- PowerPoint native shape 안정성을 위해 panel fill은 단색, border는 1px 계열로 단순화한다.

## 타입

- 한국어는 `Pretendard`, `Noto Sans KR`, `Malgun Gothic`, `Arial` 순서를 권장한다.
- H1은 32-42px, 핵심 결론은 24-30px, card heading은 17-20px, body는 15-18px를 기준으로 한다.
- 임원 요약 문장은 짧게 끊고 `data-pptx-text-mode="lines"`로 줄바꿈을 고정한다.
- title, decision, action, owner, date는 native text로 둔다.
- paragraph block은 행간을 1.15-1.25로 제한하고, PowerPoint 재줄바꿈을 감안해 넉넉한 width를 준다.

## 공간

- column gap은 20-28px, card 내부 padding은 18-24px를 권장한다.
- card radius는 6-8px, divider는 1px, section gap은 18-24px로 유지한다.
- nested card를 만들지 않는다. 영역은 full-width band 또는 단순 panel로 나눈다.
- status chip은 `shape text`로 작게 만들거나, shape와 text를 분리해 drift를 줄인다.
- slide 하단의 action table은 2-4행으로 제한한다.

## 차트와 구조 패턴

- executive summary에서는 chart보다 결론과 비교가 먼저다. chart는 근거 블록으로 축소한다.
- 추천 패턴은 3-card summary, risk/mitigation pair, decision matrix, mini timeline, action tracker다.
- chart는 bar, line, donut보다 bullet chart, progress bar, status heatmap처럼 읽기 쉬운 형태를 우선한다.
- editable chart가 꼭 필요한 경우에만 `data-pptx-native="chart"`를 사용한다.
- preview 안정성이 중요하면 chart/table은 raster로 유지하고, 핵심 숫자와 label만 native text로 둔다.

## Native와 Raster 권장

- 기본 export는 `--mode=hybrid --fallback=balanced --preview-safe=true`를 권장한다.
- H1, 결론 문장, card heading, action item, owner, due date는 `data-pptx-native="text"`로 둔다.
- 단순 panel, chip, divider, progress bar는 `data-pptx-native="shape"`로 둔다.
- 복잡한 배경, subtle gradient, shadow가 있는 section은 `data-pptx-editability="background-only"`로 둔다.
- 의사결정 표와 action tracker는 실제 `<table data-pptx-native="table">`을 사용한다.
- 회의 중 행/열 수정이 중요하면 `data-pptx-table-mode="native"`를 쓴다.
- cell geometry, badge, status color 위치가 중요하면 `data-pptx-table-mode="boxy"`를 쓴다.
- 복잡한 heatmap, merged-card matrix, icon-heavy table은 `data-pptx-table-mode="raster"`를 쓴다.
- 배포 미리보기에서 chart/table 문제가 있으면 `--preview-safe=true`를 유지하고, 편집용 파일만 preview-safe를 끈다.

## 피할 것

- landing page처럼 큰 hero와 장식 중심 레이아웃을 만들지 않는다.
- 슬라이드 안에 설명성 UI 문구, 사용법, 과도한 decorative icon을 넣지 않는다.
- native text에 `padding`, `transform`, `letter-spacing` 음수 값, viewport 기반 font-size를 적용하지 않는다.
- `position: sticky`, scroll 영역, animated counter, CSS mask, blur, blend mode는 피한다.
- 여러 겹의 absolute panel을 겹쳐 status를 표현하지 않는다. table 또는 grid로 구조를 고정한다.
- PowerPoint에서 편집해야 할 내용을 background image 안에만 넣지 않는다.

## 짧은 패턴

```html
<section class="slide exec" data-pptx-slide>
  <h1 data-pptx-native="text">Executive Summary</h1>
  <p class="thesis" data-pptx-native="text" data-pptx-text-mode="lines">
    <span data-pptx-line>Approve the Q3 rollout with staged risk controls.</span>
    <span data-pptx-line>Customer impact is high and delivery risk is manageable.</span>
  </p>
  <div class="cards">
    <article data-pptx-native="shape">
      <h2 data-pptx-native="text">Decision</h2>
      <p data-pptx-native="text">Proceed with phase 1 launch.</p>
    </article>
    <article data-pptx-native="shape">
      <h2 data-pptx-native="text">Risk</h2>
      <p data-pptx-native="text">Support load may peak in week 2.</p>
    </article>
  </div>
  <table data-pptx-native="table" data-pptx-table-mode="native">
    <tr><th>Owner</th><th>Action</th><th>Due</th></tr>
    <tr><td>Ops</td><td>Finalize support runbook</td><td>Jul 10</td></tr>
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
  color: #111827;
  background: #f6f8fb;
}
h1, h2, p { margin: 0; }
.exec {
  padding: 56px 64px 42px;
}
.thesis {
  width: 860px;
  margin: 12px 0 26px;
  font-size: 27px;
  line-height: 1.18;
}
.cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 22px;
}
article, table {
  background: #ffffff;
  border: 1px solid #d8dee9;
  border-radius: 8px;
}
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
}
```
