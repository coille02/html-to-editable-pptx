# Style Profile: Comparison Table

비교표, 옵션 매트릭스, 가격/기능 비교, 전후 비교, 벤더 평가, 의사결정 표처럼 "선택지 간 차이"를 한 장에서 스캔해야 할 때 선택한다.

PowerPoint 미리보기와 편집 안정성이 우선이다. 화려한 CSS 표보다 Chromium에서 위치가 고정되고 PPTX에서 행/열 또는 셀 단위로 수정 가능한 구조를 우선한다.

## 선택 기준

- 2~5개 옵션을 같은 기준으로 비교한다.
- 행/열 라벨, 점수, 지원 여부, 가격, 리스크, 추천안을 명확히 보여준다.
- 사용자가 PowerPoint에서 수치, 라벨, 셀 색상, 강조 표시를 직접 고칠 가능성이 높다.
- 복잡한 시각 장식보다 표 정렬, 텍스트 가독성, 안정적인 preview가 더 중요하다.

피해야 할 경우:

- 깊은 설명문이 많아 표 셀마다 3줄 이상 필요하다.
- 각 옵션이 서로 다른 카드/스토리텔링 구조를 요구한다.
- 표보다 프로세스 흐름, 지도, 복잡한 다이어그램이 중심이다.

## 1280x720 레이아웃 규칙

- `.slide`는 `width: 1280px; height: 720px; position: relative; overflow: hidden;`으로 고정한다.
- 기본 안전 여백은 좌우 56~72px, 상단 40~56px, 하단 36~48px로 둔다.
- 제목 영역은 70~92px 안에 끝낸다. 긴 제목은 `data-pptx-text-mode="lines"`로 줄을 고정한다.
- 표 본문은 보통 x=64, y=128 근처에서 시작하고, 너비 1152px 이하, 높이 520px 이하를 목표로 한다.
- PPTX native table이 안정적으로 보이도록 5열 이하, 8행 이하를 기본값으로 삼는다.
- 셀 텍스트는 12~18px, 헤더는 14~20px, 핵심 수치는 22~34px 안에서 유지한다.
- 행 높이는 최소 44px 이상으로 잡아 PowerPoint 재줄바꿈이 생겨도 겹치지 않게 한다.
- 표 밖의 추천 배지, 결정 포인트, 합계 숫자는 별도 native text/shape로 분리한다.

## 표현 패턴

### 비교표

- 실제 `<table>`을 사용하고 `table-layout: fixed`, `border-collapse: collapse`를 적용한다.
- `<colgroup>`으로 열 비율을 명시한다. 첫 열은 기준명, 나머지는 옵션 열로 둔다.
- 사용자가 행/열을 편집해야 하면 `data-pptx-table-mode="native"`를 사용한다.
- 렌더링 위치와 셀 색상이 더 중요하면 `data-pptx-table-mode="boxy"`를 사용한다. 이 경우 셀은 개별 editable box에 가까우며, PowerPoint의 행/열 편집성은 `native`보다 낮다.
- 복잡한 배경 장식은 표 밖의 raster background에 두고, 표 자체는 단순하게 유지한다.

### 매트릭스

- 2x2, 우선순위, risk/value 매트릭스는 CSS grid 또는 작은 `<table>`로 만든다.
- 축 라벨, 사분면 이름, 점수 숫자는 `data-pptx-native="text"`로 둔다.
- 사분면 배경은 단순 shape가 아니면 `data-pptx-editability="background-only"`로 둔다.
- 원형 점, 후보 위치 마커는 `data-pptx-native="shape"` 또는 `shape text`로 분리한다.

### 한 장 요약

- 상단: 제목과 짧은 결론.
- 중앙: 비교표 또는 매트릭스.
- 우측/하단: 추천안, 조건, 다음 액션 2~3개.
- 요약 문장은 표 셀 안에 밀어 넣지 말고 native callout으로 뺀다.

### 아이콘/숫자 강조

- 체크/주의/제외 같은 단순 기호는 텍스트 glyph로 두고 `data-pptx-native="text"`를 적용한다.
- 점수, 순위, 가격, 증감률은 큰 숫자와 짧은 라벨을 분리한다.
- 추천 옵션은 셀 전체 배경보다 얇은 border, badge, header tint로 강조한다.
- 아이콘 폰트, remote SVG 아이콘, 복잡한 inline SVG는 preview 차이가 크므로 raster로 둔다.

## Native/Raster 권장

- 기본 export: `--mode=hybrid --fallback=balanced --preview-safe=true`.
- 표 편집이 중요하면 `<table data-pptx-native="table" data-pptx-table-mode="native">`.
- 표 geometry가 중요하면 `data-pptx-table-mode="boxy"` 또는 CLI `--table-mode=boxy`.
- Codex/PowerPoint preview가 불안정하면 `--preview-safe=true`로 native chart/table 생성을 줄인다.
- 제목, 열 헤더 밖의 주석, 추천 배지, 핵심 숫자는 `data-pptx-native="text"` 또는 `shape text`.
- 장식 배경, gradient panel, shadow, glow, texture는 `data-pptx-editability="background-only"`.
- 정확한 시각 품질이 더 중요하면 표를 `data-pptx-table-mode="raster"`로 두고 핵심 라벨만 native로 분리한다.

## 피해야 할 CSS/구조

- nested table, cell 안의 absolute layout, cell 안의 flex wrap 카드 묶음.
- `rowspan`/`colspan`을 과하게 섞은 비정형 표.
- `border-spacing`, `box-shadow`를 셀마다 많이 주는 구조.
- `filter`, `backdrop-filter`, `mix-blend-mode`, `mask`, `clip-path`, 3D transform.
- `vw`, `vh`, `clamp()` 기반 font-size나 column width.
- hover/animation/scroll 영역, sticky header, overflow table.
- remote font/icon 의존. 특히 한국어는 local 또는 bundled font를 우선한다.
- 표 안에 긴 문단, 여러 줄 bullet, SVG text를 넣는 구조.

## 짧은 패턴 예시

```html
<section class="slide" data-pptx-slide>
  <h1 data-pptx-native="text">옵션 비교 및 추천안</h1>
  <table class="compare" data-pptx-native="table" data-pptx-table-mode="boxy">
    <colgroup><col style="width:26%"><col><col><col></colgroup>
    <tr><th>기준</th><th>Option A</th><th class="pick">Option B</th><th>Option C</th></tr>
    <tr><td>비용</td><td>중간</td><td class="pick">낮음</td><td>높음</td></tr>
    <tr><td>출시 속도</td><td>6주</td><td class="pick">3주</td><td>8주</td></tr>
  </table>
  <div class="badge" data-pptx-native="shape text">Recommended: Option B</div>
</section>
```

```css
@page { size: 13.333333in 7.5in; margin: 0; }
.slide { width:1280px; height:720px; position:relative; overflow:hidden; padding:48px 64px; box-sizing:border-box; font-family:Pretendard, "Noto Sans KR", "Malgun Gothic", Arial, sans-serif; }
h1, h2, p { margin:0; }
h1 { margin:0 0 28px; font-size:34px; line-height:1.15; }
.compare { width:100%; table-layout:fixed; border-collapse:collapse; font-size:16px; }
.compare th, .compare td { height:58px; padding:0 14px; border:1px solid #cbd5e1; text-align:left; }
.compare th { background:#0f172a; color:white; }
.compare .pick { background:#e8f7ef; }
.badge { position:absolute; right:64px; bottom:44px; width:224px; height:38px; line-height:38px; text-align:center; border-radius:6px; background:#16a34a; color:white; font-weight:700; }
```
