# Coordinate Model

The exporter treats the browser as the only authoritative layout engine.

## Coordinate Spaces

### HTML / Chromium

`getBoundingClientRect()` returns a DOMRect in CSS px. It is viewport-relative and includes padding and border. It reflects final layout after flex, grid, clamp, font loading, intrinsic image sizing, and transforms.

### PPTX / PptxGenJS

PptxGenJS positions objects in inches:

```js
slide.addText('Title', { x: 1, y: 1, w: 6, h: 1 });
slide.addImage({ path: 'bg.png', x: 0, y: 0, w: 13.333333, h: 7.5 });
```

## Conversion Formula

For each slide:

```js
xIn = ((elementRect.left - slideRect.left) / slideRect.width) * pptxSlideWidthIn;
yIn = ((elementRect.top - slideRect.top) / slideRect.height) * pptxSlideHeightIn;
wIn = (elementRect.width / slideRect.width) * pptxSlideWidthIn;
hIn = (elementRect.height / slideRect.height) * pptxSlideHeightIn;
```

Do not use screenshot pixel dimensions for coordinates. A screenshot may be 2x or 3x retina; DOMRect is still CSS px.

## Recommended Default Size

Use this invariant pair:

```text
HTML viewport: 1280 × 720 CSS px
PPTX layout:   13.333333 × 7.5 inches
```

This corresponds to the CSS absolute unit relation `96 CSS px = 1 inch`. The exporter still normalizes by slide rect, so other 16:9 sizes work if the same aspect ratio is preserved.

## Background Screenshot Rule

In hybrid mode:

1. Render slide normally.
2. Extract DOMRect manifest for native elements.
3. Add `html.pptx-bg-capture`.
4. Hide native elements with `visibility: hidden`, not `display: none`.
5. Screenshot the slide as raster background.
6. Insert screenshot full-bleed into PPTX.
7. Draw native objects on top using manifest coordinates.

The screenshot and native overlay now share the same slide coordinate system.

## Text Size Conversion

CSS font size is px. PowerPoint font size is pt.

```js
fontSizePt = cssFontSizePx * 72 / 96;
fontSizePt = cssFontSizePx * 0.75;
```

Use `data-pptx-font-scale` for small font-metric corrections:

```html
<h1 data-pptx-native="text" data-pptx-font-scale="0.98">Title</h1>
```

## Correction Attributes

Corrections are applied in CSS px before conversion to inches:

```html
<h2 data-pptx-native="text" data-pptx-dy-px="-2" data-pptx-dh-px="4">
  Fine tuned title
</h2>
```

This keeps adjustments intuitive because they match what you see in Chromium dev tools.
