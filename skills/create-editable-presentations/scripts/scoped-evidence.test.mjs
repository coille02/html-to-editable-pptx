import test from 'node:test';
import assert from 'node:assert/strict';
import {auditSource} from './source-facts.mjs';
import {editPresentation} from './presentation-edit.mjs';
import {approvalState, reviewScope} from './qa-facts.mjs';

function audit(sourceText,slide,notes='') {
  const {kind,rows,caption,value,items}=slide;
  const texts=kind==='lead'?[value,caption]:items?.flat()??[];
  const pages=[{page:1,notes,tables:rows?[rows]:[],charts:[],texts}];
  return auditSource(pages,{sourceText,brief:{slides:[slide]}});
}
const lead=(caption,value)=>({kind:'lead',caption,value});
const ready=(...args)=>assert.deepEqual(audit(...args).warnings,[]);
const held=(...args)=>assert.equal(approvalState({...audit(...args),notesCompared:true}).status,'blocked');
const source='담당자가 교환을 요청하면 기록한다. 이번 검사에서는 요청 53건 중 정보가 일치한 요청은 46건, 불일치로 중단한 요청은 7건이었다.';
const counts={kind:'table',rows:[['항목','이번 검사'],['교환 요청','53건'],['정보 일치','46건'],['불일치 중단','7건']]};

test('inspect a total and a reordered breakdown by subject before reading the values',()=>{
  ready(source,counts);
  ready(source,{...counts,rows:[counts.rows[0],...counts.rows.slice(1).reverse()]});
  ready(source,lead('이번 검사 대상 교환 요청','53건'));
  ready(source,lead('이번 검사 결과','46건 일치'));
  ready(source,lead('정보 불일치','7건'));
  held(source,lead('이번 검사 결과','46건'));
  held(source,lead('이번 검사 대상 해지 요청','53건'));
  held(source,lead('거래 불일치','7건'));
  held(source,lead('이번 검사 결과','7건 중단'));
  held(source.replace('정보가','번호가'),lead('정보 불일치','7건'));
  assert.throws(()=>audit(source,lead('이번 검사 결과','7건 일치')),/facts.binding/);
  assert.throws(()=>audit(source,lead('정보 불일치','46건')),/facts.binding/);
  assert.throws(()=>audit(source,lead('이번 검사 대상 교환 요청','46건')),/facts.binding/);
});
test('a single column still requires evidence for the specified observation window',()=>{
  held(source,{...counts,rows:[['항목','지난 검사'],counts.rows[1],counts.rows[3]]});
  held(source+' '+source.replace('53건','63건').replace('46건','56건'),lead('이번 검사 대상 교환 요청','53건'));
});
test('a volume alias does not transfer capacity between original and replica',()=>{
  const src='기록을 이전하는 방안을 검토한다. 원본 규모는 82TB, 복제본 포함 예상 사용량은 246TB다.';
  ready(src,lead('이전 검토 대상 원본 용량','82TB'));
  ready(src,lead('원본 용량','82TB'));
  held(src,lead('승인 대상 원본 용량','82TB'));
  held(src.replace('검토한다','검토하지 않는다'),lead('이전 검토 대상 원본 용량','82TB'));
  held(src+' 원본 규모는 41TB다.',lead('원본 용량','82TB'));
  assert.throws(()=>audit(src,lead('원본 용량','246TB')),/facts.binding/);
  assert.throws(()=>audit(src,lead('원본 용량','82TB'),'원본 용량은 246TB입니다.'),/facts.binding/);
});
const policy='기록 검토안. 현행안은 감사 기록을 65일 동안 보관하며 월 비용은 51만원이다. 대안은 감사 기록을 21일 동안 보관한다. 대안의 예상 월 비용은 35만원이다.';
test('join a duration to the proposed policy and keep the cost inside the same clause',()=>{
  ready(policy,lead('감사 기록 보관 기간 제안','21일'));
  ready(policy,lead('현행 월 비용','51만원'));
  held(policy,lead('보안 기록 보관 기간 제안','21일'));
  held(policy,lead('현행 연 비용','51만원'));
  held(policy.replace('대안은','이전안은'),lead('감사 기록 보관 기간 제안','21일'));
  assert.throws(()=>audit(policy,lead('감사 기록 보관 기간 제안','65일')),/facts.binding/);
  assert.throws(()=>audit(policy,lead('현행 월 비용','35만원')),/facts.binding/);
});
const check=(src,...texts)=>reviewScope([{page:1,tables:[],charts:[],notes:'',texts}],src);
test('counted, measured, confirmed and decided are different claims',()=>{
  for (const status of ['미측정','미집계','미확인','미정']) {
    const src='발송 건수는 '+status+'이다.';
    for (const claim of ['미측정','미집계','미확인','미정']) {
      assert.equal(check(src,'발송 건수',claim).length===0,status===claim,status+' → '+claim);
      assert.equal(check(src,'발송 건수 '+claim).length===0,status===claim);
    }
  }
  assert.deepEqual(check('실제 발송 완료 건수는 집계하지 않았다.','발송 완료 미집계'),[]);
  assert.ok(check('실제 발송 완료 건수는 집계하지 않았다.','발송률 미집계').length);
  assert.ok(check('처리 시간을 먼저 측정하자고 제안했다.','처리 시간 미확인').length);
});
const edit=(source,slide,talk,version)=>editPresentation({lang:'ko',slides:[{title:'대안 검토',label:'정책',...slide}]},
  [{talk,sources:['문서']}],source,{version,theme:'paper'});
