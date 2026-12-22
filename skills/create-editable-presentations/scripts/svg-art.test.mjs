import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdtemp, writeFile, readFile, rm, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {execFile} from 'node:child_process';
import JSZip from 'jszip';
import {digest} from './preflight-kit.mjs';
import {verifySvgMedia} from './delivery.mjs';
import {loadArtwork} from './topic-art.mjs';
import {renderReference} from './reference-layouts.mjs';

const brief={lang:'ko',source:'운영 메모',slides:[{
  kind:'lead',label:'개요',title:'Ceph 이전 검토',body:'운영팀 검토 중',value:'백업',caption:'검토 대상'
}]};
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">'+
  '<defs><linearGradient id="ink"><stop stop-color="#f90"/><stop offset="100%" stop-color="#eee"/></linearGradient></defs>'+
  '<rect x="40" y="40" width="320" height="320" rx="24" fill="url(#ink)"/>'+
  '<path stroke="#111" fill="none" stroke-width="16" d="M60 100h280M60 170h280"/></svg>';
async function temp(t){
  const dir=await mkdtemp(join(tmpdir(),'svg-art-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}
async function localGateway(t,handler){
  const server=createServer(handler).listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port+'/v1';
  const old={INTERNAL_BASE_URL:process.env.INTERNAL_BASE_URL,INTERNAL_LLM_API_KEY:process.env.INTERNAL_LLM_API_KEY};
  process.env.INTERNAL_BASE_URL=url;
  process.env.INTERNAL_LLM_API_KEY='mock-access-key';
  t.after(()=>{
    for(const [k,v] of Object.entries(old)) if(v===undefined) delete process.env[k]; else process.env[k]=v;
    server.close();
  });
  return url;
}

test('model SVG is turned into a separate 1024px picture referenced by the cover in the PPTX',async t=>{
  const dir=await temp(t),requests=[];
  const url=await localGateway(t,async(req,res)=>{
    let raw='';
    for await(const chunk of req)raw+=chunk;
    requests.push([req.url,req.headers.authorization,JSON.parse(raw)]);
    res.end(JSON.stringify({model:'illustrator',choices:[{finish_reason:'stop',message:{content:'Here it is.\n'+svg}}]}));
  });
  await loadArtwork(brief,'yellow',{});
  assert.equal(requests.length,0);
  const {html,plan}=await renderReference(brief,{theme:'yellow',sourceText:'PRIVATE SOURCE',svgModel:'illustrator'});
  assert.equal(requests.length,1);
  assert.deepEqual(requests[0].slice(0,2),['/v1/chat/completions','Bearer mock-access-key']);
  assert.equal(requests[0][2].model,'illustrator');
  assert.doesNotMatch(JSON.stringify(requests[0][2]),/PRIVATE SOURCE|운영팀 검토 중/);
  const info=plan.slides[0].image;
  assert.equal(info.origin,'svg-model');
  assert.equal(info.model,'illustrator');
  assert.equal(info.svgSha256,digest(svg));
  assert.equal(info.skipped,undefined);
  assert.doesNotMatch(html+JSON.stringify(plan),/mock-access-key|<svg xmlns/);
  assert.ok(!(html+JSON.stringify(plan)).includes(url));
  const file=join(dir,'deck.html');
  await writeFile(file,html);
  await promisify(execFile)(process.execPath,[fileURLToPath(new URL('./export-html-editable-deck.mjs',import.meta.url)),
    file,dir,'--format=pptx','--profile=powerpoint-editable']);
  const zip=await JSZip.loadAsync(await readFile(join(dir,'deck.hybrid.pptx')));
  await verifySvgMedia(zip,[{page:1,...info}]);
  const xml=await zip.file('ppt/slides/slide1.xml').async('string');
  const rels=await zip.file('ppt/slides/_rels/slide1.xml.rels').async('string');
  const pictures=[];
  for(const [,id] of xml.matchAll(/<a:blip\b[^>]*r:embed="([^"]+)"/g)){
    const rel=rels.match(/<Relationship\s[^>]*>/g).find(tag=>tag.includes('Id="'+id+'"'));
    const target=rel.match(/Target="\.\.\/(media\/[^"]+)"/)?.[1];
    if(target) pictures.push(await zip.file('ppt/'+target).async('nodebuffer'));
  }
  const png=pictures.find(bytes=>digest(bytes)===info.sha256);
  assert.ok(png,'Native picture bytes must match the PNG listed in the storyboard');
  assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1024,1024]);
});

