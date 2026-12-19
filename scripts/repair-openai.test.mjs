import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const absolute = name => fileURLToPath(new URL(name, import.meta.url));

test('a local chat completion repairs one unsupported decision and rejects incomplete responses', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'brief-model-'));
  const calls = [];
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    calls.push({ path: req.url, body: JSON.parse(raw), authorization: req.headers.authorization });
    res.end(JSON.stringify({ choices: [{ finish_reason: calls.length === 1 ? 'stop' : 'length',
      message: { content: JSON.stringify('시범 연장을 제안합니다') } }] }));
  });
  t.after(async () => { server.close(); await rm(dir, { recursive: true, force: true }); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const draft = { lang: 'ko', source: '메모', slides: [
    { kind: 'lead', label: '안건', title: '시범 연장을 승인했습니다', body: '안건 검토', value: '연장', caption: '제안' },
  ] };
  const source = '회의록 원본. 운영팀은 시범 연장을 제안했다.';
  await writeFile(path.join(dir, 'brief.json'), JSON.stringify(draft));
  await writeFile(path.join(dir, 'source.txt'), source);
  const run = (output, ...flags) => promisify(execFile)(process.execPath, [absolute('build-brief.mjs'),
    'brief.json', output, '--source=source.txt', '--repair-command=' + absolute('repair-openai.mjs'), ...flags], {
    cwd: dir, timeout: 45_000, env: { ...process.env, BRIEF_REPAIR_MODEL: 'local-test',
      BRIEF_REPAIR_BASE_URL: 'http://127.0.0.1:' + server.address().port + '/v1/', BRIEF_REPAIR_API_KEY: 'test-only' },
  });
  await run('deck.html');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/v1/chat/completions');
  assert.equal(calls[0].authorization, 'Bearer test-only');
  assert.equal(calls[0].body.model, 'local-test');
  const payload = JSON.parse(calls[0].body.messages[1].content);
  assert.equal(payload.field, 'title');
  assert.equal(payload.sourceText, undefined);
  assert.match(await readFile(path.join(dir, 'deck.html'), 'utf8'), /시범 연장을 제안합니다/);
  await assert.rejects(run('failed.html', '--repair-include-source'), { stderr: /Repair command failed/ });
  assert.equal(JSON.parse(calls[1].body.messages[1].content).sourceText, source);
  await assert.rejects(readFile(path.join(dir, 'failed.html')), { code: 'ENOENT' });
});