const proposed='분석팀은 전송 비용과 소요 시간을 먼저 측정하자고 제안했다.';
const row={kind:'metrics',items:[['전송 비용·시간','미측정','분석팀 측정 제안']],note:'기준'};
test('keep proposals as proposals on screen and in notes without rewriting the recorded version',()=>{
  const talk='분석팀은 아직 측정하지 않은 전송 비용과 소요 시간을 먼저 확인하자고 제안했습니다. 시행은 미정입니다.';
  const prev=edit(proposed,row,talk,'0.6.2');
  const next=edit(proposed,row,talk);
  assert.equal(prev.brief.slides[0].items[0][1],'미측정');
  assert.deepEqual(prev.notes[0].talk,talk);
  assert.match(next.brief.slides[0].items[0][1],/제안/);
  assert.match(next.notes[0].talk,/먼저 측정하자고 제안했습니다. 시행은 미정입니다/);
  assert.deepEqual(next.notes[0].sources,['문서']);
  assert.equal(row.items[0][1],'미측정');
  for(const other of [proposed.replace('전송','인증'),proposed.replace('제안했다','제안하지 않았다'),
    proposed+' 제안을 철회했다.',proposed+' 전송 비용과 소요 시간은 측정하지 않았다.'])
    assert.deepEqual(edit(other,row,talk),prev);
});
test('restate the documented count without inferring an unmeasured rate or erasing other facts',()=>{
  const src='실제 발송 완료 건수는 집계하지 않았다.';
  const talk='현황입니다. 실제 발송 완료 건수와 발송률은 측정하지 않았습니다. 일정은 미정입니다.';
  const updated=edit(src,counts,talk);
  assert.equal(updated.notes[0].talk,'현황입니다. 실제 발송 완료 건수는 집계하지 않았습니다. 일정은 미정입니다.');
  for (const other of [src.replace('발송','출고'),src+' 발송률은 30%였다.',src.replace('않았다','않은 것은 아니다')])
    assert.equal(edit(other,counts,talk).notes[0].talk,talk);
});

