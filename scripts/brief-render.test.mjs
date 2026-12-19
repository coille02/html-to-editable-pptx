import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import JSZip from 'jszip';
import { launchChromium } from '../skills/create-editable-presentations/scripts/browser-options.mjs';
import { buildBrief } from '../skills/create-editable-presentations/scripts/build-brief.mjs';

const exec = promisify(execFile);
const absolute = (name) => fileURLToPath(new URL(name, import.meta.url));
const example = (name) => absolute('../examples/' + name);

async function build(t, stem, ext, count) {
  const dir = await mkdtemp(path.join(tmpdir(), 'guided-brief-'));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }));
  const run = (script, ...args) => exec(process.execPath, [absolute(script + '.mjs'), ...args],
    { cwd: dir, timeout: 45_000, windowsHide: true });
  await run('build-brief', example(stem + '.brief.json'), 'deck.html',
    '--source=' + example(stem + '.' + ext), '--expected-slides=' + count);
  await run('qa-html-deck', 'deck.html', '--strict', '--expected-slides=' + count);
  const html = await readFile(path.join(dir, 'deck.html'), 'utf8');
  assert.equal(html.match(/<section /g)?.length, count);
  const ids = Array.from(html.matchAll(/data-deck-id="([^"]+)"/g), (m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('s' + count + '-page'));
  return { html, dir, run };
}

test('board brief preserves the requested count, the conversion goal and editable comparison tables', async (t) => {
  const { html, dir, run } = await build(t, 'source-to-board-brief', 'md', 6);
  assert.match(html, /25%/);
  assert.match(html, /21%/);
  await run('export-html-editable-deck', 'deck.html', '.', '--format=pptx', '--profile=powerpoint-editable');
  await run('qa-export-manifest', 'deck.hybrid.manifest.json');
  await run('qa-pptx-package', 'deck.hybrid.pptx');
  const zip = await JSZip.loadAsync(await readFile(path.join(dir, 'deck.hybrid.pptx')));
  const slide = (i) => zip.file('ppt/slides/slide' + i + '.xml').async('string');
  const lead = await slide(1);
  assert.match(lead, /<a:t>\$420K<\/a:t>/);
  assert.match(lead, /anchor="ctr"/);
  // One box per measured line. Fixed line spacing plus shrink-to-fit
  // reduces whole headings to tiny text in some PPTX renderers.
  assert.doesNotMatch(lead, /<a:lnSpc>/);
  assert.match(await slide(2), /<a:tbl>/);
  assert.match(await slide(3), /<a:t>25%<\/a:t>/);
  assert.match(await slide(5), /<a:tbl>/);
});

test('Korean brief retains percentage points, ranges and the approval request', async (t) => {
  const { html } = await build(t, 'generation-matrix/source-executive-ko', 'txt', 3);
  for (const text of ['3%p', '18%', '31~60일', '승인을 요청합니다']) assert.ok(html.includes(text), text);
  assert.match(html, /data-pptx-text-mode="lines"/);
});

test('a long Korean lead keeps its full heading and focal value within the grid', async (t) => {
  const lead = {
    kind: 'lead', label: '운영팀 제안',
    title: '비결제 서비스의 시범 운영을 연장하고 결제 서비스 확대는 보류할 것을 제안합니다',
    body: '비결제 서비스 12개에서 수집 지연 p95가 42초에서 17초로 줄고 누락률도 낮아졌습니다. 다만 같은 요청을 이중으로 기록해 저장 용량이 11% 늘었습니다.',
    value: '30일', caption: '운영팀이 제안한 추가 시범 기간',
  };
  const html = await buildBrief({ lang: 'ko', source: '회의 메모', slides: [lead, { ...lead, title: '시범 연장 제안' }] });
  const browser = await launchChromium();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(html);
  for (const [field, maxLines, size] of [['title', 3, 56], ['body', 4, 25], ['value', 1, 120], ['caption', 2, 23]]) {
    const text = page.locator(`[data-deck-id="s1-${field}"]`);
    const lines = await text.locator('[data-pptx-line]').allTextContents();
    assert.equal(lines.join(' '), lead[field]);
    assert.ok(lines.length <= maxLines, field);
    assert.equal(await text.evaluate(el => getComputedStyle(el).fontSize), size + 'px');
    assert.ok(await text.evaluate(el => el.scrollWidth <= el.clientWidth), field);
  }
  const title = await page.locator('[data-deck-id="s1-title"]').boundingBox();
  const value = await page.locator('[data-deck-id="s1-value"]').boundingBox();
  assert.equal(title.x, 68);
  assert.equal(value.x - (title.x + title.width), 60);
  assert.equal(value.x + value.width, 1212);
  assert.equal((await page.locator('[data-deck-id="s2-title"]').boundingBox()).width, 670);
});

