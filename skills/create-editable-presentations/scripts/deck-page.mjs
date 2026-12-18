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
    function transparentBox(el) {
      const style = getComputedStyle(el);
      return style.opacity === '0' && style.display !== 'contents';
    }

    function painted(el) {
      // checkVisibility({ checkOpacity: true }) also rejects descendants
      // of transparent display:contents wrappers, even though they paint.
      if (!el.checkVisibility()) return false;
      for (let node = el; node; node = node.parentElement) {
        if (transparentBox(node)) return false;
      }
      return true;
    }

    function rendered(el) {
      // A display:contents wrapper paints no box. Check the text's visibility
      // separately from opacity and content containment on its enclosing box.
      if (getComputedStyle(el).visibility !== 'visible') return false;
      while (el && getComputedStyle(el).display === 'contents') el = el.parentElement;
      if (!el || !painted(el)) return false;
      const style = getComputedStyle(el);
      return style.display === 'inline' || style.contentVisibility !== 'hidden';
    }

    function visibleBox(el) {
      const box = el.getBoundingClientRect();
      return box.width > 0.2 && box.height > 0.2 && painted(el) &&
        (getComputedStyle(el).visibility === 'visible' || Boolean(el.innerText?.trim()));
    }

    function textOf(el) {
      if (!painted(el)) return '';
      const explicit = el.getAttribute('data-pptx-text');
      if (explicit) return explicit;
      // innerText handles whitespace, text-transform and hidden content, but
      // includes transparent boxes. Mask their subtrees without changing layout.
      const masked = new Map();
      for (const child of el.querySelectorAll('*')) {
        if (masked.has(child.parentElement) || transparentBox(child)) {
          masked.set(child, child.getAttribute('style'));
        }
      }
      try {
        for (const [child, style] of masked) {
          child.setAttribute('style', `${style ?? ''};visibility:hidden !important`);
        }
        return (el.innerText ?? el.textContent).trim().replace(/\n{3,}/g, '\n\n');
      } finally {
        for (const [child, style] of masked) {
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
    return Object.assign(inspectLines, { visibleBox, textOf, rendered });
  });
}

// CSS attribute selectors, titles and paths can themselves contain '='.
export function splitOption(arg) {
  const separator = arg.indexOf('=');
  return separator < 0 ? [arg.slice(2), 'true'] : [arg.slice(2, separator), arg.slice(separator + 1)];
}
