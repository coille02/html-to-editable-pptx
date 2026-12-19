import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('./build-brief.mjs', import.meta.url));
const lead = { kind: 'lead', label: 'Pilot', title: 'Results', value: 'A', caption: 'Group', body: 'We saw a change.' };
const source = 'Private notes. We counted 10 requests.';
const command = '--repair-command=repair tool.mjs';

async function fixture(t, slide, response) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'brief-repair-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const brief = { lang: 'en', source: 'Notes', slides: [{ ...lead, title: 'Unrelated slide' }, slide] };
  const write = (file, text) => writeFile(path.join(cwd, file), text);
  const read = file => readFile(path.join(cwd, file), 'utf8');
  await write('brief.json', JSON.stringify(brief));
  await write('notes.txt', source);
  await write('repair tool.mjs', `
    import { readFileSync, appendFileSync } from 'node:fs';
    const request = JSON.parse(readFileSync(0, 'utf8'));
    appendFileSync('calls', JSON.stringify(request) + '\\n');
    console.log(JSON.stringify(${response}));`);
  const run = (...args) => exec(process.execPath,
    [cli, 'brief.json', 'deck.html', '--source=notes.txt', ...args], { cwd, timeout: 45_000 });
  const calls = async () => (await read('calls')).trim().split('\n').map(line => JSON.parse(line));
  return { run, calls, read, write, brief };
}

test('repair is opt-in and rechecks a rewritten field against the source and layout', async t => {
  const { run, read, brief, calls } = await fixture(t, { ...lead, body: 'Many words '.repeat(100) },
    "request.attempt === 1 ? '99 requests' : '10 requests'");
  await assert.rejects(run(), { stderr: /s2-body: shorten/ });
  await assert.rejects(read('calls'), { code: 'ENOENT' });
  await run(command, '--repaired-brief=fixed.json');
  const log = await calls();
  assert.deepEqual(log.map(req => [req.slideNumber, req.field, req.attempt]), [[2, 'body', 1], [2, 'body', 2]]);
  assert.match(log[1].error, /absent/);
  assert.doesNotMatch(JSON.stringify(log), /Unrelated slide|Private notes/);
  assert.deepEqual(log[0].slide, brief.slides[1]);
  assert.equal(await read('brief.json'), JSON.stringify(brief));
  assert.deepEqual(JSON.parse(await read('fixed.json')), { ...brief, slides: [brief.slides[0], { ...lead, body: '10 requests' }] });
  assert.match(await read('deck.html'), /10 requests/);
});

test('repair addresses a single item cell and sends source only when requested', async t => {
  const slide = { kind: 'actions', label: 'Decision', title: 'Choose next steps', note: 'Verify the scope.',
    items: [['Evidence', '12 requests'], ['Pilot', 'W'.repeat(120)]] };
  const { run, calls, read, brief } = await fixture(t, slide, "request.attempt === 1 ? '10 requests' : 'Discuss the pilot.'");
  await run(command, '--repaired-brief=fixed.json', '--repair-include-source');
  const log = await calls();
  assert.deepEqual(log.map(r => r.field), ['items[0][1]', 'items[1][1]']);
  assert.equal(log[0].sourceText, source);
  assert.equal(log[0].value, '12 requests');
  slide.items = [['Evidence', '10 requests'], ['Pilot', 'Discuss the pilot.']];
  assert.deepEqual(JSON.parse(await read('fixed.json')), brief);
});

test('the CLI limits repeated invalid replacements and writes no failed deck', async t => {
  const { run, calls, read } = await fixture(t, { ...lead, title: '99 requests' }, "request.attempt + ' requests'");
  await assert.rejects(run(command, '--repaired-brief=fixed.json'), { stderr: /slide 2.title.*absent/ });
  assert.equal((await calls()).length, 3);
  for (const file of ['deck.html', 'fixed.json']) await assert.rejects(read(file), { code: 'ENOENT' });
});

