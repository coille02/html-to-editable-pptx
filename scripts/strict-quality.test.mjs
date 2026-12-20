import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const qa = fileURLToPath(new URL('qa-html-deck.mjs', import.meta.url));
const title = '<h1 data-deck-id="heading" data-deck-native="text">운영 비용을 낮춥니다</h1>';

async function fixture(t, ...contents) {
  const dir = await mkdtemp(path.join(tmpdir(), 'strict-deck-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  await writeFile(path.join(dir, 'test.html'), `<!doctype html><html lang="ko">
    <meta charset="utf-8"><style>
      @page { size: 1280px 720px; margin: 0; }
      * { box-sizing: border-box; margin: 0; }
      section { position:relative; width:1280px; height:720px; overflow:hidden; padding:50px; font:20px/1.4 Arial,sans-serif; }
      [data-pptx-line] { display:block; }
      footer, table, .chart-label { font-size:12px; }
    </style>${contents.map((body) => `<section data-pptx-slide>${body}</section>`).join('')}`);
  return (status, ...args) => {
    const result = spawnSync(process.execPath, [qa, 'test.html', ...args], {
      cwd: dir, encoding: 'utf8', timeout: 30_000, windowsHide: true,
    });
    const output = result.stdout + result.stderr;
    assert.equal(result.status, status, result.error?.message || output);
    return output;
  };
}

test('strict accepts Korean line spans, inline emphasis and small secondary type', async (t) => {
  const run = await fixture(t, `${title}
    <p data-deck-id="body" data-deck-native="text" data-pptx-text-mode="lines" style="font:54px/1.08 'Malgun Gothic',sans-serif">
      <span data-pptx-line>클라우드 <strong>비용</strong> 점검</span>
      <span data-pptx-line>성과를 검증합니다</span>
    </p>
    <p class="chart-label" data-deck-id="axis" data-deck-native="text">단위 원</p>
    <table data-deck-id="costs" data-deck-native="table"><tr><td>비용</td></tr></table>
    <footer data-deck-id="ref" data-deck-native="text">출처 운영 보고서</footer>
    <div style="display:none" data-deck-id="hidden" data-deck-native="text"></div>`);
  run(0, '--strict', '--expected-slides=1');
  assert.match(run(1, '--expected-slides=2'), /slides\.count: Expected 2 slides, found 1/);
  assert.match(run(1, '--expected-slides=0'), /positive integer/);
  assert.match(run(1, '--strict=unknown'), /must be true or false/);
});

test('strict catches wrapped authored lines, empty and tiny text and missing IDs', async (t) => {
  const run = await fixture(t, `${title}
    <p data-deck-id="long" data-deck-native="text" style="width:90px">
      <span data-pptx-line>운영 비용이 늘어 검토가 필요합니다</span>
    </p>
    <p data-deck-id="empty" data-deck-native="text"> </p>
    <p data-deck-native="text" style="font-size:12px">Small copy</p>`);
  run(0);
  const errors = run(1, '--strict').split('Warnings')[0];
  assert.match(errors, /layout\.line-wrap: slide 1 .*long/);
  assert.match(errors, /content\.empty-text: slide 1 .*empty/);
  assert.match(errors, /type\.too-small: slide 1 .*Small copy.*18px/);
  assert.match(errors, /deck\.id-missing: slide 1 .*Small copy/);
});

test('strict detects tightly spaced rows without counting inline formatting or hidden text', async (t) => {
  const run = await fixture(t, `${title}
    <p data-deck-id="korean" data-deck-native="text" data-pptx-text-mode="lines" style="width:260px;font:26px/.9 'Noto Sans KR',sans-serif">
      <span data-pptx-line>매출은 시험군에 한해 12% 상승했습니다.</span>
    </p>
    <p data-deck-id="english" data-deck-native="text" data-pptx-text-mode="lines" style="margin:30px 0;width:260px;font:26px/.7 Arial">
      <span data-pptx-line>Revenue rose <strong>12%</strong> in the test group</span>
    </p>
    <p data-deck-id="single" data-deck-native="text" data-pptx-text-mode="lines" style="font:26px/.9 'Noto Sans KR',sans-serif">
      <span data-pptx-line>매출 <strong>12%</strong> 증가<sup>1</sup><span style="display:block;opacity:0">Draft</span></span>
    </p>
    <p data-deck-id="price" data-deck-native="text" data-pptx-text-mode="lines">
      <span data-pptx-line>Price $30<span style="display:inline-block;content-visibility:hidden">Draft cost $3</span></span>
    </p>`);
  const errors = run(1, '--strict').split('Warnings')[0];
  assert.match(errors, /layout\.line-wrap: slide 1 .*korean/);
  assert.match(errors, /layout\.line-wrap: slide 1 .*english/);
  assert.doesNotMatch(errors, /layout\.line-wrap: slide 1 .*(single|price)|Draft cost/);
});

test('strict catches text beyond the slide, parent clipping and overlapping rows', async (t) => {
  const run = await fixture(t, `${title}
    <div style="width:280px;height:30px;overflow:hidden">
      <p data-deck-id="masked" data-deck-native="text" style="margin-left:260px;width:300px">Partially hidden</p>
    </div>
    <p data-deck-id="outside" data-deck-native="text" style="position:absolute;top:710px">Beyond bottom</p>
    <p data-deck-id="rows" data-deck-native="text">
      <span data-pptx-line>Overlapping row one</span>
      <span data-pptx-line style="margin-top:-25px">Overlapping row two</span>
    </p>
    <p data-deck-id="short" data-deck-native="text" style="width:50px;white-space:nowrap;overflow:hidden">Cannot fit here</p>`);
  run(0, '--strict=false');
  const errors = run(1, '--strict').split('Warnings')[0];
  assert.match(errors, /layout\.clipped: slide 1 .*masked/);
  assert.match(errors, /layout\.clipped: slide 1 .*outside/);
  assert.match(errors, /layout\.collision: slide 1 .*Overlapping row/);
  assert.match(errors, /layout\.overflow: slide 1 .*Cannot fit here/);
});

test('strict checks parent and child text for overlap using their own runs', async (t) => {
  const run = await fixture(t, `${title}
    <p data-deck-id="collision" data-deck-native="text" style="position:relative">Operating cost<b style="position:absolute;left:0;top:0">Actual revenue</b></p>
    <p data-deck-id="narrow" data-deck-native="text" style="position:relative">12%<b style="position:absolute;left:0;top:0">-</b></p>
    <p data-deck-id="separate" data-deck-native="text" style="position:relative">Target<b style="position:absolute;right:0;top:0">Forecast</b></p>
    <table data-deck-id="totals" data-deck-native="table"><tr><td>Total <strong>$24M</strong> net</td></tr></table>`);
  assert.doesNotMatch(run(0), /layout\.collision/);
  const errors = run(1, '--strict').split('Warnings')[0];
  assert.match(errors, /layout\.collision: slide 1 .*"Operating cost" overlaps "Actual revenue"/);
  assert.match(errors, /layout\.collision: slide 1 .*"12%" overlaps "-"/);
  assert.doesNotMatch(errors, /Target|Forecast|Total|\$24M/);
});

test('strict rejects a slide with only a footer and hidden content', async (t) => {
  const run = await fixture(t, `<div style="opacity:0">${title}</div>
    <footer data-deck-id="foot" data-deck-native="text">출처 운영 보고서</footer>`);
  assert.match(run(1, '--strict'), /content\.empty-text: slide 1 .*No visible main text/);
});

test('strict checks text inside boxless wrappers but ignores hidden descendants', async (t) => {
  const run = await fixture(t, `${title}
    <span style="display:contents">Uneditable</span>
    <span data-deck-id="missing-box" data-deck-native="text" style="display:contents">No box</span>
    <div style="opacity:0"><span style="display:contents">Transparent</span></div>
    <p data-deck-id="caption" data-deck-native="text"><span style="display:contents">Covered</span></p>`);
  const errors = run(1, '--strict').split('Warnings')[0];
  assert.match(errors, /pptx\.uneditable-text: .*Uneditable/);
  assert.match(errors, /pptx\.uneditable-text: .*No box/);
  assert.doesNotMatch(errors, /Transparent|Covered/);
});

test('Korean copy issues stay advisory in strict mode and ignore hidden text', async t => {
  const run = await fixture(t, `<h1 data-deck-id="title" data-deck-native="text">서비스 점검 기준</h1>
    <p class="subtitle" data-deck-id="sub" data-deck-native="text">서비스 점검 기준</p>
    <p data-deck-id="body" data-deck-native="text" data-pptx-text-mode="lines">
      <span data-pptx-line>담당자가</span><span data-pptx-line>기록을 확인합니다.</span>
    </p>
    <div style="display:none">보이지 않습니다.</div>
    <footer data-deck-id="foot" data-deck-native="text">서비스 점검 기준</footer>`);
  const output = run(0, '--strict');
  assert.equal(output.match(/copy\.sentence/g)?.length, 1);
  assert.equal(output.match(/copy\.duplicate/g)?.length, 1);
  assert.doesNotMatch(output, /보이지 않습니다/);
});
