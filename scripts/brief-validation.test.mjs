import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compareRows, reviewBrief, validateBrief } from '../skills/create-editable-presentations/scripts/brief-validation.mjs';

test('target and forecast columns stay visible without being presented as observed changes', () => {
  for (const header of ['다음 분기 목표', '전망치', 'Q3 target', 'Forecast',
    '목표(안)', '목표(3분기)', '예상 실적', '예상 결과', '3분기(전망)', 'Forecast (Q4)', 'Target Q3', 'Target (proposed)', 'Q3 (forecast)',
    '전년 목표', '목표 인원', '3분기 목표 인원', '예상 매출', 'Target headcount', 'Projected revenue',
    'Plan B forecast', 'Target group estimate', 'Plan A projections', 'Target group 예상', 'Q4 estimates']) {
    const rows = [['Metric', 'Current', header], ['Rate', '10%', '15%'], ['Count', '200', '300']];
    const table = { kind: 'table', label: 'Status', title: 'Next quarter', rows, note: 'Review the goal' };
    const check = (compare) => validateBrief({ lang: 'en', source: 'Notes', slides: [{ ...table, compare }] });
    assert.throws(() => check(true), /slide 1\.rows\[0\].*observed results/);
    assert.doesNotThrow(() => check(false));
  }
  const actuals = [['지표', '2분기 목표 달성률', '3분기 목표 달성률'], ['신청', '80%', '90%'], ['참석', '75%', '70%']];
  assert.doesNotThrow(() => compareRows(actuals, 'ko'));
  actuals[0] = ['지표', '이전 실적', '목표 대비 실적'];
  assert.doesNotThrow(() => compareRows(actuals, 'ko'));
  actuals[0] = ['Metric', 'Target attainment', 'Forecast accuracy'];
  assert.doesNotThrow(() => compareRows(actuals, 'en'));
});

test('a named plan or target group can label observed columns', () => {
  for (const [earlier, later] of [['Before', 'Plan B'], ['Before', 'Target group'],
    ['Plan B before', 'Plan B after'], ['Target group before', 'Target group after'],
    ['Active plans before', 'Active plans after']]) {
    const rows = [['Metric', earlier, later], ['Rate', '10%', '15%'], ['Count', '200', '300']];
    assert.equal(compareRows(rows, 'en')[1][3], '+5 pp', later);
  }
});

test('pilot comparisons keep the original order even when the table rephrases the time labels', async () => {
  const fixture = (file) => readFile(new URL('../docs/quality/' + file, import.meta.url), 'utf8');
  const brief = JSON.parse(await fixture('pilot.reviewed.json'));
  const sourceText = await fixture('meeting.txt');
  assert.doesNotThrow(() => validateBrief(brief, { sourceText }));
  const row = brief.slides[1].rows[1];
  [row[1], row[2]] = [row[2], row[1]];
  assert.throws(() => validateBrief(brief, { sourceText }), /slide 2\.rows\[1\].*reversed/);
  const arrow = sourceText.replace('42초, 변경 후', '42초 → 변경 후');
  assert.throws(() => validateBrief(brief, { sourceText: arrow }), /slide 2\.rows\[1\].*reversed/);
});

const comparison = {
  kind: 'table', label: 'Pilot', title: 'Request volume', compare: true, note: 'Observed results',
  rows: [['Metric', 'Before', 'After'], ['Requests', '100', '120'], ['Errors', '5%', '3%']],
};
const englishNotes = 'Requests rose from 100 to 120. Errors fell from 5% to 3%.';
const checkComparison = (slide, sourceText = englishNotes) =>
  validateBrief({ lang: 'en', source: 'Notes', slides: [{ ...comparison, ...slide }] }, { sourceText });

