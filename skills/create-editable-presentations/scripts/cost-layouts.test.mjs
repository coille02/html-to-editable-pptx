import {test} from 'node:test';
import assert from 'node:assert/strict';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import JSZip from 'jszip';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {costLayout,renderCosts} from './reference-layout-charts.mjs';
import {renderReference} from './reference-layouts.mjs';
import {readNativeEvidence} from './native-evidence.mjs';

const quotes = {
  kind:'table', label:'장비 구매', title:'제안 기준 도입 비용 절감 예상',
  rows:[['구매 조건','초기 투자비'],['일괄 구매','28.0억 원'],['이전안','9.1억 원'],['임대안','12.2억 원']],
  note:'제안서 금액 기준'
};
const total = {
  kind:'table', label:'대안 검토', title:'제안액 기준 두 안의 3년 비용 비교',
  rows:[['항목','대안 A','대안 B'],['구입가','9.1억 원','12.2억 원'],
    ['유지보수','없음','보증 후 0.25억 원'],['3년 총비용','9.1억 원','12.45억 원']],
  note:'인건비 제외'
};

test('Money bars require compatible prices for distinct alternatives, not a ledger or targets',()=>{
  assert.equal(costLayout(quotes),'cost-bars');
  assert.equal(costLayout(total),'cost-summary');
  const unsafe=[
    {...quotes,compare:true}, {...quotes,note:'정산 기준이 달라 비교 불가'}, {...quotes,title:'신규 목표 투자비'},
    {...quotes,rows:[['지출 항목','가격'], ...quotes.rows.slice(1)]},
    {...quotes,rows:[['구매 조건','도입 비용 코드'], ...quotes.rows.slice(1)]},
    {...quotes,rows:[['대안','비용 절감액'], ...quotes.rows.slice(1)]},
    {...total,rows:[['항목','1년','3년'], ...total.rows.slice(1)]},
    {...total,rows:[['항목','월간 기준','연간 기준'], ...total.rows.slice(1)]},
    {...total,rows:[['항목','금액','수량'], ...total.rows.slice(1)]},
    {...total,rows:total.rows.slice(0,-1)}, {...total,rows:[...total.rows,['유지비','없음','없음']]},
    ...['0.0억 원','-1.1억 원','1.2만 원','약 4.2억 원','3억 원 이하','1,00.2억 원','1.2억 원/년',
       '미정','12.20억 원','6억 원','9.1%','0.1억 원'].map(v=>({...quotes,rows:[...quotes.rows.slice(0,-1), ['대안 C',v]]})),
    ...['예상','합계','구매 번호','이전안','4월'].map(v=>({...quotes,rows:[...quotes.rows.slice(0,-1), [v,'10.1억 원']]}))
  ];
  for(const slide of unsafe){
    assert.equal(costLayout(slide),undefined,JSON.stringify(slide));
    assert.throws(()=>renderCosts(slide,'ko',{}),/Cost charts require/);
  }
});

test('Cost alternatives exclude periods, accounting statuses, incomparable scopes and reductions',()=>{
  const metric = name => ({...quotes, rows:[['구매 조건',name], ...quotes.rows.slice(1)]});
  const axis = pair => ({...total, rows:[['항목',...pair], ...total.rows.slice(1)]});
  for (const pair of [
    ['할인 전','할인 후'],['2024년 2분기','2024년 3분기'],['1월~3월','4월~6월'],['2024','2025'],
    ['월 비용','연 비용'],['예산','실적'],['상한','하한'],['누계','월 평균'],['Q2 2024','Q3 2024'],
    ['Before','After'],['Budget','Actual'],['FY23','FY24']
  ]) assert.equal(costLayout(axis(pair)), undefined, pair.join(' / '));
  for (const note of ['비교할 수 없음','같은 기준 아님','서로 다른 기준','비교 대상 아님','자료 기준일 상이',
    '가격 산정 기준이 다르므로 직접 비교하지 않음','부가세 포함 여부가 달라 비교 금지','회계 기준 불일치',
    'Different scopes for each quote','Not on the same basis'])
    assert.equal(costLayout({...quotes,note}), undefined, note);
  for (const name of ['도입 비용(원/월)','과금 단가','단위당 가격','가격 인하액','비용 감축액','비용 감소액',
    '비용 인하 효과','대안별 할인 총액','예산 대비 초과 비용','비용 차감액','제조 비용 절약액','추가 비용 합계',
    '비용 대비 기대 이익','비용 절약분','cost reduction','price discount','estimated investment','비용(할인액)'])
    assert.equal(costLayout(metric(name)), undefined, name);
  const dates = {...quotes,rows:[quotes.rows[0], ['2024년 정가','98.2억 원'],['2025년 견적가','72.3억 원']]};
  assert.equal(costLayout(dates),'cost-bars');
  assert.equal(costLayout(metric('purchase price')),'cost-bars');
});

