// These helpers are serialized by Playwright. Keep page callbacks self-contained.
export async function prepareDeckPage(page, theme = 'keep') {
  await page.evaluate(async (theme) => {
    if (theme !== 'keep') {
      document.documentElement.classList.remove('theme-light', 'theme-dark');
      document.documentElement.classList.add(`theme-${theme}`);
      try { localStorage.setItem('viz-theme', theme); } catch {}
      try { window.applyTheme?.(theme); } catch {}
      try { window.onThemeChange?.(); } catch {}
    }

    // Offscreen lazy images may never load in a fixed viewport. Preserve
    // author-supplied handlers and the original attribute for CSS selectors.
    await Promise.all(Array.from(document.images, async (img, index) => {
      if (img.complete) return;
      const loading = img.getAttribute('loading');
      const lazy = img.loading === 'lazy';
      await new Promise((resolve, reject) => {
        const done = (event) => {
          clearTimeout(timer);
          img.removeEventListener('load', done, true);
          img.removeEventListener('error', done, true);
          if (event) resolve();
          else reject(new Error(`Timed out after 30s waiting for image ${img.id || index + 1}`));
        };
        // Capture before an authored handler can stop propagation.
        const timer = setTimeout(done, 30_000);
        img.addEventListener('load', done, true);
        img.addEventListener('error', done, true);
        if (lazy) img.loading = 'eager';
      });
      if (lazy && img.loading === 'eager') img.setAttribute('loading', loading);
    }));
    await document.fonts.ready;
  }, theme);
}

export async function waitForDeckRender(page, hookDelayMs) {
  await page.evaluate(async (delay) => {
    // Keep the existing grace period for scripts, Reveal, theme callbacks
    // and inline event handlers. Static slides only need a layout frame.
    if (window.Reveal || window.onThemeChange || window.applyTheme || window.onresize ||
        document.querySelector('script, [onload], [onresize], [onerror], iframe, object, embed')) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    } else {
      await new Promise(requestAnimationFrame);
    }
    await document.fonts.ready;
  }, hookDelayMs);
}