test('headcounts of people who reached a target are observed results', () => {
  const source = '서울은 전년 목표 달성 인원 800명, 올해 목표 달성 인원 960명. 부산은 전년 640명, 올해 720명.';
  const rows = [['지역', '전년 목표 달성 인원', '올해 목표 달성 인원'], ['서울', '800명', '960명'], ['부산', '640명', '720명']];
  assert.doesNotThrow(() => checkComparison({ rows }, source));
  assert.equal(compareRows(rows, 'ko')[1][3], '+160명 (+20%)');
  for (const metric of ['목표 달성자 수', 'Forecast errors']) {
    rows[0] = ['지역', '전년 ' + metric, '올해 ' + metric];
    assert.doesNotThrow(() => checkComparison({ rows }, source.replaceAll('목표 달성 인원', metric)));
  }
  for (const projected of ['올해 목표 인원', '예상 달성 인원', '올해 목표 달성 인원(예상)']) {
    rows[0][2] = projected;
    assert.throws(() => checkComparison({ rows }, source), /observed results/);
  }
});

test('period labels can include numbers between repeated observations', () => {
  const rows = structuredClone(comparison.rows);
  rows[0] = ['Metric', 'Q1', 'Q2'];
  const source = 'Requests Q1: 100, Q2: 120. Errors 5%, 3%.';
  assert.doesNotThrow(() => checkComparison({ rows }, source + ' Requests then fell from 120 to 100.'));
  rows[1] = ['Requests', '120', '100'];
  assert.throws(() => checkComparison({ rows }, source + ' Peak: 120.'), /reversed/);
  assert.doesNotThrow(() => checkComparison({ rows }, 'Q1: 100, 110. Q2: 120, 130. Peak: 120. Errors 5%, 3%.'));
});

test('explicit transitions establish order even when an endpoint is repeated', () => {
  assert.doesNotThrow(() => checkComparison({}));
  const rows = structuredClone(comparison.rows);
  rows[1] = ['Requests', '120', '100'];
  for (const source of [englishNotes, englishNotes + ' Peak: 120.', '변경 전 100, 변경 후 120. 오류 5%, 3%.', '기존 100에서 변경 후 120으로. 오류 5%, 3%.',
    'Peak: 120. Requests rose from 100 to 120. Errors: 5%, 3%.',
    '기존 100에서 120으로 늘었다. 최고 120. 오류 5%, 3%.',
    'Requests 100 → 120. Peak: 120. Errors: 5%, 3%.',
    'Requests before: 100, after: 120. Errors fell from 5% to 3%.',
    'Requests before: 100; after: 120. Errors fell from 5% to 3%.',
    'Before: 100 requests. After: 120 requests. Errors fell from 5% to 3%.']) {
    assert.doesNotThrow(() => checkComparison({}, source));
    assert.throws(() => checkComparison({ rows }, source), /slide 1\.rows\[1\].*reversed/);
  }
  for (const source of ['Requests: 100, 120. Errors: 5%, 3%.', 'Requests: 100, 120. Peak: 120. Errors: 5%, 3%.',
    'Requests fell from 120 to 100. Requests then rose from 100 to 120. Errors: 5%, 3%.',
    'Requests range from 100 to 120. Errors: 5%, 3%.', 'Requests varied from 100 to 120. Errors: 5%, 3%.',
    'Requests fluctuated from 100 to 120. Errors: 5%, 3%.']) {
    assert.doesNotThrow(() => checkComparison({ rows }, source));
  }
});

test('a repeated peak never authorizes reversing a stated decline', () => {
  const source = 'Requests fell from 120 to 100 at peak 120. Errors fell from 5% to 3%.';
  const rows = structuredClone(comparison.rows);
  rows[1] = ['Requests', '120', '100'];
  assert.doesNotThrow(() => checkComparison({ rows }, source));
  assert.throws(() => checkComparison({}, source), /slide 1\.rows\[1\].*reversed/);
});

test('signed observations cannot be paired with the opposite direction', () => {
  const check = note => checkComparison({ note }, englishNotes + ' 매출 변동률은 -4.2%, 비용 변동률은 +7%다.');
  for (const note of ['매출은 -4.2% 하락했다', '비용은 +7% 상승했다', '비용은 +7% 올랐다', 'Revenue rose to -4.2%',
    'The interval has a +7% lower bound.']) {
    assert.doesNotThrow(() => check(note));
  }
  for (const note of ['매출은 -4.2% 상승했다', '비용은 +7% 감소했다', 'Revenue grew by -4.2%', '매출은 -4.2% 올랐다']) {
    assert.throws(() => check(note), /slide 1\.note.*direction/, note);
  }
});

