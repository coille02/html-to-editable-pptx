import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import PptxGenJS from 'pptxgenjs';
import { auditSource } from './source-facts.mjs';
import { compareRows, validateBrief } from './brief-validation.mjs';
import { verifyDeck } from './qa-facts.mjs';

const patchFile = name => readFileSync(new URL('../assets/server-patch/' + name, import.meta.url), 'utf8');
const patch = patchFile('source.txt');
const ledger = JSON.parse(patchFile('ledger.json'));
const optional = {version: 1, metrics: ledger.metrics.map(m => ({...m, required: false}))};
const page = (overrides, facts, sourceText = patch) => auditSource([
  {page:1, texts:[], tables:[], charts:[], notes:'', ...overrides}
], {sourceText, facts});

test('reject swapped monthly observations in native text, notes, tables and charts with or without a ledger', () => {
  for (const facts of [undefined, optional]) {
    for (const notes of [
      '10월 97.5%, 11월 94%', '11월 188건 완료',
      '10월 200건 중 188건 완료해 97.5%였습니다.', '10월과 11월 완료율은 각각 97.5%와 94%였다.',
      '10월 미완료 6건', '11월 점검 대상 234건', '11월 234건 미완료', '11월 완료율 98%'
    ]) {
      assert.throws(() => page({notes},facts), /facts/, notes);
      assert.throws(() => page({texts:[notes]},facts), /facts/, notes);
    }
    assert.throws(() => page({tables:[[['월','완료율'],['10월','97.5%'],['11월','94%']]]},facts), /facts.period/);
    assert.throws(() => page({charts:[{percent:true, labels:['10월','11월'], series:[{name:'완료율',values:[.975,.94]}]}]},facts), /facts.period/);
    assert.doesNotThrow(() => page({notes:'10월과 11월 완료율은 각각 94%와 97.5%였다.'}, facts));
    assert.doesNotThrow(() => page({notes:'10월 완료 188건 11월 234건, 대상 건수가 40건 증가'},facts));
    assert.doesNotThrow(() => page({notes:'점검 완료가 11월 완료 234건으로 증가. 대상 20% 증가. 점검 완료 24.5% 증가.'},facts));
    assert.doesNotThrow(() => page({texts:['2026년 10월~11월 시범', '10·11월 비교', '10~11월 비교']},facts));
  }
});

test('completion fractions bind the two counts, period and optional percentage together', () => {
  for (const facts of [undefined, optional]) {
    for (const notes of ['10월 234/200건', '10월 188/240건 (94%)', '10월 188/200건 (97.5%)',
      '11월 188/200건', '188/240건', '900/200건', '10월 200/188건']) {
      assert.throws(() => page({notes}, facts), /facts/, notes);
    }
    assert.equal(page({notes:'10월 188/200건 (94%), 11월 234/240건 (97.5%)'},facts).unitsChecked,6);
    assert.throws(() => page({tables:[[['월','점검 완료'],['11월','188/200건 (94%)']]]},facts), /facts/);
  }
  assert.doesNotThrow(() => page({tables:[[['월','완료/대상'],['10월','188/200건 (94%)'],['11월','234/240건 (97.5%)']]]},ledger));
  assert.throws(() => page({notes:'10월 188/200건 (94%), 11월 234/240건 (97.5%)'},ledger), /facts.missing/);
  assert.throws(() => page({texts:['188/200건 (94%)', '234/240건 (97.5%)']},ledger), /facts.missing/);
});

test('recompute scoped counts, percentage points, relative changes and remaining work', () => {
  const values = [['지표','10월','11월'],['점검 대상','200건','240건'],['점검 완료','188건','234건'],['완료율','94%','97.5%']];
  const rows = compareRows(values,'ko');
  assert.deepEqual(rows.slice(1).map(r => r[3]), ['+40건 (+20%)','+46건 (+24.5%)','+3.5%p']);
  for (const facts of [undefined,ledger]) {
    const notes='10월 미완료 12건. 11월 미완료 6건. 미완료 6건 감소. 완료율 3.5%p 증가. 대상 40건 증가. 완료 46건 증가.';
    const out=page({tables:[rows], notes},facts);
    assert.equal(out.computed,10);
    for (const falseClaim of ['11월 미완료 12건', '미완료 6건 증가','점검 대상 46건 증가',
      '완료 40건 증가','완료율 3.5%p 하락','완료율 3.5% 증가','10월 완료 12건',
      '11월 점검 대상 40건','11월 완료 188건 증가', '대상 24.5% 증가','점검 완료 20% 증가','완료율 94% 증가']) {
      assert.throws(() => page({tables:[rows], notes:falseClaim},facts), /facts/, falseClaim);
    }
    const bad=structuredClone(rows);
    bad[1][3]='+40건 (+24.5%)';
    assert.throws(() => page({tables:[bad]},facts), /facts/);
  }
});

