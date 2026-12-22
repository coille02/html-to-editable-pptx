import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import JSZip from 'jszip';
import { readNativeEvidence } from './native-evidence.mjs';
import { coverage } from './score-runs.mjs';

const asset = name => new URL('../assets/' + name, import.meta.url);
const { examples } = JSON.parse(await readFile(asset('examples.json')));
const yellow = asset('kakaopay/' + examples['kakaopay-yellow'].deck);
const notes = JSON.parse(await readFile(asset('kakaopay/notes.json')));

test('read visible text, native cells, chart values and speaker notes from all five packages', async () => {
  const decks = {};
  for (const [id, item] of Object.entries(examples)) {
    const original = JSON.parse(await readFile(asset(item.directory + '/notes.json')));
    const slides = await readNativeEvidence(asset(item.directory + '/' + item.deck), { notes: original });
    assert.equal(slides.length, item.pages);
    assert.deepEqual(slides.map(s => s.notes), original.map(s => s.talk));
    decks[id] = slides;
  }
  const page = decks.kakaopay[1];
  assert.equal(page.page, 2);
  assert.ok(page.texts.includes('실측 0.3%'));
  assert.ok(!page.texts.includes('42초'));
  assert.deepEqual(page.tables[0], [
    ['측정 지표', '기존 경로', '새 경로', '변화량'],
    ['수집 지연 p95', '42초', '17초', '−25초 (−59.5%)'],
    ['누락률', '0.8%', '0.3%', '−0.5%p'],
  ]);
  const [seconds, rates] = decks['kakaopay-yellow'][1].charts;
  assert.equal(seconds.percent, false);
  assert.equal(seconds.unit, '초');
  assert.deepEqual(rates, { labels: ['기존 경로', '새 경로'], series: [{ name: '누락률', values: [0.008, 0.003] }], percent: true });
  const compare = decks['ceph-proposal'].flatMap(s => s.charts)[1];
  assert.deepEqual(compare.series[1], { name: 'Pure Storage', values: [16.4, 2.33, 22.14] });
  assert.equal((await readNativeEvidence(yellow))[0].notes, notes[0].talk);
});