test('a reported growth rate can be negative without asserting an increase', () => {
  const note = 'Revenue had a -4.2% growth rate.';
  const source = englishNotes + ' ' + note;
  assert.doesNotThrow(() => checkComparison({ note }, source));
  for (const observed of ['Revenue growth of -4.2%.', 'Revenue growth -4.2%.', 'Revenue posted -4.2% growth.']) {
    assert.doesNotThrow(() => checkComparison({ note: observed }, englishNotes + ' ' + observed));
  }
  assert.throws(() => checkComparison({ note: 'Revenue grew by -4.2%.' }, source), /direction/);
  assert.throws(() => checkComparison({ note: 'Revenue had a +4.2% growth rate.' }, source), /absent/);
});

test('English wording must agree with observed and calculated changes', () => {
  for (const title of ['Request volume fell by 20%', 'Requests dropped 20%', 'A 20% decrease in requests',
    'Requests decrease by 20%', 'A decline of 20%', 'Volume falls 20%', 'Request volume was 20% lower']) {
    assert.throws(() => checkComparison({ title }), /slide 1\.title.*20%/, title);
  }
  for (const title of ['Request volume rose by 20%', 'Requests grew 20%', 'Errors fell by 2 pp',
    'Request volume was 20% higher', 'Errors were 2 pp lower']) {
    assert.doesNotThrow(() => checkComparison({ title }));
  }
  const source = englishNotes + ' Costs declined by 8%.';
  assert.throws(() => checkComparison({ note: 'Costs increased 8%' }, source), /slide 1\.note.*direction/);
  assert.doesNotThrow(() => checkComparison({ note: 'An 8% decrease in costs' }, source));
});

test('Korean verbs keep the direction of observed and calculated changes', () => {
  const source = englishNotes + ' 매출은 8% 축소됐습니다. 비용은 7% 확대됐습니다.';
  for (const verb of ['커졌습니다', '확대됐습니다']) {
    assert.throws(() => checkComparison({ note: '매출은 8% ' + verb }, source), /note.*direction/);
    assert.doesNotThrow(() => checkComparison({ note: '비용은 7% ' + verb }, source));
  }
  for (const verb of ['떨어졌습니다', '축소됐습니다']) {
    assert.throws(() => checkComparison({ note: '비용은 7% ' + verb }, source), /note.*direction/);
    assert.throws(() => checkComparison({ title: '요청은 20% ' + verb }), /title.*20%/);
    assert.doesNotThrow(() => checkComparison({ note: '매출은 8% ' + verb }, source));
  }
});

test('a change noun can introduce a comparison period without losing its direction', () => {
  const up = 'Costs recorded a 5% increase from last year.';
  const down = 'Costs recorded a 5% decline from last year.';
  const increase = 'Requests 100, 120. Errors 3%. Costs rose by 5% year over year.';
  const decrease = 'Requests 100, 120. Errors 3%. Costs fell by 5% year over year.';
  assert.throws(() => checkComparison({ note: up }, decrease), /note.*direction/);
  assert.throws(() => checkComparison({ note: down }, increase), /note.*direction/);
  assert.doesNotThrow(() => checkComparison({ note: up }, increase));
  assert.doesNotThrow(() => checkComparison({ note: down }, decrease));
  assert.doesNotThrow(() => checkComparison({ note: 'Costs 5% rose by 2%.' }, decrease + ' Costs rose by 2%.'));
  assert.doesNotThrow(() => checkComparison({ note: 'Costs 5% fell from 7%.' }, increase + ' Costs were 7%.'));
});