test('custom ledger cannot reverse the periods on paired rates even with a quote listing both numbers', () => {
  const swapped=structuredClone(optional);
  swapped.metrics[2].values={'10월':97.5,'11월':94};
  assert.throws(() => page({},swapped),/facts.ledger/);
});

test('cover calculations require the matching visible caption including its month or direction', () => {
  function cover(value, caption, visible=caption) {
    const brief={slides:[{kind:'lead', value, caption}]};
    const p={page:1,texts:[value,visible],tables:[],charts:[]};
    return auditSource([p],{sourceText:patch,brief});
  }
  assert.equal(cover('12건','10월 미완료').computed,1);
  assert.equal(cover('40건','점검 대상 증가').computed,1);
  assert.equal(cover('3.5%p','완료율 상승').computed,1);
  assert.throws(()=>cover('3.5%p','완료율 하락'),/facts.direction/);
  assert.throws(()=>cover('12건','11월 미완료'),/facts.period/);
  assert.throws(()=>cover('12건','10월 미완료','사전 점검'),/facts.value/);
});

test('a second source supports shared units and counts without depending on the example constants', () => {
  const source='6월에는 점검 대상 50건 중 40건을 완료했고 7월에는 60건 중 54건을 완료했다. 완료율은 각각 80%와 90%였다.';
  assert.doesNotThrow(() => page({notes:'6월 40/50건 (80%), 7월 54/60건 (90%). 7월 미완료 6건. 완료율 10%p 상승.'},undefined,source));
  for (const notes of ['6월 40/60건', '7월 54/60건 (80%)', '6월 미완료 6건', '7월 완료율 80%']) {
    assert.throws(() => page({notes},undefined,source),/facts/,notes);
  }
});

test('read combined monthly counts and recompute speaker claims from the final PPTX package', async t => {
  const dir=await mkdtemp(join(tmpdir(),'monthly-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  async function verify(month) {
    const fileName=join(dir,month+'.pptx');
    const pptx=new PptxGenJS();
    const slide=pptx.addSlide();
    slide.addText('10월 188/200건 (94%), 11월 234/240건 (97.5%)',{x:1,y:1,w:9,h:1});
    slide.addNotes(month+'월 미완료 12건. 완료율 3.5%p 상승.');
    await pptx.writeFile({fileName});
    return verifyDeck(fileName,{sourceText:patch,facts:ledger});
  }
  assert.equal((await verify(10)).computed,2);
  await assert.rejects(verify(11),/facts.period/);
});

test('brief, slide and notes preserve ordered ratios, metric, direction and target status', () => {
  const checks = [
    title => validateBrief({lang:'ko', source:'원문', slides:[{kind:'lead', title,
      label:'결과', body:'점검 요약', value:'결과', caption:'측정 범위'}]}, {sourceText:patch}),
    title => page({texts:[title]}),
    title => page({notes:title},optional)
  ];
  for (const run of checks) {
    for (const text of [
      '10월과 11월 점검 완료는 각각 188/200건, 234/240건', '11월 점검 완료 234/240건(97.5%)',
      '10월 대비 11월 완료율 3.5%p 상승', '11월 대비 10월 완료율 3.5%p 하락', '완료율이 3.5%p 상승했습니다'
    ]) assert.doesNotThrow(() => run(text), text);
    for (const text of [
      '10월과 11월 점검 완료는 각각 234/240건, 188/200건', '11월 미완료 234/240건(97.5%)',
      '11월 대비 10월 완료율 3.5%p 상승', '완료율 3.5%p 상승을 목표로 합니다'
    ]) assert.throws(() => run(text), err => Boolean(err.briefField || err.message.startsWith('[facts.')), text);
  }
});

test('negative completion phrases must match the outstanding count, including in notes',()=>{
  const checks=[
    text=>validateBrief({lang:'ko',source:'원문',slides:[{kind:'lead',title:text,label:'점검',body:'요약',value:'집계',caption:'점검 범위'}]},{sourceText:patch}),
    text=>page({texts:[text]}),
    text=>page({notes:text},optional)
  ];
  for(const run of checks) {
    for(const text of ['11월에 점검을 완료하지 못한 6건','11월 점검을 끝내지 못한 6건','10월에 완료하지 못한 12건','11월 6건을 완료하지 못했습니다','11월 6건은 점검을 완료하지 못했습니다','11월 234건은 점검을 완료했습니다'])
      assert.doesNotThrow(()=>run(text),text);
    for(const text of ['11월에 점검을 완료하지 못한 234건','11월 점검을 끝내지 못한 12건','11월에 완료한 6건','11월 234건을 완료하지 못했습니다','11월 234건은 점검을 완료하지 못했습니다','11월 6건은 점검을 완료했습니다','11월 완료하지 못한 234/240건'])
      assert.throws(()=>run(text),e=>Boolean(e.briefField||e.message.startsWith('[facts.')),text);
  }
});
