import assert from 'node:assert/strict';
import test from 'node:test';
import { compactPrompt, normalizeDraft } from './draft-format.mjs';
import { validateBrief } from './brief-validation.mjs';

const lead = {kind:'lead', title:'시범 확대 검토', value:'한 달', caption:'제안 기간', body:'담당자 미정'};
const actions = {kind:'actions', title:'후속 작업', note:'적용 범위 확인 필요',
  rows:[['대상', '비결제 서비스'], ['조건', '운영팀 검토']]};
const talks = ['담당자는 정해지지 않았습니다.', '운영팀 검토가 필요합니다.'];
const compact = {slides:[{...lead, talk:talks[0]}, {...actions, talk:talks[1]}]};
const normalize = (draft, expectedSlides=2) => normalizeDraft(
  typeof draft === 'string' ? draft : JSON.stringify(draft), {lang:'ko',expectedSlides});
const canonical = {
  lang:'ko',source:'원문',
  slides:[
    {...lead, label:'개요'},
    {kind:actions.kind, title:actions.title, note:actions.note, items:actions.rows, label:'검토 사항'}
  ],
  notes:talks.map(talk => ({talk, sources:['원문']}))
};

test('compact slides round-trip to the established brief and speaker notes without repairs', () => {
  assert.deepEqual(normalize(compact), {draft:canonical, repairs:[]});
  assert.deepEqual(normalize(canonical), {draft:canonical, repairs:[]});
  const {notes, ...brief} = canonical;
  assert.deepEqual(normalize({brief,notes}).draft, canonical);
  validateBrief(brief, {expectedSlides:2});
  const {draft} = normalize(compactPrompt.split('\n')[1]);
  const {notes: spoken, ...example} = draft;
  assert.equal(spoken.length, 2);
  validateBrief(example, {expectedSlides:2});
});

test('legacy outputs keep labels, inline speaker notes and explicit source attributions', () => {
  const input = JSON.stringify({slides:[{...lead, label:'Plan', source:'Memo', speakerNotes:'Explain the proposal.'}]});
  const {draft} = normalizeDraft(input,{lang:'en',expectedSlides:1});
  assert.equal(draft.lang,'en');
  assert.equal(draft.source,'Provided text');
  assert.equal(draft.slides[0].label,'Plan');
  assert.deepEqual(draft.notes,[{talk:'Explain the proposal.',sources:['Memo']}]);
  assert.deepEqual(normalize({...canonical, notes:talks}).draft, canonical);
  assert.equal(normalize({slides:[lead]}, 1).draft.notes, undefined);
});

test('fenced JSON and one extra closing brace are repaired without rewriting quoted content', () => {
  const special = '문구에 "슬라이드"와 \\ 및 ]]}},{ 포함';
  const input = {slides:[{...actions,talk:special}, {...lead, talk:talks[0]}]};
  const malformed = JSON.stringify(input).replace('},{"kind"','}},{"kind"');
  assert.throws(() => JSON.parse(malformed));
  const {draft, repairs} = normalize('```json\n' + malformed + '\n```');
  assert.deepEqual(draft, normalize(input).draft);
  assert.equal(draft.notes[0].talk,special);
  assert.equal(repairs.length,2);
});

test('split table headers are combined exactly once and data stays in original order', () => {
  const header = ['지표','이전','현재'];
  const data = [['대상','100건','120건'],['완료','90건','117건']];
  for (const rows of [data,[header,...data]]) {
    const {draft,repairs} = normalize({slides:[
      {kind:'table', title:'점검 현황', note:'기준 동일', header, rows, compare:true,
        metrics:[], actions:null, items:[], talk:'두 집단을 같은 기준으로 집계했습니다.'}
    ]},1);
    const {notes,...brief} = draft;
    validateBrief(brief);
    assert.ok(repairs.length);
    assert.equal(brief.slides[0].compare,true);
    assert.deepEqual(brief.slides[0].rows, [header, ...data]);
    assert.equal(Object.hasOwn(brief.slides[0],'header'),false);
  }
});

test('kind-specific rows convert only when each cell is accounted for', () => {
  const metrics = [{detail:'A', value:'50건', label:'대상'}, {detail:'B',value:'23건',label:'완료'}];
  const slide = {kind:'metrics', title:'점검 현황', note:'누계', metrics, talk:'점검 현황입니다.'};
  const {draft} = normalize({slides:[slide]},1);
  assert.deepEqual(draft.slides[0].items, [['대상','50건','A'],['완료','23건','B']]);
  assert.throws(() => normalize({slides:[{...slide, metrics:[{...metrics[0], private:'do not silently drop me'}]}]},1),
    {category:'schema'});
});

test('truncated, duplicate and ambiguous JSON never replaces an existing claim', () => {
  for (const text of [
    '{"slides":[', '{"slides":[], "slid\\u0065s":[]}', '{"slides":[{"value":"a","value":"b"}]}',
    '{"slides":[{}}}', '{"slides":[{}},{}},{}]}','prose '+JSON.stringify(compact),
    JSON.stringify(compact)+'\n'+JSON.stringify(compact)
  ]) assert.throws(() => normalize(text), {category:'json'});
});

test('no slide, note, data or conflicting metadata is silently lost', () => {
  const bad = [
    {...compact,lang:'en'}, {...compact,notes:canonical.notes}, {slides:[compact.slides[0],actions]},
    {slides:[lead]}, {slides:[lead, {...actions, items:[['extra','data']]}]},
    {slides:[lead, {...actions, kind:'__proto__'}]}, {slides:[lead, {...actions, note2:'추가 내용'}]},
    {...compact, command:'PRIVATE'}, {brief:canonical,notes:canonical.notes}, {...compact,layout:'PRIVATE'},
    JSON.parse('{"slides":[{},{}],"__proto__":{"evil":1}}')
  ];
  for (const input of bad) assert.throws(() => normalize(input), e =>
    e.category === 'schema' && typeof e.feedback === 'string' && !e.feedback.includes('PRIVATE'));
});

test('allow only exact request echoes and record normalizations without changing slide content',()=>{
  const parse=(extra,opts={design:'reference'}) => normalizeDraft(
    JSON.stringify({...extra,...compact}),{lang:'ko',expectedSlides:2,...opts});
  const result=parse({expectedSlides:2,design:'reference'});
  assert.deepEqual(result.draft,canonical);
  assert.deepEqual(result.repairs,['echo-expectedSlides','echo-design']);
  for (const extra of [{expectedSlides:'2'},{expectedSlides:3},{design:'other'},{design:{}},{url:'bad'}])
    assert.throws(()=>parse(extra));
  assert.throws(()=>parse({design:'reference'},{}));
});