test('English changes agree on both sides of the figure and preserve endpoints', () => {
  const source = 'Requests rose from 100 to 120. Errors 5% fell to 3%.';
  for (const note of ['Error rate 5% rose.', 'Error rate rose by 5%.', 'Errors 5% increased.',
    'Errors have risen by 5%.', 'Errors grew 5%.', 'Errors were climbing by 5%.']) {
    assert.throws(() => checkComparison({ note }, source), /note.*direction/, note);
  }
  for (const note of ['Errors 5% fell to 3%.', 'Errors fell from 5% to 3%.', 'Errors 5% declined.',
    'Errors have dropped to 3%.']) {
    assert.doesNotThrow(() => checkComparison({ note }, source), note);
  }
  const increase = 'Requests 100 grew to 120. Errors 3% rose to 5%.';
  for (const note of ['Errors 3% fell.', 'Errors 3% decreased.', 'Errors have fallen by 3%.',
    'Errors were dropping by 3%.', 'Errors declined by 3%.']) {
    assert.throws(() => checkComparison({ note }, increase), /note.*direction/, note);
  }
  for (const note of ['Revenue -5% rose to -3%.', 'Revenue +5% fell to +3%.', '수익률은 -5%에서 -3%로 커졌습니다.',
    'The operating margin of -5% rose steadily to -3%.']) {
    assert.doesNotThrow(() => checkComparison({ note }, englishNotes + ' ' + note), note);
  }
});

test('source checks reject explicitly reversed changes and unambiguous before/after pairs', () => {
  const rows = [['지표', '시범 전', '시범 후'], ['누락률', '0.8%', '0.3%'], ['지연', '42초', '17초']];
  const slide = { kind: 'table', label: '실적', title: '운영 성과', rows, compare: true, note: '비용 4.2% 감소' };
  const sourceText = '비용 4.2% 하락. 시범 전 누락률은 0.8%, 시범 후에는 0.3%였다. 지연은 42초에서 17초로 감소했다.';
  const check = override => validateBrief({ lang: 'ko', source: '메모', slides: [{ ...slide, ...override }] }, { sourceText });
  assert.doesNotThrow(() => check({}));
  assert.doesNotThrow(() => check({ note: '변동 폭 4.2%' }));
  assert.throws(() => check({ note: '비용 4.2% 상승' }), /slide 1\.note.*direction/);
  for (const index of [1, 2]) {
    const switched = structuredClone(rows);
    switched[index] = [rows[index][0], rows[index][2], rows[index][1]];
    assert.throws(() => check({ rows: switched }), /slide 1\.rows.*reversed/);
  }
});

test('editorial review points back to the smaller-model drafts without rewriting them', async () => {
  const fixture = (file) => readFile(new URL('../docs/quality/' + file, import.meta.url), 'utf8');
  for (const [name, original, paths] of [
    ['pilot.initial', 'meeting', ['slide 1.title', 'slide 1.density', 'slide 1.title', 'slide 2.title',
      'slide 3.title', 'slide 3.density', 'slide 3.label/title', 'slide 4.title', 'slide 4.density']],
    ['pilot.brief', 'meeting', ['slide 1.title', 'slide 1.density', 'slide 2.title', 'slide 3.title',
      'slide 3.density', 'slide 3.label/title', 'slide 4.title', 'slide 4.density']],
    ['library.brief', 'library', ['slide 1.title', 'slide 1.density', 'slide 2.title', 'slide 2.density',
      'slide 3.title', 'slide 3.density', 'slide 3.items[1]', 'slide 3.items[2]']],
  ]) {
    const brief = JSON.parse(await fixture(name + '.json'));
    const copy = structuredClone(brief);
    const issues = reviewBrief(brief, { sourceText: await fixture(original + '.txt') });
    assert.deepEqual(issues.map(issue => issue.split(':')[0]), paths);
    assert.deepEqual(brief, copy);
  }
});

test('review distinguishes a proposed action from a commitment and allows documented costs', () => {
  const slide = { kind: 'actions', label: 'Costs', title: 'Consider the pilot',
    items: [['Survey', 'We will survey the users.'], ['Proposal', 'Consider extending the pilot.']], note: 'Review the plan.' };
  const check = sourceText => reviewBrief({ lang: 'en', slides: [slide] }, { sourceText });
  assert.deepEqual(check('The costs are recorded. The team approved the plan.'), []);
  assert.deepEqual(check('The proposed cost is $15.').map(m => m.split(':')[0]), ['slide 1.items[0]']);
  assert.deepEqual(check(''), []);
});