// Keep every mutation in a private temporary copy. Never edit reference packages.
async function copyWith(t, part, from, to) {
  const dir = await mkdtemp(join(tmpdir(), 'native-evidence-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const zip = await JSZip.loadAsync(await readFile(yellow));
  const workbook = 'ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx';
  const archive = part.startsWith('xl/') ? await JSZip.loadAsync(await zip.file(workbook).async('nodebuffer')) : zip;
  const xml = await archive.file(part).async('string');
  const replacement = xml.replace(from, () => to);
  assert.notEqual(xml, replacement, 'mutation must alter the selected part');
  archive.file(part, replacement);
  if (archive !== zip) zip.file(workbook, await archive.generateAsync({ type: 'nodebuffer' }));
  const path = join(dir, 'test.pptx');
  await writeFile(path, await zip.generateAsync({ type: 'nodebuffer' }));
  return path;
}

const chartPart = 'ppt/charts/chart1.xml';
const format = '0&quot;초&quot;';
const timed = chart => coverage({required:['42초','17초','42분','42ms','142초'],context:[]},
  [{texts:[],tables:[],charts:[chart]}]).missing;
test('count duration values only with their displayed units, without changing percent scaling', async t => {
  const [seconds, rates] = (await readNativeEvidence(yellow))[1].charts;
  assert.deepEqual(timed(seconds), ['42분','42ms','142초']);
  assert.equal(rates.unit, undefined);
  for (const unit of ['ms','s','h','분','시간','억 원','만원']) {
    const path = await copyWith(t, chartPart, /0&quot;초&quot;/g, '#,##0.0&quot; ' + unit + '&quot;');
    const [chart] = (await readNativeEvidence(path))[1].charts;
    assert.equal(chart.unit, unit);
    assert.equal(timed(chart).includes('42초'), true);
  }
});

test('ignore hidden, ambiguous, overridden and unsupported chart label units', async t => {
  for (const [from, to] of [
    ['<c:showVal val="1"/>','<c:showVal val="0"/>'],
    ['<c:showVal val="1"/>',''],
    ['<c:dLbls>','<c:dLbls><c:delete val="1"/>'],
    ['<c:dLbls>','<c:dLbls><c:dLbl><c:idx val="0"/><c:numFmt formatCode="0&quot;분&quot;" sourceLinked="0"/></c:dLbl>'],
    ['<c:dLbls>','<c:dLbls><c:dLbl><c:idx val="0"/><c:showVal val="0"/></c:dLbl>'],
    ['<c:txPr>','<c:txPr><a:noFill/>'],
    ['sourceLinked="0"','sourceLinked="1"'],
    [format,'0&quot;ms&quot;'],
    [/0&quot;초&quot;/g,'0&quot;days&quot;'],
    [/0&quot;초&quot;/g,'0&quot;초&quot;;;;'],
    [/0&quot;초&quot;/g,'0']
  ]) {
    const path = await copyWith(t, chartPart, from, to);
    const [chart] = (await readNativeEvidence(path))[1].charts;
    assert.equal(chart.unit, undefined, to);
    assert.ok(timed(chart).includes('42초'));
  }
});

for (const [what, part, from, to, reason] of [
  ['numeric value', 'xl/worksheets/sheet1.xml', '<v>42</v>', '<v>41</v>', /Slide 2: .*XLSX cell B2/],
  ['numeric type', 'xl/worksheets/sheet1.xml', '<v>42</v>', '<v>unknown</v>', /Slide 2: .*numeric.*B2/],
  ['category', 'xl/sharedStrings.xml', '기존 경로', '다른 경로', /Slide 2: .*XLSX cell A2/],
  ['series', 'xl/sharedStrings.xml', '수집 지연 p95', '수집 지연 p99', /Slide 2: .*XLSX cell B1/],
  ['cache', 'ppt/charts/chart1.xml', '<c:v>17</c:v>', '<c:v>19</c:v>', /Slide 2: .*XLSX cell B3/],
  ['range', 'ppt/charts/chart1.xml', 'Sheet1!$B$2:$B$3', 'Sheet1!$B$3:$B$4', /Slide 2: .*reference/],
  ['external link', 'ppt/charts/_rels/chart1.xml.rels', 'Target="', 'TargetMode="External" Target="', /Slide 2: .*external/],
  ['speaker notes', 'ppt/notesSlides/notesSlide1.xml', '30일', '35일', /Slide 1 .*notes/],
  ['source', 'ppt/notesSlides/notesSlide1.xml', 'meeting.txt', 'memo.txt', /Slide 1 .*sources/],
]) {
  test('reject changed ' + what, async t => {
    const copy = await copyWith(t, part, from, to);
    await assert.rejects(readNativeEvidence(copy, { notes }), reason);
  });
}

test('read nested groups, runs and breaks while excluding hidden shapes and groups', async t => {
  const shape = (text, hidden = 0) => '<p:sp><p:nvSpPr><p:cNvPr hidden="' + hidden + '"/></p:nvSpPr>' +
    '<p:txBody><a:p><a:r><a:t>' + text + '</a:t></a:r><a:r><a:t> &amp; B</a:t></a:r>' +
    '<a:br/><a:r><a:t>42</a:t></a:r></a:p></p:txBody></p:sp>';
  const group = '<p:grpSp>' + shape('visible') + shape('hidden', 1) + '<p:grpSp>' +
    '<p:nvGrpSpPr><p:cNvPr hidden="true"/></p:nvGrpSpPr>' + shape('hidden') + '</p:grpSp></p:grpSp>';
  const copy = await copyWith(t, 'ppt/slides/slide1.xml', '</p:spTree>', group + '</p:spTree>');
  const [page] = await readNativeEvidence(copy);
  assert.deepEqual(page.texts.filter(s => /visible|hidden/.test(s)), ['visible & B\n42']);
});

test('check the original single-level category cache before workbook normalization', async t => {
  const points = '<c:pt idx="0"><c:v>기존 경로</c:v></c:pt><c:pt idx="1"><c:v>새 경로</c:v></c:pt>';
  const ref = '<c:cat><c:multiLvlStrRef><c:f>Sheet1!$A$2:$A$3</c:f>' +
    '<c:multiLvlStrCache><c:ptCount val="2"/><c:lvl>' + points + '</c:lvl></c:multiLvlStrCache></c:multiLvlStrRef></c:cat>';
  const copy = await copyWith(t, 'ppt/charts/chart1.xml', /<c:cat>.*?<\/c:cat>/s, ref);
  assert.deepEqual((await readNativeEvidence(copy))[1].charts[0].labels, ['기존 경로', '새 경로']);
});

test('percent labels warn about rounding without concealing a raw mismatch', async t => {
  const {default:PptxGenJS} = await import('pptxgenjs');
  const {verifyDeck} = await import('./qa-facts.mjs');
  const dir = await mkdtemp(join(tmpdir(),'native-percent-'));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const file = join(dir,'rates.pptx');
  const sourceText = '기존 경로 누락률 0.8%. 새 경로 누락률 0.34%.';
  const deck = new PptxGenJS();
  const slide = deck.addSlide();
  slide.addChart(deck.ChartType.bar,[{name:'누락률',labels:['기존 경로','새 경로'],values:[0.008,0.0034]}],
    {x:1,y:1,w:7,h:4,showValue:true,dataLabelFormatCode:'0.0%'});
  slide.addNotes('Compare the results.\n\nSources\nData source');
  await deck.writeFile({fileName:file});
  const report = await verifyDeck(file,{sourceText,notes:[{talk:'Compare the results.',sources:['Data source']}]});
  assert.equal(report.chartPoints,2);
  assert.equal(report.approval.status,'pending');
  assert.match(report.warnings.join(' '),/facts\.chart-display.*B3.*0\.0%/);
  await assert.rejects(verifyDeck(file,{sourceText:sourceText.replace('0.34%','0.3%')}),/facts\.(binding|metric|value)/);
  const [_,yellowPage] = await readNativeEvidence(yellow);
  assert.equal(yellowPage.charts[1].displayWarning,undefined);
});

test('rounding never drops time units or infers percent from the negative section alone', async t => {
  const {default:PptxGenJS} = await import('pptxgenjs');
  const {verifyDeck} = await import('./qa-facts.mjs');
  const dir = await mkdtemp(join(tmpdir(),'native-format-'));
  t.after(() => rm(dir,{recursive:true,force:true}));
  async function check(format, percent = false) {
    const sourceText = percent ? '서울 0.8%, 부산 0.34%.' : '서울 8.4초, 부산 13초.';
    const deck = new PptxGenJS(), slide = deck.addSlide();
    slide.addChart(deck.ChartType.bar,[{name:percent?'누락률':'지연',labels:['서울','부산'],
        values:percent?[0.008,0.0034]:[8.4,13]}],{x:1,y:1,w:7,h:4,showValue:true,dataLabelFormatCode:format});
    slide.addNotes('Data.\n\nSources\nTest');
    const fileName = join(dir,'test.pptx');
    await deck.writeFile({fileName});
    return verifyDeck(fileName,{sourceText,notes:[{talk:'Data.',sources:['Test']}]});
  }
  const times = await check('0"초"');
  assert.equal(times.approval.status,'pending');
  assert.match(times.warnings.join(' '),/chart-display.*B2/);
  await assert.rejects(check('0"분"'),/facts\.(binding|value|metric)/);
  assert.match((await check('0.0%;[Red]-0.0%',true)).warnings.join(' '),/chart-display.*B3/);
  await assert.rejects(check('0.0;[Red]-0.0%',true),/Mixed or unsupported percentage/);
});