test('offline input accepts SVG, text and Responses JSON without a network call',async t=>{
  const svgDir=await temp(t),calls=[];
  await localGateway(t,(req,res)=>{calls.push(req.url); res.end()});
  const pngHashes=new Set();
  for(const [ext,content] of [['.svg',svg],['.txt','SVG follows\n'+svg],['.json',JSON.stringify({
    output:[{type:'reasoning'},{type:'message',content:[{type:'output_text',text:svg}]}]})]]){
    const path=join(svgDir,'slide-01'+ext);
    await writeFile(path,content);
    const {meta}=(await loadArtwork(brief,'yellow',{svgDir})).get(1);
    assert.equal(meta.origin,'svg-file');
    assert.equal(meta.svgSha256,digest(svg));
    assert.equal(meta.model,undefined);
    pngHashes.add(meta.sha256);
    await rm(path);
  }
  assert.equal(pngHashes.size,1);
  assert.deepEqual(calls,[]);
});

test('reject ambiguous inputs, links, remote references and active content',async t=>{
  const svgDir=await temp(t);
  const path=join(svgDir,'slide-01.svg');
  const load=()=>loadArtwork(brief,'yellow',{svgDir});
  await assert.rejects(load(),/No matching/);
  await writeFile(path,svg);
  const txt=join(svgDir,'slide-01.txt');
  await writeFile(txt,svg);
  await assert.rejects(load(),/one picture/);
  await rm(txt);
  if(process.platform!=='win32'){
    await rm(path);
    await symlink('unknown-file',path);
    await assert.rejects(load(),/regular picture/);
    await rm(path);
  }
  for(const bad of [svg+svg,svg.repeat(1000),'no picture','<!DOCTYPE svg>'+svg,
    svg.replace('0 0 400 400','0 0 NaN 400'),svg.replace('0 0 400 400','0 0 0 0'),
    svg.replace('<defs>','<g>'.repeat(18)+'<defs>').replace('</defs>','</defs>'+'</g>'.repeat(18)),
    svg.replace('</svg>','<g/>'.repeat(401)+'</svg>'),
    ...['<script>alert(1)</script>','<image href="https://invalid.example"/>','<rect onclick="x()"/>',
      '<path fill="url(https://invalid.example)"/>','<path fill="url(#missing)"/>',
      '<foreignObject/>','<use href="#ink"/>','<text>SECRET</text>','<g style="fill:red"/>',
      '<animate attributeName="x"/>','<style>g{display:none}</style>',
      '<filter id="bad"><feGaussianBlur stdDeviation="250"/></filter>','<image href="data:image/png;base64,ABC"/>',
      '<polygon id="ink"/>','<rect onload="secret()"/>','<path fill="url(&#35;missing)"/>'].map(e=>svg.replace('</svg>',e+'</svg>'))]){
    await writeFile(path,bad);
    await assert.rejects(load(),e=>/SVG|128 KiB/.test(e.message) && !e.message.includes('SECRET'));
  }
});

test('server failure, redirect, wrong model and echoed credentials never reach output',async t=>{
  const requests=[];
  await localGateway(t,(req,res)=>{
    requests.push(req.url);
    if(requests.length===1)res.writeHead(307,{location:'/redirect'});
    if(requests.length===2)res.writeHead(403);
    res.end(JSON.stringify({model:requests.length===3?'wrong':'expected',choices:[{message:{content:
      requests.length===3 ? svg : 'mock-access-key'+svg}}]}));
  });
  for(let i=0;i<4;i++)await assert.rejects(loadArtwork(brief,'yellow',{svgModel:'expected'}),
    e=>e.message.includes('SVG request failed') && !e.message.includes('mock-access-key')&&!e.message.includes('127.0.0.1'));
  assert.deepEqual(requests,Array(4).fill('/v1/chat/completions'));
});

test('non-stop SVG responses cannot reach the renderer even with a complete illustration',async t=>{
  const reasons=['content_filter','tool_calls','length'].map(finish_reason=>({choices:[{finish_reason,message:{content:svg}}]}));
  reasons.push({status:'incomplete',output_text:svg},
    {choices:[{finish_reason:'stop',message:{content:svg,tool_calls:[{}]}}]});
  const total=reasons.length;
  await localGateway(t,(req,res)=>{
    res.end(JSON.stringify({model:'renderer',...reasons.shift()}));
  });
  for(let i=0;i<total;i++) {
    await assert.rejects(loadArtwork(brief,'yellow',{svgModel:'renderer'}),/SVG request failed/);
  }
  assert.equal(reasons.length,0);
});

test('only an explicit, valid, isolated model endpoint can be called',async t=>{
  const requests=[];
  const base=await localGateway(t,(req,res)=>{requests.push(req.url);res.end()});
  for(const url of [base+'?token=secret',base+'#x',base.replace('http://','http://user@'),'file:///tmp/test','bad url']){
    process.env.INTERNAL_BASE_URL=url;
    await assert.rejects(loadArtwork(brief,'yellow',{svgModel:'m'}),/INTERNAL_BASE_URL|HTTPS/);
  }
  process.env.INTERNAL_BASE_URL=base;
  await assert.rejects(loadArtwork(brief,'yellow',{svgModel:'mock-access-key'}),/model ID/);
  await assert.rejects(loadArtwork(brief,'yellow',{svgModel:'model',command:'/missing'}),/one image source/);
  assert.deepEqual(requests,[]);
});