test('paired observations use exact differences, prior denominators and percentage points', () => {
  const rows = [['지표', '이전', '이후'], ['신청', '800명', '960명'], ['참석', '640명', '720명'], ['참석률', '80%', '75%']];
  assert.deepEqual(compareRows(rows, 'ko').map(r => r[3]), ['변화 (계산)', '+160명 (+20%)', '+80명 (+12.5%)', '−5%p']);
  assert.equal(rows[0].length, 3);
  const more = [['Metric', 'Before', 'After'], ['Errors', '0.81%', '0.3%'], ['Delay', '42ms', '17ms'], ['Count', '0', '120']];
  assert.deepEqual(compareRows(more, 'en').map(r => r[3]), ['Change (calculated)', '−0.51 pp', '−25ms (−59.5%)', '+120']);
});

test('only the headline of the matched comparison may cite its verified growth rates', () => {
  const rows = [['지표', '이전', '이후'], ['신청', '800명', '960명'], ['참석', '640명', '720명']];
  const slide = { kind: 'table', label: '실적', title: '신청은 20% 늘고 참석은 12.5% 늘었습니다', rows, compare: true, note: '참석 증가 폭이 작습니다.' };
  const check = (override) => validateBrief({ lang: 'ko', source: '메모', slides: [{ ...slide, ...override }] },
    { sourceText: '신청 800명, 960명. 참석 640명, 720명.' });
  assert.doesNotThrow(() => check({}));
  assert.throws(() => check({ compare: false }), /20%.*absent/);
  assert.throws(() => check({ title: '신청이 21% 증가했습니다' }), /21%.*absent/);
  assert.throws(() => check({ title: '신청은 -20%였습니다' }), /-20%.*absent/);
  assert.throws(() => check({ note: '목표는 20%입니다.' }), /20%.*absent/);
});

test('a calculated decline needs a matching sign or nearby Korean wording in the comparison title', () => {
  const rows = [['지표', '이전', '이후'], ['누락률', '0.8%', '0.3%'], ['지연', '42초', '17초']];
  const slide = { kind: 'table', label: '실적', title: '누락률은 0.5%p 하락하고 지연은 25초 단축됐습니다',
    rows, compare: true, note: '측정 결과입니다.' };
  const check = (override) => validateBrief({ lang: 'ko', source: '메모', slides: [{ ...slide, ...override }] },
    { sourceText: '누락률 0.8%, 0.3%. 지연 42초, 17초.' });
  assert.doesNotThrow(() => check({}));
  assert.doesNotThrow(() => check({ title: '누락률 −0.5%p, 지연 59.5% 감소' }));
  for (const title of ['누락률 0.5%p', '누락률 +0.5%p 하락', '누락률은 0.5%p 상승하고 지연은 25초 단축됐습니다',
    '누락률 0.5%p 하락, 지연 25초 증가', '누락률 0.5% 하락', '지연은 25초입니다']) {
    assert.throws(() => check({ title }), /slide 1\.title.*absent/, title);
  }
  assert.throws(() => check({ compare: false }), /0\.5%p.*absent/);
  assert.throws(() => check({ note: '지연은 25초 단축됐습니다.' }), /slide 1\.note.*absent/);
  assert.throws(() => check({ rows: rows.map(([label, a, b]) => [label, b, a]) }), /0\.5%p.*absent/);
});

test('opt-in comparisons reject unmatched units, mismatched column counts and ungrounded inputs', () => {
  const rows = [['Group', 'Before', 'After'], ['Time', '300ms', '20s'], ['Share', '10%', '12%']];
  const slide = { kind: 'table', title: 'Pilot outcome', label: 'Pilot', rows, note: 'Measured results', compare: true };
  const check = (options) => validateBrief({ lang: 'en', source: 'Notes', slides: [{ ...slide, ...options }] });
  assert.throws(() => check({}), /slide 1\.rows\[1\]/);
  assert.throws(() => check({ compare: 'yes' }), /slide 1\.compare/);
  assert.throws(() => check({ rows: rows.map(row => row.slice(0, 2)) }), /earlier/);
  assert.doesNotThrow(() => check({ compare: false }));
  rows[1][2] = '20ms';
  assert.throws(() => validateBrief({ lang: 'en', source: 'Notes', slides: [slide] },
    { sourceText: '300ms, 10%, 12%' }), /20ms.*absent/);
});

