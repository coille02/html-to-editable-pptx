import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {digest,version} from './preflight-kit.mjs';

export const comparisonVersions=Object.freeze(['0.6.8','0.6.9']);
export const comparisonFiles=['deck.hybrid.manifest.json','deck.html','storyboard.json'];

export function provenance(plan,model,origin) {
  const images=[];
  for(const {page,image,composition,bundledBackground} of plan?.slides??[]) {
    if(image) {
      const {origin,model,sha256,svgSha256,hashes,skipped,subject}=image;
      images.push({page,origin,model,sha256,svgSha256,hashes,skipped,subject});
    }
    if(bundledBackground) images.push({page,origin:'bundled-background',subject:composition});
  }
  return {version,textModel:model??null,modelSource:model?origin??'declared':'unknown',images};
}

export async function delivery(out,info,report,visual) {
  const preview=Array.from({length:report.pages},(_,i)=>'screenshots/'+String(i+1).padStart(2,'0')+'.png');
  const pages=preview.map((src,i)=>'<figure><img src="'+src+'" alt="Slide '+(i+1)+'"><figcaption>'+(i+1)+' / '+report.pages+'</figcaption></figure>');
  const index='<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>PPTX · 전체 슬라이드 미리보기</title><style>body{max-width:1280px;margin:2em auto;padding:0 16px;background:#eff1f4;color:#192337;font:16px/1.5 system-ui}figure{margin:28px 0}img{width:100%;display:block}figcaption{margin:6px 0;color:#536071}a{color:#244d88}</style>'+
    '<h1>전체 슬라이드 미리보기</h1><p>브라우저에서 렌더링한 전체 화면입니다. 최종 편집 상태는 <a href="deck.hybrid.pptx">PowerPoint 파일</a>에서 확인하세요.</p>'+
    '<p>배경 전용 PNG에는 편집 가능한 글자와 표가 빠져 있습니다.</p>'+pages.join('')+'</html>';
  const data={...info,pptxSha256:report.pptxSha256,sourceSha256:report.sourceSha256,approval:report.approval.status,
    preview:{index:'preview.html',fullSlides:preview,backgroundOnly:'deck-hybrid-slides-png/',officeRender:visual??null}};
  // A standalone preview may lack a storyboard. The comparison gate requires all three files.
  if(comparisonVersions.includes(info.version))for(const name of comparisonFiles){
    const bytes=await readFile(join(out,name)).catch(error=>{if(error.code!=='ENOENT')throw error;});
    if(bytes)(data.comparisonSha256??={})[name]=digest(bytes);
  }
  await writeFile(join(out,'build-info.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  await writeFile(join(out,'preview.html'),index,{flag:'wx'});
}

export async function verifySvgMedia(zip,images) {
  for (const image of images.filter(i=>['svg-file','svg-model'].includes(i.origin))) {
    const {page,sha256,skipped}=image;
    const prefix='ppt/slides/';
    const slide=await zip.file(prefix+'slide'+page+'.xml').async('string');
    const rels=await zip.file(prefix+'_rels/slide'+page+'.xml.rels').async('string');
    // Background fills also contain a:blip but cannot be selected as pictures.
    const ids=new Set();
    for(const [picture] of slide.matchAll(/<p:pic\b[^>]*>[\s\S]*?<\/p:pic>/g)) {
      const id=/<p:blipFill\b[^>]*>\s*<a:blip\b[^>]*\br:embed="([^"]+)"/.exec(picture)?.[1];
      if(id) ids.add(id);
    }
    let found=false;
    for(const [tag] of rels.matchAll(/<Relationship\s[^>]*>/g)) {
      if(!ids.has(/\bId="([^"]+)"/.exec(tag)?.[1])) continue;
      const target=/\bTarget="\.\.\/(media\/[^"]+)"/.exec(tag)?.[1];
      const part=target && zip.file('ppt/'+target);
      if(part && digest(await part.async('nodebuffer'))===sha256) {found=true;break;}
    }
    if(skipped || !found) throw Error('Slide '+page+': requested SVG missing from exported pictures. Check artwork and copy fit.');
  }
}
