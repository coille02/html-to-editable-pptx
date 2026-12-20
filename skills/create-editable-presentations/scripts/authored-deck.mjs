import { launchChromium } from './browser-options.mjs';

// For trusted authored material only. Keep the same resource policy when the
// static copy is reopened from disk by the screenshot and export commands.
export async function authoredDeck(markup, plan, expected) {
  if (!['ko', 'en'].includes(plan?.lang) || !Array.isArray(plan.slides) ||
      !Number.isSafeInteger(expected) || expected < 1 || plan.slides.length !== expected ||
      !plan.slides.every(s => typeof s?.layout === 'string' && s.layout.trim())) {
    throw Error('Supply a ko/en storyboard with one nonempty layout per expected slide.');
  }
  for (const [i, slide] of plan.slides.entries()) {
    if ((slide.page !== undefined && slide.page !== i + 1) ||
        (slide.candidates !== undefined && (!Array.isArray(slide.candidates) || !slide.candidates.includes(slide.layout)))) {
      throw Error('Check storyboard order and layout candidates on slide ' + (i + 1));
    }
  }
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">`;
  const html = '<!doctype html><meta charset="utf-8">' + csp + markup.replace(/^\s*<!doctype\s+html\s*>/i, '');
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ javaScriptEnabled: false, serviceWorkers: 'block' });
    await page.route('**/*', route => route.abort());
    await page.setContent(html, { timeout: 15000 });
    const layouts = await page.evaluate(() => {
      const fail = () => { throw Error('Use static HTML with inline CSS and embedded data assets.'); };
      if (document.querySelector('script,base,iframe,object,embed,frame,link,meta[http-equiv="refresh" i],form,[srcset]')) fail();
      for (const el of document.querySelectorAll('*')) {
        for (const {name, value} of el.attributes) {
          if (/^on/i.test(name)) fail();
          if (/^(?:src|href|xlink:href|poster|background)$/i.test(name) && !/^(?:data:|#)/i.test(value.trim())) fail();
        }
        const css = el.localName === 'style' ? el.textContent : el.getAttribute('style');
        if (css && (/@import\b|image-set\s*\(/i.test(css) ||
            [...css.matchAll(/url\(\s*['"]?([^'")]+)/gi)].some(m => !/^(?:data:|#)/i.test(m[1].trim())))) fail();
      }
      return [...document.querySelectorAll('[data-pptx-slide]')].map(s => s.dataset.layout);
    });
    if (layouts.length !== expected) throw Error('HTML and storyboard have different slide counts.');
    layouts.forEach((layout, i) => {
      if (layout !== plan.slides[i].layout) throw Error('Storyboard and data-layout differ on slide ' + (i + 1));
    });
    return html;
  } finally {
    await browser.close();
  }
}

export async function normalizeChartBooks(zip, JSZip) {
  // For one level of category labels, preserve the Excel
  // range and cached values in the single-level OOXML representation.
  for(const file of zip.file(/^ppt\/charts\/chart\d+\.xml$/)){
    const xml=await file.async('string');
    const updated=xml.replace(/<c:multiLvlStrRef>[\s\S]*?<\/c:multiLvlStrRef>/g,ref=>{
      if((ref.match(/<c:lvl>/g)||[]).length!==1)return ref;
      return ref.replaceAll('multiLvlStrRef','strRef').replaceAll('multiLvlStrCache','strCache')
                .replaceAll('<c:lvl>','').replaceAll('</c:lvl>','');
    });
    zip.file(file.name,updated);
  }
  // Write an explicit default font/style for the data sheet of each native chart.
  for(const part of zip.file(/^ppt\/embeddings\/.+\.xlsx$/i)){
    const book=await JSZip.loadAsync(await part.async('nodebuffer'));
    let styles=await book.file('xl/styles.xml').async('string');
    styles=styles.replace(/<name val="(?:Geneva|Arial)"\/>/g,'<name val="Noto Sans CJK KR"/>');
    if(!styles.includes('<cellXfs')){
      const base='<xf numFmtId="0" fontId="0" fillId="0" borderId="0"';
      styles=styles.replace('</borders>','</borders><cellStyleXfs count="1">'+base+'/></cellStyleXfs><cellXfs count="1">'+base+' xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>');
    }
    book.file('xl/styles.xml',styles);
    zip.file(part.name,await book.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
  }
}