const readExample = (file) => readFile(new URL('../examples/' + file, import.meta.url), 'utf8');
const lead = {
  kind: 'lead', label: '2026 Q2', title: '인프라 최적화 프로그램 승인을 요청합니다',
  body: '매출총이익률이 3%p 하락했습니다.',
  value: '90일', caption: '프로그램 기간',
};
const ko = {
  lang: 'ko', source: '경영진 메모 12쪽', slides: [
    { ...lead, body: '클라우드 비용 상승으로 매출총이익률이 3%p 하락했습니다.' },
    {
      kind: 'metrics', label: '실적', title: '반복매출은 늘고 수익성은 하락했습니다',
      items: [['반복매출', '18%', '전년 동기 대비 증가'], ['매출총이익률', '3%p', '하락']],
      note: '기업 고객 이탈은 전분기 대비 개선됐습니다.',
    },
    {
      kind: 'steps', label: '계획', title: '비용 기준선을 정한 뒤 절감 효과를 검증합니다',
      items: [['1~30일', '비용 기준선', '빠른 절감'], ['31–60일', '워크로드', '최적화'], ['61~90일', '효과 검증', '운영 표준화']],
      note: '절감 목표액과 예산은 미제공입니다.',
    },
  ],
};

test('Korean brief preserves units and ranges, with footer page numbers outside numeric checks', async () => {
  const sourceText = await readExample('generation-matrix/source-executive-ko.txt');
  assert.doesNotThrow(() => validateBrief(ko, { sourceText, expectedSlides: 3 }));
});

test('English brief uses quantities from the original markdown, including table and action cells', async () => {
  const sourceText = await readExample('source-to-board-brief.md');
  const en = {
    lang: 'en', source: 'Fictional board brief', slides: [
      {
        kind: 'table', label: 'Q1 2026', title: 'Revenue grew as support responded faster',
        rows: [['Metric', 'Q1 2025', 'Q1 2026'], ['ARR', '$18.4M', '$26.1M'], ['First response', '5.8h', '3.6h']],
        note: 'ARR grew 42% year over year.', source: 'Operating notes, p. 19',
      },
      {
        kind: 'actions', label: '90-day plan', title: 'Shift $420K to onboarding and integration capacity',
        items: [['Automate setup', 'Focus on the first 14 days.'], ['Protect delivery', 'Reserve capacity for both pilots.']],
        note: 'The goal is to lift conversion from 21% to 25%.',
      },
    ],
  };
  assert.doesNotThrow(() => validateBrief(en, { sourceText }));
  en.slides[0].rows[2][2] = '3.6%';
  assert.throws(() => validateBrief(en, { sourceText }), /slide 1\.rows\[2\]\[2\].*3\.6%/);
});

test('source checks reject changed units, sign, decimal, period, bound, range and invented numbers', () => {
  const sourceText = '2026 Q2, 90일, 3%p, 0.2% 이하, $26.1M, 1~30일, 31~60일, −4.2%, 1,000명, Q1 2025';
  const check = (value) => validateBrief({ ...ko, slides: [{ ...lead, value }] }, { sourceText });
  for (const valid of ['0.2% 이하', '$26.1M', '1~30일', '-4.2%', '1,000명', 'Q1 2025']) {
    assert.doesNotThrow(() => check(valid));
  }
  for (const wrong of ['3%', '0.2% 이상', '€26.1M', '$26.1K', '26.1M', '$26M', '1~60일', '+4.2%',
    '4.2%', '100명', '1,000건', '0명', 'Q1 2026', '30일', '91일']) {
    assert.throws(() => check(wrong), /slide 1\.value.*source/, wrong);
  }
});

test('compound amounts keep the scale and currency together', () => {
  for (const [original, equivalent, wrong] of [
    ['5천만 원', '5천만원', ['5천억 원', '5', '5천만', '5천만 달러']],
    ['2억 5백만 원', '2억5백만원', ['2억', '5백만 원', '2억 5천만 원', '2억 5백만 엔']],
    ['5천만 USD', '5천만 USD', ['5천만 KRW', '5천만 원']],
    ['5 million USD', '5 million USD', ['5 million KRW', '5 million', '5 billion USD']],
  ]) {
    const sourceText = '2026 Q2, 90일, 3%p. 예산은 ' + original + '입니다.';
    const check = value => validateBrief({ ...ko, slides: [{ ...lead, value }] }, { sourceText });
    assert.doesNotThrow(() => check(equivalent));
    for (const value of wrong) assert.throws(() => check(value), /slide 1\.value.*absent/, value);
  }
});

