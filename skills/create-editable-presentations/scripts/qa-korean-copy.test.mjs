import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./qa-korean-copy.mjs', import.meta.url));

function run(...args) {
  return spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
}

async function fixture(t, name, bytes) {
  const dir = await mkdtemp(join(tmpdir(), 'slide-copy-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, name);
  await writeFile(file, bytes);
  return file;
}

function report(file) {
  const result = run('--json', file);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout);
  assert.equal(data.file, file);
  assert.equal(data.warningCount, data.warnings.length);
  return data;
}

test('help and a clean array produce successful plain and JSON output', async t => {
  assert.match(run('--help').stdout, /--json/);
  const file = await fixture(t, 'slides.json', JSON.stringify([
    { title: '구간별 처리량', body: ['평균 2.3초', '전년 대비 11% 증가'], labels: ['저장 공간'] },
    { title: '질문이 있으신가요?', speakerNotes: '옮겨 적습니다.', notes: ['설명합니다.'] },
  ]));
  assert.deepEqual(report(file), { file, slides: 2, warningCount: 0, warnings: [] });
  assert.match(run(file).stdout, /0 warnings/);
});

test('guided brief rows, items, captions and visible notes are reviewed but metadata is skipped', async t => {
  const data = { slides: [
    { title: '작업 중단 기준', subtitle: '작업 중단 기준', body: '다음 항목을 확인합니다.' },
    { kind: 'table', rows: [['분류', '점검'], ['활성', '오류가 줄었습니다.']], source: '참고했습니다.' },
    { items: [['첫 단계', '확인하세요.']], note: '표시되는 문구입니다.' },
    { table: { cells: ['자료를 확인한다'] }, metrics: [{ caption: '복구가 완료됩니다.' }] },
    { chart: { labels: ['다시 확인하십시오'] }, diagram: { nodes: [{ text: '수집을 시작한다.' }] } },
  ] };
  const file = await fixture(t, 'brief.json', JSON.stringify(data));
  const result = report(file);
  assert.equal(result.slides, 5);
  assert.deepEqual(result.warnings.map(w => w.slide), [1, 1, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(result.warnings[0].code, 'copy.duplicate');
  assert.equal(result.warnings[0].field, 'subtitle');
  const plain = run(file);
  assert.equal(plain.status, 0);
  assert.match(plain.stdout, /copy\.sentence/);
  assert.doesNotMatch(plain.stdout, /참고했습니다/);
});

const paragraph = text => '<a:p><a:r><a:t>' + text + '</a:t></a:r></a:p>';
const shape = (name, text) => '<p:sp><p:cNvPr name="' + name + '"/><p:txBody>' +
  paragraph(text) + '</p:txBody></p:sp>';

async function presentation(t, slide) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('ppt/presentation.xml', '<p:presentation><p:sldIdLst><p:sldId r:id="a"/>' +
    '<p:sldId r:id="b"/></p:sldIdLst></p:presentation>');
  zip.file('ppt/_rels/presentation.xml.rels', '<Relationships>' +
    '<Relationship Id="b" Target="/ppt/slides/slide1.xml"/>' +
    '<Relationship Id="a" Target="slides/slide5.xml"/></Relationships>');
  zip.file('ppt/slides/slide5.xml', '<p:sld>' + shape('s1-title', '작업량 추이') + '</p:sld>');
  zip.file('ppt/slides/slide1.xml', '<p:sld>' + slide + '</p:sld>');
  zip.file('ppt/slides/_rels/slide1.xml.rels', '<Relationships>' +
    '<Relationship Target="../charts/chart1.xml" Id="c"/>' +
    '<Relationship Id="d" Target="../diagrams/data1.xml"/>' +
    '<Relationship Id="n" Target="../notesSlides/notesSlide1.xml"/></Relationships>');
  zip.file('ppt/notesSlides/notesSlide1.xml', paragraph('발표자에게만 보입니다.'));
  zip.file('ppt/slides/slide2.xml', '<p:sld>' + shape('title', '제외됩니다.') + '</p:sld>');
  zip.file('ppt/charts/chart1.xml', '<c:chartSpace><c:title>' + paragraph('변화를 봅니다.') +
    '</c:title><c:v>진행합니다.</c:v><c:v>진행합니다.</c:v></c:chartSpace>');
  zip.file('ppt/diagrams/data1.xml', '<dgm:t>' + paragraph('처리한다.') + '</dgm:t>');
  return fixture(t, 'slides.pptx', await zip.generateAsync({ type: 'nodebuffer' }));
}

test('PPTX follows slide order and reads split runs, bullets, table, chart and diagram once', async t => {
  const file = await presentation(t,
    shape('s2-title', '상태') + shape('s2-title', '점검') + shape('s2-subtitle', '상태 점검') +
    '<p:grpSp><p:sp><p:txBody><a:p><a:pPr><a:buChar char="•"/></a:pPr>' +
    '<a:r><a:t>A &amp; B를 확인합</a:t></a:r><a:r><a:t>니다.</a:t></a:r></a:p>' +
    paragraph('한 번 더 확인한다.') + '</p:txBody></p:sp></p:grpSp>' +
    '<a:tbl><a:tc>' + paragraph('변경이 가능합니다.') + '</a:tc></a:tbl>' +
    '<c:chart r:id="c"/><dgm:relIds r:dm="d"/>');
  const data = report(file);
  assert.equal(data.slides, 2);
  assert.equal(data.warnings.every(item => item.slide === 2), true);
  assert.deepEqual(data.warnings.map(item => item.text), [
    '상태 점검', 'A & B를 확인합니다.', '한 번 더 확인한다.', '변경이 가능합니다.',
    '변화를 봅니다.', '진행합니다.', '처리한다.',
  ]);
});

test('notes and unused parts are skipped, slides without text request a visual check', async t => {
  const clean = await presentation(t, shape('Title 1', '전년 대비 처리량'));
  assert.equal(report(clean).warningCount, 0);
  const empty = await presentation(t, '<p:pic/><p:sp><p:cNvPr hidden="1"/>' +
    paragraph('표시하지 않습니다.') + '</p:sp>');
  assert.deepEqual(report(empty).warnings.map(item => item.code), ['copy.noText']);
});

test('unsupported or malformed inputs exit with status 1 and an error', async t => {
  for (const [name, content] of [
    ['bad.txt', ''], ['corrupt.pptx', 'text'], ['invalid.json', '{'],
    ['empty.json', '{"slides":[]}'], ['bad.json', '[null]'], ['notes.json', '[{"notes":"note"}]'],
  ]) {
    const file = await fixture(t, name, content);
    const got = run(file, '--json');
    assert.equal(got.status, 1, name);
    assert.ok(got.stderr);
    assert.equal(got.stdout, '');
  }
  assert.equal(run().status, 1);
  assert.equal(run('--unknown').status, 1);
});

test('running source and slide number are excluded, repeated body copy is reported', async t => {
  const file = await presentation(t,
    shape('Title', '자동화 적용 범위') + shape('Source', '자동화 적용 범위') +
    shape('Slide number', '자동화 적용 범위') + shape('body', '자동화 적용 범위'));
  const { warnings } = report(file);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].code, 'copy.duplicate');
  assert.equal(warnings[0].field, 'body[0]');
});
