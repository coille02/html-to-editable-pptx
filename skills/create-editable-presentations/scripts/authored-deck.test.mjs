import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authoredDeck, normalizeChartBooks } from './authored-deck.mjs';
import JSZip from 'jszip';

const plan = {lang:'ko', slides:[{layout:'route'}, {layout:'comparison'}]};
const html = '<!doctype html><html lang="ko"><head><style>body{background:url("data:image/png;base64,AAA=")}</style></head>' +
  '<body><section data-pptx-slide data-layout="route"></section>' +
  '<section data-pptx-slide data-layout="comparison"></section></body></html>';

test('authored HTML follows the reviewed order and exact count', async () => {
  const deck = await authoredDeck(html, plan, 2);
  assert.match(deck, /Content-Security-Policy/);
  assert.match(deck, /data:image\/png/);
  await assert.rejects(authoredDeck(html, plan, 3), /one nonempty layout/);
  const invalid = { ...plan, slides: [{layout:'bar', candidates:['table']}] };
  await assert.rejects(authoredDeck(html, invalid, 1), /layout candidates/);
  await assert.rejects(authoredDeck(html, { ...plan, slides: [{}] }, 1), /one nonempty layout/);
  await assert.rejects(authoredDeck(html, { ...plan, slides: plan.slides.slice().reverse() }, 2), /differ on slide 1/);
  await assert.rejects(authoredDeck(html.replace('data-pptx-slide',''), plan, 2), /different slide counts/);
});

test('authored input rejects scripts, handlers and non-embedded assets before export', async () => {
  for (const extra of [
    '<script>document.body.remove()</script>',
    '<img onerror="document.body.remove()" src="data:,x">',
    '<img src="file:///image.png">',
    '<style>body{background:url(https://example.invalid/sample.png)}</style>',
  ]) {
    await assert.rejects(authoredDeck(html + extra, plan, 2), /Use static HTML/);
  }
});

test('preserve chart source range and true multi-level categories', async () => {
  const ref = level => '<c:multiLvlStrRef><c:f>Sheet1!$A$1</c:f><c:multiLvlStrCache>' +
    '<c:lvl><c:pt>1</c:pt></c:lvl>'.repeat(level) + '</c:multiLvlStrCache></c:multiLvlStrRef>';
  const zip = new JSZip();
  zip.file('ppt/charts/chart1.xml', ref(1) + ref(2));
  await normalizeChartBooks(zip, JSZip);
  const xml = await zip.file('ppt/charts/chart1.xml').async('string');
  assert.equal(xml, '<c:strRef><c:f>Sheet1!$A$1</c:f><c:strCache><c:pt>1</c:pt></c:strCache></c:strRef>' + ref(2));
});