test('year and quarter cannot be recombined or split into standalone numbers', () => {
  const check = (sourceText, value) => validateBrief({ ...ko, slides: [{ ...lead, label: '기간', value }] },
    { sourceText: '90일, 3%p. ' + sourceText });
  for (const [periods, valid, wrong] of [
    ['2025년 1분기, 2026년 2분기', '2025년1분기', ['2025년 2분기', '2026년 1분기', '2분기', '2025년']],
    ['2025Q1, 2026Q2', '2025 Q1', ['2025Q2', '2026Q1', 'Q1', '1', '2025Q']],
    ['Q1 2025, Q2 2026', 'Q1 2025', ['Q2 2025', 'Q1 2026', 'Q1']],
  ]) {
    assert.doesNotThrow(() => check(periods, valid));
    for (const value of wrong) assert.throws(() => check(periods, value), /slide 1\.value.*absent/, value);
  }
  assert.doesNotThrow(() => check('2026년 3분기 운영 현황. 3분기 신청자', '3분기'));
});

test('Korean dates keep both endpoints together and separate from day counts', () => {
  const sourceText = '2026 Q2, 90일, 3%p, 9월 1일부터 9월 14일까지, 10월 1일부터 10월 20일까지, 1~30일';
  const check = (value) => validateBrief({ ...ko, slides: [{ ...lead, value }] }, { sourceText });
  for (const date of ['9월 1일~14일', '9월 1일~9월 14일', '09월 01일 – 14일', '9월 1일부터 9월 14일까지', '1~30일']) {
    assert.doesNotThrow(() => check(date));
  }
  for (const date of ['9월 1일~15일', '9월 2일~14일', '10월 1일~14일', '9월 1일~10월 20일',
    '9월 1일~30일', '9월 1일', '14일', '1~14일', '2026년 9월 1일~14일']) {
    assert.throws(() => check(date), /slide 1\.value.*source/, date);
  }
});

test('Korean particles preserve percentage points, threshold direction and p95', () => {
  const sourceText = '2026 Q2, 90일, 3%p가 하락했다. p95 응답시간 180ms, 오류율 0.2% 이하, 표본 99개';
  const check = (body) => validateBrief({ ...ko, slides: [{ ...lead, body }] }, { sourceText });
  assert.doesNotThrow(() => check('P95는 180ms, 오류율은 0.2% 이하로 유지됐고 3%p를 줄였습니다.'));
  for (const wrong of ['p99', '95', '95%', '0.2% 이상', '0.2%', '0.2%p 이하', '3%를', '180s']) {
    assert.throws(() => check(wrong), /slide 1\.body.*source/, wrong);
  }
});

test('Markdown list markers are not signs and do not join quantities on separate lines', () => {
  const sourceText = '2026 Q2, 90일, 3%p\r\n- 10% 증가\r\n  - 30일 시범\r\n+ 120명 신청\r\n- -12% 하락\r\n- +23건 증가\r\n− 4.2%';
  const check = (value) => validateBrief({ ...ko, slides: [{ ...lead, value }] }, { sourceText });
  for (const value of ['10%', '30일', '120명', '-12%', '+23건', '-4.2%']) assert.doesNotThrow(() => check(value));
  for (const value of ['-10%', '-30일', '+120명', '12%', '23건', '4.2%']) {
    assert.throws(() => check(value), /slide 1\.value.*absent/, value);
  }
});

test('English scale words, percentage points and percentages cannot substitute for one another', () => {
  const sourceText = '2026 Q2, 90일, 3%p. Revenue was $5 million. Margin changed by 2 pp. Sales rose 7 percent.';
  const check = (value) => validateBrief({ ...ko, slides: [{ ...lead, value }] }, { sourceText });
  for (const value of ['$5 million', '2 pp', '7 percent']) assert.doesNotThrow(() => check(value));
  for (const value of ['$5 billion', '$5', '2', '2%', '7 percentage points', '7']) {
    assert.throws(() => check(value), /slide 1\.value.*absent/, value);
  }
});

