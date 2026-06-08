# Style Profile: Infographic One-Pager

인포그래픽, 한 장 요약, 개념 설명, 제품/정책/프로그램 소개, 핵심 수치와 메시지를 함께 보여주는 executive one-pager에 선택한다.

이 프로필은 Visualize식의 시각적 밀도와 계층감을 참고하되, HTML->PDF/PPTX exporter에서는 PowerPoint preview와 부분 편집 가능성을 우선한다. 복잡한 일러스트는 raster에 맡기고, 제목/숫자/짧은 라벨/단순 도형만 native로 만든다.

## 선택 기준

- 하나의 주제에 대해 "무엇이 중요한가"를 한 장에서 이해시켜야 한다.
- 숫자, 아이콘, 짧은 설명, 미니 흐름, 작은 비교 영역이 섞인다.
- 발표자가 PowerPoint에서 제목, 수치, 라벨, 콜아웃 문구를 고칠 가능성이 높다.
- 완전한 데이터 테이블보다 스캔성, 메시지 우선순위, 시각적 리듬이 중요하다.

피해야 할 경우:

- 실제 행/열 편집이 필요한 큰 표가 중심이다. 그때는 comparison table profile을 사용한다.
- 순차 단계가 6개 이상인 상세 프로세스다. 그때는 process/roadmap profile이 더 적합하다.
- 작은 글씨와 복잡한 주석이 많은 보고서 요약이다.

## 1280x720 레이아웃 규칙

- `.slide`는 1280x720 고정, `position: relative`, `overflow: hidden`을 사용한다.
- 안전 여백은 좌우 56~72px, 상단 40~56px, 하단 36~48px로 둔다.
- 첫 화면에 모든 핵심 정보가 들어가야 하므로 scroll, sticky, responsive breakpoint를 사용하지 않는다.
- 제목은 32~44px, 섹션 라벨은 13~16px, 본문은 15~20px, 큰 숫자는 38~72px 안에서 유지한다.
- 권장 구조는 상단 제목 1줄, 중앙 hero 영역, 하단/우측 보조 정보 3~5개 블록이다.
- 정보 블록은 3열 grid, 2x2 matrix, 좌측 narrative + 우측 metric stack 중 하나를 선택한다.
- 각 블록 사이 간격은 18~28px, 내부 padding은 16~24px로 고정한다.
- native text가 재줄바꿈되어도 겹치지 않도록 모든 텍스트 박스 높이에 여유를 둔다.

## 표현 패턴

### 한 장 요약

- 상단: 주제명과 한 문장 결론.
- 중앙: 가장 중요한 숫자, 상태, 또는 mini diagram.
- 하단: 3개의 근거, 리스크, 다음 액션.
- 문장은 짧게 유지하고, 긴 설명은 2줄 명시 line으로 쪼갠다.

### 아이콘/숫자 강조

- 큰 숫자는 `strong` 또는 별도 `div`로 분리하고 `data-pptx-native="text"`를 적용한다.
- 아이콘은 단순 glyph, local SVG image, 또는 raster background 중 하나로 선택한다.
- 원형 번호, 단계 pill, status badge는 `data-pptx-native="shape text"`로 만든다.
- 숫자와 라벨은 한 요소에 섞기보다 별도 native text로 두면 PowerPoint 수정이 안정적이다.

### 비교표

- 작은 비교는 2~3열 미니 표로 제한한다.
- 실제 표 편집이 필요하면 `<table data-pptx-native="table" data-pptx-table-mode="native">`.
- 시각 위치가 더 중요하면 `data-pptx-table-mode="boxy"`로 둔다.
- 표 안에는 짧은 단어, 수치, 체크 표시만 넣고 문단은 밖으로 뺀다.

### 매트릭스

- 2x2 priority, impact/effort, maturity matrix는 one-pager의 보조 설명으로 적합하다.
- 축, 사분면 제목, 마커 라벨은 native text로 만든다.
- 복잡한 배경 gradient, 곡선, decorative grid는 raster background로 둔다.
- 마커는 `data-pptx-native="shape"`로 두고, 설명은 별도 native text로 둔다.

## Native/Raster 권장

- 기본 export: `--mode=hybrid --fallback=balanced --preview-safe=true`.
- 제목, 큰 숫자, 짧은 라벨, badge, callout은 `data-pptx-native="text"` 또는 `shape text`.
- 단순 카드/구분선/마커는 `data-pptx-native="shape"`로 만들 수 있다.
- 복잡한 illustration, gradient mesh, glow, photo crop, SVG diagram은 raster background에 둔다.
- 복잡한 카드 container는 `data-pptx-editability="background-only"`로 두고 내부 핵심 텍스트만 native로 분리한다.
- table이 들어가면 table별 `data-pptx-table-mode`를 명시한다.
- preview가 깨지는 환경에서는 `--preview-safe=true`를 기본으로 유지하고, 필요할 때 `--bg-native=keep`을 별도 QA한다.
- native overlay가 배경에서 사라지면 안 되는 중요 요소는 제한적으로 `data-pptx-bg-keep="true"`를 검토한다.

## 피해야 할 CSS/구조

- text를 SVG/path 안에 넣어 편집 불가능하게 만드는 구조.
- remote icon font, webfont-only Korean font, 외부 이미지 URL 의존.
- `filter`, `backdrop-filter`, `mix-blend-mode`, `mask`, `clip-path`, 3D transform.
- animation, parallax, hover state, scroll container.
- `vw`, `vh`, `clamp()`로 font-size나 grid gap을 결정하는 구조.
- absolute 요소가 서로 겹치는 장식형 레이어를 native로 만들려는 시도.
- 하나의 카드 안에 또 다른 카드들을 넣는 nested card 구조.
- PPTX native로 재현할 수 없는 shadow/glass 효과를 편집 가능한 shape처럼 기대하는 것.

## 짧은 패턴 예시

```html
<section class="slide onepager" data-pptx-slide>
  <h1 data-pptx-native="text">운영 효율 개선 요약</h1>
  <div class="hero" data-pptx-editability="background-only">
    <strong data-pptx-native="text">27%</strong>
    <span data-pptx-native="text">cycle time reduction</span>
  </div>
  <div class="facts">
    <div class="fact" data-pptx-native="shape text">1. 자동 분류</div>
    <div class="fact" data-pptx-native="shape text">2. 예외 검토</div>
    <div class="fact" data-pptx-native="shape text">3. 주간 리포트</div>
  </div>
</section>
```

```css
@page { size: 13.333333in 7.5in; margin: 0; }
.slide { width:1280px; height:720px; position:relative; overflow:hidden; padding:48px 64px; box-sizing:border-box; font-family:Pretendard, "Noto Sans KR", "Malgun Gothic", Arial, sans-serif; }
h1, h2, p { margin:0; }
h1 { margin:0; font-size:38px; line-height:1.12; }
.hero { position:absolute; left:64px; top:140px; width:520px; height:330px; border-radius:8px; background:linear-gradient(135deg,#e0f2fe,#f8fafc); padding:34px; }
.hero strong { display:block; font-size:70px; line-height:1; color:#0f766e; }
.hero span { display:block; margin-top:14px; font-size:21px; color:#334155; }
.facts { position:absolute; right:64px; top:150px; width:520px; display:grid; gap:18px; }
.fact { width:520px; height:84px; box-sizing:border-box; padding:0 24px; line-height:84px; border-radius:6px; background:#111827; color:white; font-size:22px; font-weight:700; }
```
