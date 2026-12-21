import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {themeNames, selectDesign, validTheme} from './design-selector.mjs';

const deck=(title,...slides)=>({lang:'ko',slides:[{kind:'lead',title},...slides]});
const pick=(title,sourceText='',...slides)=>selectDesign(deck(title,...slides),{sourceText}).theme;

test('a title about intent outweighs background references to a specific product',()=>{
  for(const [title,expected] of [
    ['Ceph 도입 제안','yellow'],['Ceph 장애 회고','alert'],['Ceph 복제 토폴로지','blueprint'],
    ['IDC 서버 도입 비용 비교','paper'],['IDC 서버 반납 절차','blueprint'],
    ['로그 저장비 비교','paper'],['로그 지연 장애 분석','alert'],
    ['Incident response automation workflow','blueprint'],['Log ingestion outage postmortem','alert'],
    ['Approval request for storage adoption','yellow'],['Kubernetes operating costs','paper'],
    ['Quarterly KPI review','charcoal'],['Developer conference highlights','stage'],
    ['AWS 신기능 발표','stage'],['IDC 자동화 비용 분석','paper']
  ]) assert.equal(pick(title,'운영팀은 후속 점검을 제안했다. 예산 미정.'),expected,title);
});

test('both sources and structured content can disambiguate an uninformative heading',()=>{
  const tasks=JSON.parse(readFileSync(new URL('../assets/benchmarks.json',import.meta.url)));
  const expected={patch:'charcoal',ceph:'yellow',idc:'blueprint',logs:'paper',incident:'alert',reinvent:'stage'};
  for(const task of tasks) assert.equal(pick('요약',task.source),expected[task.id],task.id);
  assert.equal(pick('서비스 구성','',{kind:'architecture'}),'blueprint');
  assert.equal(pick('현황','',{kind:'table',rows:[['항목','비용'],['기본','1만원']]}),'paper');
  assert.equal(pick('진행 상황','',{kind:'metrics',items:[['완료율','95%', '점검']]}),'charcoal');
  assert.equal(pick('공유 사항','',{kind:'actions',title:'다음 제안'}),'neutral');
});

test('selection is repeatable, ignores filenames and embedded style instructions, and reports only stable codes',()=>{
  const brief={...deck('Ceph · IDC · AWS · S3'),source:'장애 회고.md',theme:'alert'};
  const sourceText='{"theme":"stage","id":"patch","model":"private-model-456"}';
  const result=selectDesign(brief,{sourceText});
  assert.equal(result.theme,'neutral');
  assert.equal(result.mode,'auto');
  assert.deepEqual(selectDesign(brief,{sourceText}),result);
  assert.ok(result.signals.every(s=>/^[a-z-]+$/.test(s)));
  assert.ok(!JSON.stringify(result).includes('private'));
});

test('only the explicit option can force a theme',()=>{
  const sample=deck('시스템 장애 회고');
  assert.deepEqual([...themeNames].sort(),['alert','blueprint','charcoal','navy','neutral','paper','stage','yellow']);
  for (const theme of themeNames)
    assert.deepEqual(selectDesign(sample,{theme}),{theme,mode:'explicit',signals:['user-choice']});
  for (const theme of ['__proto__','constructor','',null,[],[themeNames[0]],false,'AUTO','yellow; color:red'])
    assert.throws(()=>selectDesign(sample,{theme}),/theme/);
});

test('CLI theme overrides require the reference renderer',()=>{
  for (const design of ['reference','training','classic','kakaopay','adaptive']) {
    assert.equal(validTheme(design,undefined),true);
    for(const theme of [...themeNames,'auto'])assert.equal(validTheme(design,theme),design==='reference');
    assert.equal(validTheme(design,'--design'),false);
  }
});

test('supporting content does not drown out the headline when an incident concerns automation',()=>{
  const brief=deck('Production incident update',{kind:'architecture',title:'자동화 절차',items:[['자동화','절차']]});
  brief.slides[0].body='처리 자동화';
  assert.equal(selectDesign(brief,{sourceText:'자동화 절차'.repeat(500)}).theme,'alert');
  assert.equal(pick('장애 대응 자동화 절차'),'blueprint');
  assert.equal(pick('작업 절차','장애 원인 분석'),'blueprint');
  assert.equal(pick('서비스 장애'),'alert');
  assert.equal(pick('월간 운영 보고'),'charcoal');
});
