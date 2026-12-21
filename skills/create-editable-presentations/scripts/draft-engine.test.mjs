import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { evaluateDraft, layoutFeedback } from './draft-engine.mjs';

const read = f => readFile(new URL('../assets/server-patch/' + f, import.meta.url), 'utf8');
test('infer calculated changes only on matching observations and preserve explicit opt-out', async () => {
  const context = {sourceText:await read('source.txt'),options:{lang:'ko',expectedSlides:4,validateOnly:true}};
  const draft = {...JSON.parse(await read('brief.json')), notes:JSON.parse(await read('notes.json'))};
  const table = draft.slides[1];
  const run = () => evaluateDraft(JSON.stringify(draft), context, null);
  delete table.compare;
  const calculated = await run();
  assert.equal(calculated.category,null);
  assert.deepEqual(calculated.calculatedSlides,[2]);
  table.compare = false;
  assert.deepEqual((await run()).calculatedSlides,[]);
  delete table.compare;
  table.rows[2].splice(1,2,'234건','188건');
  assert.ok((await run()).category);
});
test('repair prompts locate compact and legacy fields without leaking raw slide text', () => {
  const brief = {slides:[{}, {items:[['a','b','c']]}, {items:[['a','b']]}]};
  const feedback = (msg,format='compact') => layoutFeedback('art-cover '+msg+' sensitive input','slides',brief,format);
  assert.match(feedback('s2-item-1-value'),/^slide 2\.rows\[0\]\[1\]: Shorten/);
  assert.match(feedback('s2-item-1-detail','legacy'),/^slide 2\.items\[0\]\[2\]/);
  assert.match(feedback('s3-node-0-detail'),/^slide 3\.rows\[0\]\[1\]/);
  assert.match(feedback('s2-table shorten rows[2][1]'),/^slide 2\.rows\[2\]\[1\]/);
  assert.match(feedback('s1-value'),/ONE short value/);
  for (const field of ['s1-body','s1-title','s2-item-1-value'])
    assert.doesNotMatch(feedback(field), /cover|sensitive/);
});