// The two exporters and strict QA must agree on the exact set of emitted
// lines. A page-scoped handle shares this logic with candidate selection and capture.
export function createLineInspector(page) {
  return page.evaluateHandle(() => {
    function transparent(color) {
      return /^rgba\([^)]*, 0\)$|\/ 0\)$/.test(color);
    }

    function clippedBackground(style, parent) {
      if (style.backgroundClip === 'text' && (style.backgroundImage !== 'none' || !transparent(style.backgroundColor))) {
        return style.backgroundColor;
      }
      // Chromium includes in-flow descendant glyphs in a text-clipped background.
      if (parent && style.position === 'static') return clippedBackground(getComputedStyle(parent), parent.parentElement);
    }

    function textPaint(el, style = getComputedStyle(el)) {
      // Chromium resolves the default -webkit-text-fill-color to currentColor.
      if (!transparent(style.webkitTextFillColor)) return style.webkitTextFillColor;
      if (parseFloat(style.webkitTextStrokeWidth) > 0 && !transparent(style.webkitTextStrokeColor)) return style.webkitTextStrokeColor;
      return clippedBackground(style, el.parentElement) ||
        style.textShadow.match(/[a-z-]+\([^)]+\)/gi)?.find(color => !transparent(color));
    }

    function emptyInset(style, el) {
      const inset = style.clipPath.match(/^inset\(([^()]+)\)/);
      if (!inset) return false;
      const [top, right = top, bottom = top, left = right] = inset[1].split(' round ')[0].split(' ');
      // Insets are computed before transforms. Chromium exposes the used
      // dimensions of generated boxes even when there is no DOM element.
      const width = el?.offsetWidth ?? parseFloat(style.width);
      const height = el?.offsetHeight ?? parseFloat(style.height);
      const percent = (v, size) => v.endsWith('%') ? parseFloat(v) : v === '0px' ? 0 : 100 * parseFloat(v) / size;
      return percent(top, height) + percent(bottom, height) >= 100 ||
        percent(left, width) + percent(right, width) >= 100;
    }

    function painted(el) {
      // checkVisibility({ checkOpacity: true }) also rejects descendants
      // of transparent display:contents wrappers, even though they paint.
      if (!el.checkVisibility()) return false;
      for (let node = el; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.display === 'contents') continue;
        if (style.opacity === '0' || emptyInset(style, node)) return false;
        if (style.display !== 'inline' && ((style.overflowX !== 'visible' && style.width === '0px') ||
          (style.overflowY !== 'visible' && style.height === '0px'))) return false;
      }
      return true;
    }

    function rendered(el, textStyle = getComputedStyle(el)) {
      // A display:contents wrapper paints no box. Check the text's visibility
      // separately from opacity and content containment on its enclosing box.
      if (textStyle.fontSize === '0px' || textStyle.visibility !== 'visible' || !textPaint(el, textStyle)) return false;
      while (el && getComputedStyle(el).display === 'contents') el = el.parentElement;
      if (!el || !painted(el)) return false;
      const style = getComputedStyle(el);
      return style.display === 'inline' || style.contentVisibility !== 'hidden';
    }

    function textColor(el) {
      const fill = textPaint(el);
      if (fill) return fill;
      // A transparent owner can still contain a visible child on a dark background.
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.data.trim() && rendered(node.parentElement)) return textPaint(node.parentElement);
      }
    }

    function visibleBox(el) {
      const box = el.getBoundingClientRect();
      return box.width > 0.2 && box.height > 0.2 && painted(el) &&
        (getComputedStyle(el).visibility === 'visible' || Boolean(el.innerText?.trim()));
    }

    function textOf(el) {
      if (!painted(el)) return '';
      const explicit = el.getAttribute('data-pptx-text');
      if (explicit && !el.matches('td,th,caption') && rendered(el)) return explicit;
      // innerText handles whitespace, text-transform and hidden content, but
      // includes transparent text. Compute overrides before changing inherited visibility.
      const masked = new Map();
      for (const child of [el, ...el.querySelectorAll('*')]) {
        if (getComputedStyle(child).visibility !== 'visible') continue;
        const visibility = rendered(child) ? 'visible' : 'hidden';
        if (visibility === 'visible' && masked.get(child.parentElement)?.visibility !== 'hidden') continue;
        masked.set(child, { style: child.getAttribute('style'), visibility });
      }
      try {
        for (const [child, { style, visibility }] of masked) {
          child.setAttribute('style', `${style ?? ''};visibility:${visibility} !important`);
        }
        return (el.innerText ?? el.textContent).trim().replace(/\n{3,}/g, '\n\n');
      } finally {
        for (const [child, { style }] of masked) {
          if (style === null) child.removeAttribute('style');
          else child.setAttribute('style', style);
        }
      }
    }

    function inspectLines(owner) {
      const lines = Array.from(owner.querySelectorAll('[data-pptx-line], .pptx-line'))
        .filter((line) => visibleBox(line) && textOf(line).trim());
      // No usable markers already means a single native text box.
      if (!lines.length) return { lines };
      const marked = new Set(lines);
      const walker = document.createTreeWalker(owner, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.data.trim()) continue;
        if (!rendered(node.parentElement)) continue;
        let count = 0;
        for (let el = node.parentElement; el !== owner; el = el.parentElement) {
          if (marked.has(el)) count++;
        }
        if (count === 1) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        if (!Array.from(range.getClientRects()).some((r) => r.width > 0 && r.height > 0)) continue;
        const problem = count ? 'nested line markers' : 'text outside line markers';
        return { lines: [], issue: `${problem} near "${node.data.trim().slice(0, 40)}"` };
      }
      return { lines };
    }
    function generatedVisible(el, style) {
      if (style.display === 'none' || style.opacity === '0') return false;
      if ((style.width === '0px' && style.overflowX !== 'visible') ||
        (style.height === '0px' && style.overflowY !== 'visible')) return false;
      return !emptyInset(style) && rendered(el, style);
    }
    return Object.assign(inspectLines, { visibleBox, textOf, rendered, textColor, generatedVisible });
  });
}

