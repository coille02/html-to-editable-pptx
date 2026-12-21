#!/usr/bin/env node
import {createHash,randomInt,randomUUID} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const sha=b=>createHash('sha256').update(b).digest('hex');
const read=f=>JSON.parse(readFileSync(f,'utf8'));
const save=(f,data)=>writeFileSync(f,data,{flag:'wx'});
function deck(folder){
  const report=read(join(folder,'visual-review/report.json'));
  const path=join(folder,'facts-report.json');
  let source;
  if(report.factsSha256 || existsSync(path)){
    const bytes=readFileSync(path),facts=JSON.parse(bytes);
    if((report.factsSha256 && sha(bytes)!==report.factsSha256) || facts.pptxSha256!==report.candidate.sha256)
      throw Error('Recheck source report before comparison.');
    source=facts.sourceSha256;
  }
  return {folder,report,source};
}
function image({folder,report},n){
  const slide=report.slides[n-1];
  const bytes=readFileSync(join(folder,'visual-review','candidate-'+String(n).padStart(2,'0')+'.png'));
  const hash=sha(bytes);
  if(slide?.page!==n || hash!==slide.candidate.imageSha256 ||
      sha(readFileSync(join(folder,'deck.hybrid.pptx')))!==report.candidate.sha256)
    throw Error('Recheck slide or presentation before comparison.');
  return {bytes,hash};
}

function checkPairs(rows){
  const ids=new Set(),seen=new Set();
  for(const {page,id,pair} of rows){
    if(!Number.isSafeInteger(page)||page<1||!id||ids.has(id))throw Error('Missing or duplicate page key.');
    ids.add(id);
    // Legacy keys have no folder identity. Equal images alone are valid controls.
    if(pair===undefined)continue;
    if(seen.has(pair))throw Error('Duplicate page pair.');
    seen.add(pair);
  }
}

export function prepare(pairs, out){
  if(!Array.isArray(pairs)||!pairs.length)throw Error('Supply matched pages.');
  const decks=new Map();
  const work=pairs.map(({before,after,page,id})=>{
    const [left,right]=[before,after].map(path=>{
      const folder=realpathSync(path);
      if(!decks.has(folder))decks.set(folder,deck(folder));
      return decks.get(folder);
    });
    const pair=sha(JSON.stringify([page,...[left.folder,right.folder].sort()]));
    if(left.source && right.source && left.source!==right.source)throw Error('Different sources for '+id);
    return {before:left,after:right,page,id,pair};
  });
  checkPairs(work);
  for(let i=work.length-1;i>0;i--){
    const j=randomInt(i+1);
    [work[i],work[j]]=[work[j],work[i]];
  }
  const session=randomUUID(), dir=join(out,'review');
  mkdirSync(out); mkdirSync(dir);
  const key=work.map(({before,after,page,id,pair},i)=>{
    const code=String(i+1).padStart(3,'0');
    const left=image(before,page),right=image(after,page),swap=!!randomInt(2);
    save(join(dir,code+'-A.png'),swap?right.bytes:left.bytes);
    save(join(dir,code+'-B.png'),swap?left.bytes:right.bytes);
    return {code,id,page,pair,after:swap?'A':'B',same:left.hash===right.hash,hashes:[left.hash,right.hash]};
  });
  save(join(out,'key.json'),JSON.stringify({session,key},null,2));
  const codes=key.map(k=>k.code);
  save(join(dir,'index.html'),'<!doctype html><html lang="ko"><meta charset="utf-8"><title>슬라이드 비교</title>'+
    '<style>body{max-width:1600px;margin:2em auto;background:#eef2f4;color:#132634;font:18px/1.6 sans-serif;padding:0 2%}section{padding:20px 0;border-bottom:1px solid #b4bec6}article{display:flex;gap:1%}figure{margin:0;width:49.5%}img{width:100%}select,button,input{padding:8px;font:inherit}input{width:60%}button{position:sticky;bottom:1em}</style>'+
    '<h1>슬라이드 비교</h1><p>핵심 메시지, 수치의 읽기 쉬움, 시선 흐름을 기준으로 한쪽을 선택하고 근거를 기록하세요. 차이가 없으면 동등을 고르세요.</p><form>'+
    codes.map(code=>'<section><b>'+code+'</b><article>'+['A','B'].map(side=>'<figure>'+side+'<img loading="lazy" alt="'+side+'" src="'+code+'-'+side+'.png"></figure>').join('')+'</article>'+
    '<select required><option value="">선택</option><option>A</option><option>B</option><option value="tie">동등</option></select> <input required pattern=".*\\S.*" placeholder="판단 근거"></section>').join('')+
    '<button>평가 JSON 저장</button></form><script>document.querySelector("form").onsubmit=e=>{e.preventDefault();const votes=[...document.querySelectorAll("section")].map(s=>({code:s.querySelector("b").textContent,choice:s.querySelector("select").value,reason:s.querySelector("input").value}));const a=document.createElement("a");a.download="votes.json";a.href=URL.createObjectURL(new Blob([JSON.stringify({session:"'+session+'",votes},null,2)]));a.click()}</script></html>');
}

export function score({session,key},result) {
  if(!session||session!==result.session||key.length!==result.votes?.length)throw Error('Wrong ballot.');
  checkPairs(key);
  const totals={before:0,after:0,tie:0,identical:0,identicalPreference:0};
  const rows=key.map(({code,id,page,after,same},i)=>{
    const v=result.votes[i];
    if(v?.code!==code||!['A','B','tie'].includes(v.choice)||typeof v.reason!=='string'||!v.reason.trim())throw Error('Invalid vote '+code);
    const winner=v.choice==='tie'?'tie':v.choice===after?'after':'before';
    if(same){
      totals.identical++;
      if(winner!=='tie')totals.identicalPreference++;
    } else totals[winner]++;
    return {id,page,winner,same,reason:v.reason};
  });
  return {totals,rows};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [mode,a,b]=process.argv.slice(2);
  if(mode==='prepare')prepare(read(a),b);
  else if(mode==='score')console.log(JSON.stringify(score(read(a),read(b)),null,2));
  else throw Error('Use prepare matched-pages.json NEW_FOLDER or score key.json votes.json');
}