test('reject whole-object edits, overwrites and structural errors', async t => {
  const { run, read, calls, brief } = await fixture(t, { ...lead, title: '99 requests' }, "{body:'Other'}");
  await assert.rejects(run(command, '--repaired-brief=brief.json'));
  await assert.rejects(run(command, '--expected-slides=3'), { stderr: /exactly 3 slides/ });
  await assert.rejects(read('calls'), { code: 'ENOENT' });
  await assert.rejects(run(command), { stderr: /JSON string/ });
  assert.equal((await calls()).length, 1);
  assert.equal(await read('brief.json'), JSON.stringify(brief));
  await assert.rejects(read('deck.html'), { code: 'ENOENT' });
});

test('unknown keys that resemble cell paths cannot direct a repair', async t => {
  const slide = { kind: 'actions', label: 'Check', title: 'Test the contract', note: 'Check the scope.',
    items: [['Choice', 'Keep the pilot'], ['Scope', 'Limit rollout']], 'items[0][1]': 'Unexpected' };
  const { run, read } = await fixture(t, slide, "'Replacement'");
  await assert.rejects(run(command), { stderr: /unknown field/ });
  await assert.rejects(read('calls'), { code: 'ENOENT' });
});

test('existing outputs prevent the first command call and leave the other output untouched', async t => {
  const { run, read, write } = await fixture(t, { ...lead, body: '99 requests' }, "'10 requests'");
  await write('deck.html', 'Keep this file');
  await assert.rejects(run(command, '--repaired-brief=fixed.json'), { stderr: /new output/ });
  assert.equal(await read('deck.html'), 'Keep this file');
  for (const file of ['calls', 'fixed.json']) await assert.rejects(read(file), { code: 'ENOENT' });
});

test('a valid deck skips the command even with repair enabled', async t => {
  const { run, read } = await fixture(t, lead, "'Unexpected'");
  await run(command);
  await assert.rejects(read('calls'), { code: 'ENOENT' });
  assert.match(await read('deck.html'), /We saw a change/);
});

test('a table repair cannot alter a neighboring column or the header', async t => {
  const slide = { kind: 'table', title: 'Compare results', label: 'Pilot', note: 'Check the scope.',
    rows: [['Team', 'Status'], ['East', 'Ready'], ['West', '99 requests']] };
  const { run, read, calls } = await fixture(t, slide, "'10 requests'");
  await run(command, '--repaired-brief=fixed.json');
  assert.deepEqual((await calls()).map(r => r.field), ['rows[2][1]']);
  slide.rows[2][1] = '10 requests';
  assert.deepEqual(JSON.parse(await read('fixed.json')).slides[1], slide);
});

test('an oversized command response aborts before any edits are published', async t => {
  const { run, read } = await fixture(t, { ...lead, body: '99 requests' }, "'x'.repeat(70_000)");
  await assert.rejects(run(command), { stderr: /Repair command failed for slide 2.body/ });
  await assert.rejects(read('deck.html'), { code: 'ENOENT' });
});

test('only a single wrapped cell taller than the table region is eligible for repair', async t => {
  const long = 'Detailed notes '.repeat(115);
  const slide = { kind: 'table', title: 'Compare results', label: 'Pilot', note: 'Check the scope.',
    rows: [['Team', 'Status'], ['East', 'Ready'], ['West', long]] };
  const { run, read, calls } = await fixture(t, slide, "'Summary'");
  await run(command, '--repaired-brief=fixed.json');
  assert.deepEqual((await calls()).map(r => r.field), ['rows[2][1]']);
  slide.rows[2][1] = 'Summary';
  assert.deepEqual(JSON.parse(await read('fixed.json')).slides[1], slide);

  slide.rows[2] = [long, long];
  const ambiguous = await fixture(t, slide, "'Summary'");
  await assert.rejects(ambiguous.run(command), { stderr: /s2-table: content exceeds/ });
  await assert.rejects(ambiguous.read('calls'), { code: 'ENOENT' });
});
