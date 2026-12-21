import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewScope,approvalState,isSimulation} from './qa-facts.mjs';
import {reviewStory} from './story-review.mjs';
import {prepare,score} from './blind-review.mjs';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const page=(...texts)=>[{texts,page:1,notes:'',charts:[],tables:[]}];
const state=warnings=>approvalState({scope:'source',notesCompared:true,warnings});

test('simulation is visible, virtual machines are not scenario flags',()=>{
  assert.equal(isSimulation('가상 머신을 두 대 사용'),false);
  assert.equal(state(reviewScope(page('비용 보고'),'가상 사례')).status,'blocked');
  assert.equal(state(reviewScope(page('가상 사례','비용 보고'),'가상 사례')).status,'pending');
});
test('an unrelated decision cannot certify a proposal',()=>{
  const text='교육 시행 완료. 백업 이전은 검토 중이다.';
  assert.deepEqual(reviewScope(page('교육 시행 완료'),text),[]);
  assert.match(reviewScope(page('백업 이전 승인 완료'),text)[0],/scope.decision/);
  assert.deepEqual(reviewScope(page('원인은 조사 중입니다.'),'원인은 조사 중이다.'),[]);
  assert.match(reviewScope(page('원인은 디스크 오류입니다.'),'원인은 조사 중이다.')[0],/scope.cause/);
  assert.match(reviewScope(page('미측정'),'추후 측정 제안')[0],/scope.measurement/);
});
test('draft blockers include missing source, notes, and mandatory values',()=>{
  assert.equal(state(['[coverage.value] 18초']).status,'blocked');
  assert.equal(state(['[facts.unresolved] 단위']).status,'blocked');
  assert.equal(approvalState({warnings:[],scope:'conversion-only'}).blockers.length,2);
  assert.equal(state([]).status,'pending');
  assert.equal(approvalState({warnings:[],scope:'source-and-ledger',notesCompared:true}).status,'pending');
});
test('long sequences preserve matched comparisons and flag a missing close',()=>{
  const slides=Array.from({length:10},(_,i)=>({kind:'table',title:'자료 '+i,rows:[['날짜','수량'],['봄',i]]}));
  const plan=slides.map(()=>({composition:'table'}));
  const result=reviewStory(slides,plan);
  assert.equal(result.pairs.filter(p=>p.comparable).length,9);
  assert.ok(result.issues.some(w=>w.code==='closing'));
  assert.ok(result.issues.some(w=>w.code==='long-run'));
  slides[9].title='다음 단계';
  assert.ok(!reviewStory(slides,plan).issues.some(w=>w.code==='closing'));
});
test('a blinded ballot must match its session, page order and complete reason list',()=>{
  const session='round',key=['A','B','B','B'].map((after,i)=>({code:String(i),id:'old'+i,page:i+1,after,same:i===3}));
  const votes=['A','A','tie','B'].map((choice,i)=>({code:String(i),choice,reason:'수치와 단위의 근접성'}));
  assert.deepEqual(score({session,key},{session,votes}).totals,{before:1,after:1,tie:1,identical:1,identicalPreference:1});
  for(const ballot of [{session:'another',votes},{session,votes:votes.slice(1)},{session,votes:[...votes].reverse()},{session,votes:votes.map(v=>({...v,reason:' '}))}])
    assert.throws(()=>score({session,key},ballot));
});

test('blind pairs are unique per page, source matched and tied to the verified images',t=>{
  const root=mkdtempSync(join(tmpdir(),'blind-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const sha=b=>createHash('sha256').update(b).digest('hex');
  function fixture(id,source) {
    const dir=join(root,id),view=join(dir,'visual-review');
    mkdirSync(view,{recursive:true});
    const facts=JSON.stringify({pptxSha256:sha(id),sourceSha256:sha(source)});
    writeFileSync(join(dir,'deck.hybrid.pptx'),id);
    writeFileSync(join(dir,'facts-report.json'),facts);
    const slides=[1,2].map(page=>{
      const image=page===1?'control':id;
      writeFileSync(join(view,'candidate-0'+page+'.png'),image);
      return {page,candidate:{imageSha256:sha(image)}};
    });
    writeFileSync(join(view,'report.json'),JSON.stringify({candidate:{sha256:sha(id)},slides,factsSha256:sha(facts)}));
    return dir;
  }
  const before=fixture('old','patch'),after=fixture('new','patch'),other=fixture('idc','idc');
  const one={before,after,id:'one',page:1},two={...one,id:'two',page:2};
  const out=join(root,'ballot');
  assert.throws(()=>prepare([one,{...two,id:'one'}],out),/duplicate/i);
  assert.throws(()=>prepare([one,{...one,id:'copy'}],out),/duplicate/i);
  assert.throws(()=>prepare([one,{...one,id:'reverse',before:after,after:before}],out),/duplicate/i);
  assert.throws(()=>prepare([{...one,after:other}],out),/source/i);
  prepare([one,two],out);
  const {session,key}=JSON.parse(readFileSync(join(out,'key.json')));
  for(const k of key) {
    const hashes=['A','B'].map(side=>sha(readFileSync(join(out,'review',k.code+'-'+side+'.png'))));
    assert.deepEqual(k.hashes,k.after==='A'?hashes.reverse():hashes);
  }
  const votes=key.map(k=>({code:k.code,choice:k.same?'tie':k.after,reason:'fixture'}));
  assert.deepEqual(score({session,key},{session,votes}).totals,{before:0,after:1,tie:0,identical:1,identicalPreference:0});
  key[1].pair=key[0].pair;
  assert.throws(()=>score({session,key},{session,votes}),/duplicate/i);
  writeFileSync(join(after,'facts-report.json'),readFileSync(join(other,'facts-report.json')));
  assert.throws(()=>prepare([one],join(root,'stale')),/source report/i);
});