// innerText and Range omit generated text. During measurement only, replace
// in-flow CSS strings with DOM text so line QA, the independent
// text snapshot and both exporters see the same signs, units and labels.
export async function readDeckText(page, reader, options) {
  if (!options.inspectLines || options.exportMode === 'image') return page.evaluate(reader, options);
  const restore = await page.evaluateHandle(({ selector, index, inspectLines }) => {
    const slides = document.querySelectorAll(selector);
    const roots = index === undefined ? slides : [slides[index]];
    const records = [];
    for (const slide of roots) {
      for (const el of [slide, ...slide.querySelectorAll('*')]) {
        // Native chart labels come from the chart specification.
        if (el.closest('[data-pptx-chart], [data-deck-native~="chart"], [data-pptx-native~="chart"]')) continue;
        for (const side of ['before', 'after']) {
          const css = getComputedStyle(el, '::' + side);
          const value = css.content;
          if (value === 'none' || value === 'normal' || value === '""' || value.startsWith('url(')) continue;
          if (!inspectLines.generatedVisible(el, css)) continue;
          let text;
          try { text = JSON.parse(value); } catch { /* counters and other nonliteral CSS */ }
          if (typeof text !== 'string' || css.position === 'absolute' || css.position === 'fixed') {
            const owner = el.closest('[data-deck-id], [data-pptx-id]');
            const id = owner?.dataset.deckId || owner?.dataset.pptxId || el.tagName;
            throw new Error(`pptx.generated-text: ${id}::${side} needs an explicit editable text element.`);
          }
          const attr = 'data-deck-read-' + side;
          let node;
          if (inspectLines.rendered(el) && css.textTransform === getComputedStyle(el).textTransform) {
            node = document.createTextNode(text);
          } else {
            // Preserve independent fill and casing, including unit symbols.
            node = document.createElement('span');
            node.style.cssText = `visibility:visible;color:${css.color};-webkit-text-fill-color:${css.webkitTextFillColor}`;
            node.style.textTransform = css.textTransform;
            node.textContent = text;
          }
          records.push({ el, side, attr, original: el.getAttribute(attr), node });
        }
      }
    }
    if (!records.length) return null;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('[data-deck-read-before]::before, [data-deck-read-after]::after { content:none !important }');
    document.adoptedStyleSheets.push(sheet);
    for (const { el, side, attr, node } of records) {
      el.setAttribute(attr, '');
      if (side === 'before') el.prepend(node);
      else el.append(node);
    }
    return () => {
      for (const { el, attr, original, node } of records) {
        node.remove();
        if (original === null) el.removeAttribute(attr);
        else el.setAttribute(attr, original);
      }
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet);
    };
  }, { selector: options.selector, index: options.index, inspectLines: options.inspectLines });
  try {
    return await page.evaluate(reader, options);
  } finally {
    await restore.evaluate(undo => undo?.());
    await restore.dispose();
  }
}

// CSS attribute selectors, titles and paths can themselves contain '='.
export function splitOption(arg) {
  const separator = arg.indexOf('=');
  return separator < 0 ? [arg.slice(2), 'true'] : [arg.slice(2, separator), arg.slice(separator + 1)];
}

export const DEFAULT_PPTX_SIZE = { width: 13.333333, height: 7.5 }; // 1280/96 × 720/96

export function scopeSelector(selector, prefix, suffix = '') {
  return selector
    .split(',')
    .map((part) => `${prefix} ${part.trim()}${suffix}`)
    .join(', ');
}

export async function addPdfPreviewCss(page, {
  selector, pptxWidth = DEFAULT_PPTX_SIZE.width, pptxHeight = DEFAULT_PPTX_SIZE.height,
}) {
  const scoped = scopeSelector(selector, 'html.pdf-export');
  await page.addStyleTag({ content: `
    @page { size: ${pptxWidth}in ${pptxHeight}in; margin: 0; }
    @media print {
      html.pdf-export,
      html.pdf-export body {
        margin: 0 !important;
        padding: 0 !important;
        width: ${pptxWidth}in !important;
        min-height: ${pptxHeight}in !important;
        overflow: visible !important;
        background: var(--bg, #ffffff) !important;
      }
      html.pdf-export .viz-menu,
      html.pdf-export .slide-nav,
      html.pdf-export .theme-toggle,
      html.pdf-export .progress-bar,
      html.pdf-export .keyboard-hint,
      html.pdf-export [data-export-hide] { display: none !important; }
      html.pdf-export .slides-container,
      html.pdf-export body > .reveal,
      html.pdf-export body > .reveal > .slides {
        position: static !important;
        transform: none !important;
        zoom: 1 !important;
        width: ${pptxWidth}in !important;
        height: auto !important;
        overflow: visible !important;
      }
      ${scoped} {
        position: relative !important;
        inset: auto !important;
        left: auto !important;
        top: auto !important;
        width: ${pptxWidth}in !important;
        height: ${pptxHeight}in !important;
        min-height: ${pptxHeight}in !important;
        max-height: ${pptxHeight}in !important;
        transform: none !important;
        zoom: 1 !important;
        opacity: 1 !important;
        visibility: visible !important;
        pointer-events: auto !important;
        overflow: hidden !important;
        break-after: page;
        page-break-after: always;
      }
      ${scopeSelector(selector, 'html.pdf-export', ':last-child')} { break-after: auto; page-break-after: auto; }
      html.pdf-export * {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        animation: none !important;
        transition: none !important;
      }
    }
  ` });

  await page.evaluate(() => document.documentElement.classList.add('pdf-export'));
  await page.emulateMedia({ media: 'print' });
}