test('Korean predicates after the quantity still govern values in text and notes',()=>{
  const page={page:1,tables:[],charts:[],texts:[],notes:''};
  for(const [sourceText,good,bad] of [
    ['감사 로그는 90일 보존하고 접속 로그는 30일 보존한다.','감사 로그 보존 기간 90일, 접속 로그 보존 기간 30일.','감사 로그 보존 기간 30일, 접속 로그 보존 기간 90일.'],
    ['본사 110TB를 이관했다. 지사 45TB를 이관했다.','본사 이관량 110TB, 지사 이관량 45TB.','본사 이관량 45TB, 지사 이관량 110TB.'],
    [source,'요청 53건 중 46건은 정보가 일치했습니다.','요청 53건 중 7건은 정보가 일치했습니다.']
  ]){
    assert.deepEqual(auditSource([{...page,texts:[good],notes:good}],{sourceText}).warnings,[]);
    for(const wrong of [{texts:[bad]},{notes:bad}])
      assert.throws(()=>auditSource([{...page,...wrong}],{sourceText}),/facts.binding/);
  }
});
test('months of duration remain distinct from calendar months, including mixed units and a source ledger',()=>{
  const sourceText='문서 보존 기간은 기존 15개월, 변경 후 7개월이다. 저장 용량은 기존 96TB, 변경 후 48TB이다.';
  const t={kind:'table',rows:[['항목','기존','변경 후'],['문서 보존 기간','15개월','7개월'],['저장 용량','96TB','48TB']]};
  ready(sourceText,t);
  assert.throws(()=>audit(sourceText,{...t,rows:[t.rows[0],['문서 보존 기간','7개월','15개월'],t.rows[2]]}),/facts/);
  assert.throws(()=>audit(sourceText,t,'문서 보존 기간은 7월에 17개월입니다.'),/facts/);
  const facts={version:1,metrics:[{name:'문서 보존 기간',quote:sourceText.split('.')[0],values:{기존:15,'변경 후':7},unit:'개월',required:true}]};
  assert.doesNotThrow(()=>auditSource([{page:1,tables:[t.rows],charts:[],texts:[],notes:''}],{sourceText,facts}));
});
test('a missing native pair or a changed compound value cannot rely on a stale draft',()=>{
  for(const [s,slide,texts] of [
    [source,lead('이번 검사 결과','46건 일치'),['7건 일치','이번 검사 결과']],
    ['원본 규모는 5TB, 복제본은 15TB다.',lead('원본 용량','5TB'),['5TB','복제본 용량']]
  ]){
    const run=()=>auditSource([{page:1,tables:[],charts:[],texts,notes:''}],{sourceText:s,brief:{slides:[slide]}});
    if (s===source) assert.throws(run,/facts.binding/);
    else assert.match(run().warnings.join(' '),/facts.unresolved/);
  }
  assert.ok(check('복구 속도는 측정하지 않았다.','복구 속도','미정').length);
});

test('a wrapped label is consecutive and preserves its adjacent value on either side',()=>{
  const verify=(slide,texts)=>auditSource([{page:1,tables:[],charts:[],texts,notes:''}],
    {sourceText:source,brief:{slides:[slide]}});
  const label='이번 검사 대상 교환 요청';
  const cover=lead(label,'53건'),body={kind:'metrics',items:[[label,'53건']]};
  assert.deepEqual(verify(cover,['53건','이번 검사 대상','교환 요청']).warnings,[]);
  assert.deepEqual(verify(body,['이번 검사','대상','교환 요청','53건']).warnings,[]);
  assert.throws(()=>verify(cover,['7건','이번 검사 대상','교환 요청']),/facts.binding/);
  assert.throws(()=>verify(body,['이번 검사','대상','교환 요청','7건']),/facts.binding/);
  assert.match(verify(cover,['53건','이번 검사 대상','다른 항목','교환 요청']).warnings[0],/unresolved/);
});
test('a reviewed split in one count series binds each category even if the header names the total',()=>{
  const sourceText='교환 요청 65건 중 정상 처리 59건, 중단 6건.';
  const facts={version:1,metrics:['교환 요청','정상 처리','중단'].map((name,i)=>{
    const value=[65,59,6][i];
    return {name,unit:'건',values:{'*':value},quote:name+' '+value+'건',required:true};
  })};
  const run=values=>auditSource([{page:1,texts:['교환 요청 65건'],tables:[],notes:'',
    charts:[{labels:['정상 처리','중단'],series:[{name:'교환 요청 건수',values}],unit:'건'}]}],{sourceText,facts});
  assert.deepEqual(run([59,6]).warnings,[]);
  assert.throws(()=>run([6,59]),/facts/);
});

