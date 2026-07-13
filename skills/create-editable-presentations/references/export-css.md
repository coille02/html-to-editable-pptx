# Export CSS

Add this CSS to decks that will be exported.

```css
:root {
  --slide-w: 1280px;
  --slide-h: 720px;
}

html, body {
  margin: 0;
  padding: 0;
}

.slide {
  width: var(--slide-w);
  height: var(--slide-h);
  position: relative;
  overflow: hidden;
}

[data-pptx-line] {
  display: block;
}

@page {
  size: 13.333333in 7.5in;
  margin: 0;
}

@media print {
  body {
    margin: 0 !important;
    background: white;
  }

  .slide {
    width: 13.333333in !important;
    height: 7.5in !important;
    break-after: page;
    page-break-after: always;
    overflow: hidden !important;
  }

  .slide:last-child {
    break-after: auto;
    page-break-after: auto;
  }

  .viz-menu,
  .slide-nav,
  .theme-toggle,
  .progress-bar,
  [data-export-hide] {
    display: none !important;
  }

  * {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
}
```

The exporter injects stronger export CSS at runtime, but adding these rules to the HTML makes browser print preview more predictable.

## Selector Safety

When adding export, print, or PPTX-capture CSS, target only actual deck containers and slide elements. Avoid broad overrides on generic classes such as `.reveal`, `.animate`, `.card`, `.panel`, or `.slides` unless they are scoped to the exact deck framework container.

Unsafe:

```css
html.pdf-export .reveal {
  width: 13.333333in !important;
}

html.pptx-export .reveal {
  width: 1280px !important;
}
```

Safe:

```css
html.pdf-export .slides-container,
html.pdf-export body > .reveal > .slides {
  width: 13.333333in !important;
}

html.pptx-export .slides-container,
html.pptx-export body > .reveal > .slides {
  width: 1280px !important;
}
```

Existing HTML decks may use `.reveal` or `.animate` on normal cards and rows. Broad export overrides can make those cards page-width, causing right-edge clipping or column overlap in exported PDF and off-slide native-object coordinates in exported PPTX even when HTML screenshots look correct.