test('brief schema points to the field to repair and rejects count and repeated titles', () => {
  const check = (slide) => validateBrief({ ...ko, slides: [slide] });
  assert.throws(() => validateBrief(ko, { expectedSlides: 4 }), /exactly 4/);
  assert.throws(() => validateBrief({ ...ko, extra: true }), /brief\.extra/);
  assert.throws(() => validateBrief({ ...ko, slides: [lead, { ...lead, title: ' ' + lead.title }] }), /slide 2\.title/);
  assert.throws(() => check({ ...lead, kind: 'other' }), /slide 1\.kind/);
  assert.throws(() => check({ ...lead, note: 'extra' }), /slide 1\.note/);
  assert.throws(() => check({ ...lead, body: 'TODO' }), /slide 1\.body/);
  assert.throws(() => check({ ...lead, label: '  ' }), /slide 1\.label/);
  assert.throws(() => check({ kind: 'lead', label: '제안', title: '승인 요청' }), /slide 1\.body/);
  assert.throws(() => check({ ...ko.slides[2], items: [] }), /slide 1\.items/);
  assert.throws(() => check({ ...ko.slides[1], items: [['a', 'b', 'c'], ['d', 'e']] }), /items\[1\]/);
  const table = { kind: 'table', label: '실적', title: '비교', note: '출처 참고' };
  assert.throws(() => check({ ...table, rows: [['a', 'b'], ['a', 'b'], ['c']] }), /rows\[2\]/);
  assert.throws(() => check({ ...table, rows: [['a'], ['b'], ['c']] }), /rows\[0\]/);
});

test('Korean percentage points stay distinct from percentage changes and bare numbers', () => {
  const check = (original, body) => validateBrief({ ...ko, slides: [{ ...lead, body }] },
    { sourceText: '2026 Q2, 90일. 영업이익률이 ' + original + ' 하락했다.' });
  for (const points of ['3%포인트', '3퍼센트포인트', '3 퍼센트 포인트', '3%p', '3%P']) {
    for (const wrong of ['3%', '3퍼센트', '3']) {
      assert.throws(() => check(points, wrong + ' 하락'), /slide 1\.body.*absent/, points + ' / ' + wrong);
    }
    assert.doesNotThrow(() => check(points, points + '가 하락했다.'));
    assert.doesNotThrow(() => check(points, '3%p가 하락했다.'));
    assert.throws(() => check('3%', points + ' 하락'), /slide 1\.body.*absent/);
  }
});

for (const [format, original, valid, wrong] of [
  ['Korean months', '2025년 1월과 2026년 2월', '2025년1월', ['2025년 2월', '2026년 1월', '2025년', '2월']],
  ['ISO dates', '2026-01-01과 2026-02-28', '2026-02-28', ['2026-01-28', '2026-02-01', '2026-01', '28']],
  ['month ranges', '2026년 1월부터 2월까지', '2026년 1월~2월', ['2026년 1월', '2월']],
  ['month ranges ending on a day', '2025년 1월부터 3월 31일까지, 2026년 1월부터 3월 15일까지',
    '2025년 1월~3월 31일', ['2025년 1월부터 3월 15일까지', '2026년 1월~3월 31일', '2025년 1월~3월', '31일']],
  ['ISO date ranges', '2026-01-01 ~ 2026-02-28', '2026-01-01–2026-02-28', ['2026-01-01', '2026-02-28']],
]) {
  test(format + ' cannot be split or recombined', () => {
    const check = value => validateBrief({ ...ko, slides: [{ ...lead, value }] },
      { sourceText: '2026 Q2, 3%p. 집계 기간은 ' + original + '입니다.' });
    assert.doesNotThrow(() => check(original));
    for (const value of wrong) assert.throws(() => check(value), /slide 1\.value.*absent/, value);
    assert.doesNotThrow(() => check(valid));
  });
}