test('ordered durations stay separate from a share of the same stage',()=>{
  const src='파일 로딩 시간은 21초에서 8초로 줄었다. 전체 처리 소요 시간은 40초에서 16초로 줄었다. 로딩은 개선 후 전체 처리 시간의 50%를 차지했다.';
  const table=(before,after)=>({kind:'table',rows:[['단계','기존','개선 후'],['전체 처리',before,after],['파일 로딩','21초','8초']]});
  ready(src,table('40초','16초'));
  for(const [a,b] of [['16초','40초'],['40초','8초'],['40초','50%']])
    assert.throws(()=>audit(src,table(a,b)),/facts\./);
  held(src+' 전체 처리 개선 후 12초.',table('40초','16초'));
  for(const negative of ['줄지 못했다','줄었다는 보도는 사실이 아니다'])
    held(src.replace('16초로 줄었다','16초로 '+negative),table('40초','16초'));
  held(src+' 전체 처리 소요 시간은 40초에서 12초로 줄었다.',table('40초','16초'));
});
test('an ordered subset belongs to one subject, unit and observation',()=>{
  const src='Nova가 발표에서 비교한 검색 평가는 12개 중 9개에서 앞섰다. 번역 평가는 12개 중 8개에서 앞섰다. Atlas는 검색 요청 33건 중 30건을 처리했다.';
  const table=(name,value,column='공개 결과')=>({kind:'table',rows:[['분야',column],[name,value]]});
  ready(src,table('Nova 검색','12개 중 9개'));
  ready(src,table('Nova 번역','12개 중 8개'));
  ready(src,table('Atlas 검색 요청','33건 중 30건'));
  held(src,table('Atlas 번역','12개 중 8개'));
  held(src,table('Nova 검색 요청','33건 중 30건'));
  held(src.replace('번역 평가','Atlas가 비교한 번역 평가'),table('Nova 번역','12개 중 8개'));
  assert.throws(()=>audit(src,table('Nova 검색','12개 중 9개'),'Nova 검색 평가는 12개 중 8개였다.'),/facts.binding/);
  held(src,table('Nova 검색','12개 중 9개','지난달'));
  held(src+' Nova가 발표에서 비교한 검색 평가는 13개 중 9개에서 앞섰다.',table('Nova 검색','12개 중 9개'));
  for (const value of ['9개 중 12개','12개 중 8개','8개 중 9개','33건 중 30건'])
    assert.throws(()=>audit(src,table('Nova 검색',value)),/facts\./);
});
test('a lookback period requires an affirmative event in a definition',()=>{
  const src='활성 회원이란 최근 45일 안에 주문한 회원이다. 휴면 기준은 최근 120일 안에 방문한 회원이다.';
  ready(src,lead('주문 기록 조회 기간','45일'));
  held(src,lead('결제 기록 조회 기간','45일'));
  held(src,lead('주문 기록 보관 기간','45일'));
  held(src.replace('주문한','주문하지 않은'),lead('주문 기록 조회 기간','45일'));
  held(src.replace('최근','향후'),lead('주문 기록 조회 기간','45일'));
  assert.throws(()=>audit(src,lead('주문 기록 조회 기간','120일')),/facts.binding/);
});

test('attribution, predicate polarity and definition scope constrain the same number',()=>{
  const row={kind:'table',rows:[['종류','공개 결과'],['Nova 검색','12개 중 9개']]};
  held('Nova가 밝힌 바에 따르면 Atlas의 검색 벤치마크는 12개 중 9개에서 앞섰다.',row);
  held('Nova가 비교한 검색 평가는 12개 중 9개에서 앞서지 못했다.',row);
  const slide={...lead('주문 기록 조회 기간','45일'),title:'활성 회원의 기준'};
  const pages=[{page:1,texts:[slide.title,slide.value,slide.caption],tables:[],charts:[],notes:''}];
  const run=sourceText=>auditSource(pages,{sourceText,brief:{slides:[slide]}});
  const source='활성 회원이란 최근 45일 안에 주문한 회원이다.';
  assert.deepEqual(run(source).warnings,[]);
  assert.ok(run(source.replace('활성','우수')+' 활성 회원이란 최근 30일 안에 방문한 회원이다.').warnings.length);
});
