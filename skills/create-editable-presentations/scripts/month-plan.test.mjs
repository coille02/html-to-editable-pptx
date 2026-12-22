import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canPlanMonths, monthGrid, renderMonthPlan} from './month-plan.mjs';
import {renderReference} from './reference-layouts.mjs';

const trial = {
  kind:'table', label:'개통 계획', title:'8월에 검증과 교육을 함께 진행',
  rows:[
    ['작업','기간','주요 내용'],
    ['기획','2~4월','예산 승인 후 운영 일정 확정'],
    ['설계','5월','계정별 접근 범위 설정'],
    ['검증','6~8월','현장 접수 절차 검증'],
    ['교육','8월','일선 담당자 교육'],
    ['개통','9~12월','지역별 순차 개통'],
  ],
  note:'이용자 검증을 통과한 경우에만 지역별 개통 진행',
};
const table = (...rows) => ({kind:'table',rows});

test('month slots follow inclusive periods and mark exactly the two activities in the shared month', () => {
  const grid = monthGrid(trial);
  assert.deepEqual(grid.axis.map(x => x.label),Array.from({length:11}, (_,i) => i+2+'월'));
  assert.deepEqual(grid.axis.filter(x => x.overlap).map(x => x.label),['8월']);
  assert.deepEqual(grid.axis[6].active,[false,false,true,true,false]);
  const activeMonths = trial.rows.slice(1).map((_,i) => grid.axis.filter(x => x.active[i]).map(x => x.label));
  assert.deepEqual(activeMonths,[['2월','3월','4월'],['5월'],['6월','7월','8월'],['8월'],['9월','10월','11월','12월']]);
});

test('a task calendar keeps empty intervals, column order and English month names', () => {
  const season = table(['Phase','Owner','Period'],['Plan','A','Mar–April'],['Review','B','July'],['Launch','C','Jul to Sep']);
  const {axis,column} = monthGrid(season);
  assert.equal(column,2);
  assert.deepEqual(axis.map(m => m.label),['Mar','Apr','May','Jun','Jul','Aug','Sep']);
  assert.deepEqual(axis[2].active,[false,false,false]);
  assert.deepEqual(axis.filter(m => m.overlap).map(m => m.label),['Jul']);
  assert.equal(canPlanMonths(table(['단계','시기'],['시범','01월 ~ 03월'],['개통','05월'])),true);
});

test('decline durations, ambiguous dates, fiscal rollovers, mixed status and explicit overrides', () => {
  const source = table(['작업','기간'],['검증','6~8월'],['개통','9월']);
  for (const raw of ['9','0월','13월','약 9월','9월 예정','9월 이후','9월~','9개월','Sep','3분기','9~11~12월',
    '12~2월','내년 9월','8월 또는 10월','9월 초','2026-09','7월 5일','2월']) {
    const value = structuredClone(source);
    value.rows[2][1] = raw;
    assert.equal(canPlanMonths(value),false,raw);
  }
  for (const value of [undefined, {kind:'table'}, {kind:'table',rows:[[],[],[]]},
    {...source,layout:'comparison-table'}, {...source,compare:true}, {...source,note:'내년으로 이월'},
    {...source,label:'2025년과 2026년'}, {...source,note:'개통 보류'},
    table(['작업','기간'],['검증','3월'],['검증','7월']),
    table(['작업','기간','일정'],['검증','3월','7월'],['개통','4월','9월']),
    table(['작업','기간'],['검증','4월'],['개통','4월']),
    table(['작업','기간','상태'],['검증','4월','완료'],['개통','5월','예정']),
    table(['점검률','기간'],['70%','1월'],['85%','3월']),
    table(['작업','기간'],['검증','2~5월'],['개통','6월','추가'])]) {
    assert.equal(canPlanMonths(value),false);
    assert.throws(() => renderMonthPlan(value,'ko',{}),/single-year/);
  }
});

test('automatic scheduling adds editable month cells without changing the source columns or a user layout', async () => {
  const deck = {lang:'ko',source:'현장 운영안',slides:[
    {kind:'cover',label:'개통 계획',title:'현장 개통을 위한 절차 검토'},
    structuredClone(trial), {...trial,title:'교육 후 지역별 순차 개통',layout:'comparison-table'},
  ]};
  const before = structuredClone(deck);
  const {html,plan} = await renderReference(deck);
  assert.deepEqual(deck,before);
  assert.equal(plan.slides[1].layout,'monthly-schedule');
  assert.equal(plan.slides[1].composition,'month-plan');
  assert.equal(plan.slides[1].bodyFallback,false);
  assert.equal(plan.slides[1].referencePage,19);
  assert.equal(plan.slides[2].composition,'comparison-table');
  const [automatic,manual] = [...html.matchAll(/<table [\s\S]*?<\/table>/g)].map(m => m[0]);
  assert.match(automatic,/data-pptx-table-mode="native"/);
  assert.doesNotMatch(manual,/class="slot/);
  const rows = [...automatic.matchAll(/<tr>(.*?)<\/tr>/gs)].map(m =>
    [...m[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs)].map(cell => cell[1]));
  assert.deepEqual(rows.map(row => row.slice(0,3)),trial.rows);
  assert.ok(rows.every(row => row.length === 14));
  assert.equal(automatic.match(/class="slot occupied parallel"/g).length,2);
  assert.equal(automatic.match(/class="slot occupied"/g).length,10);
  assert.match(automatic,/<th class="slot parallel"[^>]*>8월<\/th>/);
  assert.ok(html.includes(trial.note));
});


test('oversize details fall back to a regular table and preserve even the last column', async () => {
  const slide = structuredClone(trial);
  slide.rows[1][1] = '1~4월';
  slide.rows[1][2] = '현장 시뮬레이션 결과를 검토하고 위험 요소를 관리';
  assert.ok(canPlanMonths(slide));
  const {plan,html} = await renderReference({lang:'ko',source:'개통 현황',slides:[slide]});
  assert.equal(plan.slides[0].bodyFallback,true);
  assert.equal(plan.slides[0].composition,'comparison-table');
  assert.doesNotMatch(html,/class="slot/);
  for (const cell of slide.rows.flat()) assert.ok(html.includes('>'+cell+'<'));
});

test('Mutually exclusive choices and separate years never imply parallel work',()=>{
  for(const note of ['올해 작업과 차년도 작업은 한 해 차이','선택된 작업만 실행','작년 설치 후 올해 검토','Only one alternative proceeds'])
    assert.equal(canPlanMonths({...trial,note}),false,note);
});