test('a hyphenated lead fits the same unsplit words that PowerPoint receives', async () => {
  const lead = {
    kind: 'lead', label: 'Review', title: 'Infrastructure modernization depends on cross-functional support teams',
    value: '$250K', caption: 'Proposed funding for the next pilot',
    body: 'The pilot reached more customers during the expanded trial.',
  };
  const html = await buildBrief({ lang: 'en', source: 'Meeting notes', slides: [lead] });
  assert.match(html, /cross-functional/);
  assert.match(html, /\$250K/);
});

test('a three-line lead can borrow space for one unbreakable Korean word', async () => {
  const lead = {
    kind: 'lead', label: '보안팀 제안', title: '개인정보보호관리체계인증을 유지하려면 인력을 보강해야 합니다',
    value: '30일', caption: '제안한 추가 점검 기간', body: '점검 항목과 대상이 늘었습니다.',
  };
  const html = await buildBrief({ lang: 'ko', source: '점검 결과', slides: [lead] });
  assert.match(html, /개인정보보호관리체계인증을/);
  assert.match(html, /30일/);
});

test('two smaller-model drafts build without hand edits and preserve key distinctions', async () => {
  for (const [stem, source, expectedSlides, claims] of [
    ['pilot', 'meeting', 4, ['30일', '0.2% 이하', '0.3%', '보류']],
    ['library', 'library', 3, ['+160명 (+20%)', '+80명 (+12.5%)', '−5%p', '180명', '92%']],
  ]) {
    const fixture = (file) => readFile(absolute('../docs/quality/' + file), 'utf8');
    const brief = JSON.parse(await fixture(stem + '.brief.json'));
    const html = await buildBrief(brief, { sourceText: await fixture(source + '.txt'), expectedSlides });
    for (const text of claims) assert.ok(html.includes(text), text);
  }
});

test('reviewed Korean examples retain changes, proposal labels and scope in editable PowerPoint text', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'reviewed-brief-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));
  const run = (script, ...args) => exec(process.execPath, [absolute(script + '.mjs'), ...args],
    { cwd: root, timeout: 45_000, windowsHide: true });
  const fixture = name => absolute('../docs/quality/' + name);
  for (const [name, notes, count, delta, decision] of [
    ['pilot', 'meeting', 4, ['−25초 (−59.5%)', '−0.5%p'], ['30일', '보류', '0.2% 이하']],
    ['library', 'library', 3, ['+160명 (+20%)', '+80명 (+12.5%)', '−5%p'], ['검토 중인 방안', '새 제안 · 미참석 사유', '새 제안 · 효과 확인']],
  ]) {
    const { stderr } = await run('build-brief', fixture(name + '.reviewed.json'), name + '.html',
      '--source=' + fixture(notes + '.txt'), '--expected-slides=' + count);
    assert.doesNotMatch(stderr, /\[review\]/);
    await run('qa-html-deck', name + '.html', '--strict', '--expected-slides=' + count);
    await run('export-html-editable-deck', name + '.html', '.', '--format=pptx', '--profile=powerpoint-editable');
    await run('qa-export-manifest', name + '.hybrid.manifest.json');
    await run('qa-pptx-package', name + '.hybrid.pptx');
    const zip = await JSZip.loadAsync(await readFile(path.join(root, name + '.hybrid.pptx')));
    const readSlide = i => zip.file('ppt/slides/slide' + i + '.xml').async('string');
    const table = (await readSlide(2)).match(/<a:tbl>.*?<\/a:tbl>/s)?.[0] ?? '';
    for (const cell of delta) assert.ok(table.includes('<a:t>' + cell + '</a:t>'), cell);
    const closing = await readSlide(count);
    for (const claim of decision) assert.ok(closing.includes(claim), claim);
  }
});

const slide = {
  kind: 'lead', label: 'Review', title: 'Inspect the pilot',
  value: 'A & B', caption: 'Teams', body: 'Read <script> as text.',
};
const render = (change) => buildBrief({ lang: 'en', source: 'Notes', slides: [{ ...slide, ...change }] });

test('brief text cannot inject markup and no external resources are embedded', async () => {
  const html = await render({});
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /A &amp; B/);
  assert.doesNotMatch(html, /<script|<link|<iframe/);
});

test('an oversized title or value fails with its slide and field instead of clipping', async () => {
  await assert.rejects(render({ title: 'A long sentence '.repeat(16) }), /s1-title: shorten/);
  await assert.rejects(render({ value: 'W'.repeat(18) }), /s1-value: shorten/);
});

test('a long unbroken reference cannot push action details or notes off the page', async () => {
  const link = 'https://example.org/' + 'a'.repeat(150);
  for (const count of [2, 4]) {
    const items = Array.from({ length: count }, (_, i) => ['Review', i ? 'Confirm the scope' : link]);
    const actions = { kind: 'actions', label: 'Decision', title: 'Review the pilot', items, note: link };
    await assert.rejects(buildBrief({ lang: 'en', source: 'Notes', slides: [actions] }), (error) => {
      assert.match(error.message, /s1-item-1-detail: shorten/);
      assert.match(error.message, /s1-note: shorten/);
      return true;
    });
  }
});