test('Amounts outside the source precision budget stay in the original editable cells',async()=>{
  const make=(a,b)=>({...quotes,rows:[quotes.rows[0],['기본안',a],['수정안',b]]});
  assert.equal(costLayout(make('123,456,789,011원','223,456,789,012원')),'cost-bars');
  const long=make('1,123,456,789,011원','2,923,456,789,011원');
  assert.equal(costLayout(long),undefined);
  assert.equal(costLayout(make('12345678.12345원','22345678.12345원')),undefined);
  const {html}=await renderReference({lang:'ko',source:'자산팀',slides:[long]},{theme:'auto'});
  assert.doesNotMatch(html,/data-pptx-chart=/);
  assert.match(html,/data-deck-native="table"/);
  for(const row of long.rows.slice(1))assert.ok(html.includes(row[1]));
});

test('Automatic cost charts preserve source prices, conditional details and explicit table choice',async t=>{
  const folder=await mkdtemp(join(tmpdir(),'cost-prices-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const {html,plan}=await renderReference({lang:'ko',source:'자산팀',slides:[
    quotes,total,{...quotes,layout:'comparison-table',title:'구매 조건별 견적 대조'},
    {kind:'table',layout:'bar-comparison',label:'처리 현황',title:'접수 건수 비교',note:'처리팀별 분류',
      rows:[['팀','건수'],['A팀','20건'],['B팀','40건']]}
  ]},{theme:'auto'});
  assert.deepEqual(plan.slides.map(s=>s.composition),['cost-bars','cost-summary','comparison-table','bar-comparison']);
  assert.match(html,/절감 예상/);
  const charts=[...html.matchAll(/data-pptx-chart="([^"]+)"/g)].map(([,v])=>JSON.parse(v.replaceAll('&quot;','"')));
  assert.deepEqual(charts.map(c=>c.options.dataLabelFormatCode),['0.0"억 원"','0.0#"억 원"','0"건"']);
  assert.deepEqual(charts.map(c=>c.options.valAxisMinVal),[0,0,0]);
  assert.equal(charts[0].chartColors[1],charts[1].chartColors[0]);
  assert.notEqual(charts[0].chartColors[0],charts[0].chartColors[1]);
  const path=join(folder,'deck.html');
  await writeFile(path,html);
  await promisify(execFile)(process.execPath,[fileURLToPath(new URL('./export-html-editable-deck.mjs',import.meta.url)),
    path,folder,'--format=pptx','--profile=powerpoint-editable']);
  const file=join(folder,'deck.hybrid.pptx');
  const zip=await JSZip.loadAsync(await readFile(file));
  for(const id of [1,2]){
    const xml=await zip.file('ppt/charts/chart'+id+'.xml').async('string');
    const groups=xml.match(/<c:dLbls>[\s\S]*?<\/c:dLbls>/g);
    assert.equal(groups.length,2);
    for(const labels of groups)assert.match(labels,/<a:bodyPr wrap="none"\/>/);
    assert.doesNotMatch(xml.match(/<c:catAx>[\s\S]*?<\/c:catAx>/)[0],/wrap="none"/);
  }
  assert.doesNotMatch(await zip.file('ppt/charts/chart3.xml').async('string'),/wrap="none"/);
  const [a,b,c]=await readNativeEvidence(file);
  assert.deepEqual(a.charts[0].labels,quotes.rows.slice(1).map(r=>r[0]));
  assert.deepEqual(a.charts[0].series,[{name:'초기 투자비',values:[28,9.1,12.2]}]);
  assert.equal(a.charts[0].decimalPlaces,1);
  assert.deepEqual(b.tables,[total.rows.slice(0,-1)]);
  assert.deepEqual(b.charts[0].labels,['대안 A','대안 B']);
  assert.deepEqual(b.charts[0].series,[{name:'3년 총비용',values:[9.1,12.45]}]);
  assert.equal(b.charts[0].unit,'억 원');
  assert.equal(b.charts[0].decimalPlaces,2);
  assert.equal(b.charts[0].displayWarning,undefined);
  assert.deepEqual(c.tables,[quotes.rows]);
  assert.equal(c.charts.length,0);
});
