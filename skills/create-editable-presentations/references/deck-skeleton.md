# Deck Skeleton

Use this skeleton when creating a new PPTX-ready HTML deck. Keep it fixed at `1280x720`; do not convert it into responsive web slides.

```html
<!DOCTYPE html>
<html lang="en" class="theme-light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Deck Title</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    :root {
      --slide-w: 1280px;
      --slide-h: 720px;
      --bg: #f6f8fb;
      --surface: #ffffff;
      --surface-muted: #eef3f7;
      --line: rgba(20, 31, 48, 0.12);
      --text: #142033;
      --muted: #617086;
      --accent: #146c94;
      --accent-2: #b45309;
      --positive: #16815f;
      --negative: #c2415d;
      --warning: #b7791f;
      --font: "Aptos", "Segoe UI", Arial, sans-serif;
      --font-ko: Pretendard, "Noto Sans KR", "Malgun Gothic", Arial, sans-serif;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--text);
      font-family: var(--font);
    }
    body {
      display: grid;
      place-items: center;
      gap: 24px;
      padding: 24px;
    }
    h1, h2, h3, p { margin: 0; }
    [data-pptx-line] { display: block; }
    .slide {
      width: var(--slide-w);
      height: var(--slide-h);
      position: relative;
      overflow: hidden;
      background: linear-gradient(135deg, #ffffff 0%, #f7fafc 60%, #eef4f8 100%);
      border: 1px solid var(--line);
    }
    :lang(ko) { font-family: var(--font-ko); word-break: keep-all; }
    .heading {
      position: absolute;
      left: 72px;
      top: 58px;
      right: 72px;
    }
    .slide-title {
      font-size: 42px;
      line-height: 1.22;
      font-weight: 800;
      letter-spacing: 0;
    }
    .takeaway {
      margin-top: 16px;
      font-size: 23px;
      line-height: 1.45;
      color: var(--muted);
    }
    .footer {
      position: absolute;
      left: 72px;
      right: 72px;
      bottom: 26px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 24px;
      font-size: 15px;
      line-height: 1.35;
      color: var(--muted);
      border-top: 1px solid var(--line);
      padding-top: 10px;
    }
    .source-note {
      max-width: 860px;
    }
    .page-num { font-variant-numeric: tabular-nums; }
    @page {
      size: 13.333333in 7.5in;
      margin: 0;
    }
    @media print {
      body {
        margin: 0 !important;
        padding: 0 !important;
        background: white;
        display: block;
      }
      .slide {
        width: 13.333333in !important;
        height: 7.5in !important;
        break-after: page;
        page-break-after: always;
        overflow: hidden !important;
        border: 0;
      }
      .slide:last-child {
        break-after: auto;
        page-break-after: auto;
      }
      * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
  </style>
</head>
<body>
  <section class="slide" data-pptx-slide aria-label="Executive Summary">
    <header class="heading">
      <h1 class="slide-title" data-deck-id="s1-title" data-deck-native="text" data-deck-editability="required" data-pptx-text-mode="lines">
        <span data-pptx-line>Recommendation headline goes here</span>
      </h1>
      <p class="takeaway" data-deck-id="s1-takeaway" data-deck-native="text" data-deck-editability="required">
        One sentence takeaway supported by the source material.
      </p>
    </header>

    <div class="footer">
      <span class="source-note" data-deck-id="s1-source" data-deck-native="text" data-deck-editability="required">Source: Source name, section/page/date</span>
      <span class="page-num" data-deck-id="s1-page" data-deck-native="text" data-deck-editability="required">1</span>
    </div>
  </section>
</body>
</html>
```

## Native Annotation Examples

Editable title:

```html
<h1 data-deck-id="example-title" data-deck-native="text" data-deck-editability="required">Operating margin recovered in Q4</h1>
```

Editable metric:

```html
<strong data-deck-id="example-metric" data-deck-native="text" data-deck-editability="required">18.4%</strong>
```

Editable simple shape:

```html
<div class="risk-badge" data-deck-id="example-risk-badge" data-deck-native="shape text" data-deck-editability="preferred">Medium risk</div>
```

Editable table:

```html
<table data-deck-id="example-table" data-deck-native="table" data-deck-editability="required" data-pptx-table-mode="native">...</table>
```

Raster-only complex visual:

```html
<div class="decorative-map" data-deck-id="example-map-visual" data-deck-native="raster" data-deck-editability="visual">...</div>
```
