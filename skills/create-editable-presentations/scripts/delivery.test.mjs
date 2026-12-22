import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import {digest,version} from './preflight-kit.mjs';
import {delivery,provenance,verifySvgMedia} from './delivery.mjs';

test('only an independent picture on the requested page verifies an SVG export',async()=>{
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  const data='data:image/png;base64,'+png.toString('base64');
  const deck=new PptxGenJS();
  deck.addSlide().addImage({data,x:1,y:1,w:1,h:1});
  deck.addSlide().background={data};
  const zip=await JSZip.loadAsync(await deck.write({outputType:'nodebuffer'}));
  const image={origin:'svg-file',page:1,sha256:digest(png)};
  await verifySvgMedia(zip,[image]);
  await assert.rejects(verifySvgMedia(zip,[{...image,page:2}]),/Slide 2: requested SVG missing/);
  await assert.rejects(verifySvgMedia(zip,[{...image,origin:'svg-model',sha256:digest('other')}]),/Slide 1: requested SVG missing/);
});

test('a CSS orbit fallback has no bundled photograph in the build information',()=>{
  const cover={page:1,composition:'orbit'};
  assert.deepEqual(provenance({slides:[cover]}).images,[]);
  assert.deepEqual(provenance({slides:[{...cover,bundledBackground:true}]}).images,
    [{page:1,origin:'bundled-background',subject:'orbit'}]);
});

test('delivery links full previews in order and keeps author and illustration provenance separate',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'delivery-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const image={origin:'svg-model',model:'illustrator',sha256:digest('png'),svgSha256:digest('svg')};
  const info=provenance({slides:[{page:1,image},{page:2}]},'writer','gateway');
  const report={pages:2,pptxSha256:digest('deck'),sourceSha256:digest('source'),approval:{status:'pending'}};
  await delivery(dir,info,report,'visual-review/report.json');
  const build=JSON.parse(await readFile(join(dir,'build-info.json'),'utf8'));
  assert.deepEqual(build,{version,textModel:'writer',modelSource:'gateway',images:[{page:1,...image}],
    pptxSha256:report.pptxSha256,sourceSha256:report.sourceSha256,approval:'pending',
    preview:{index:'preview.html',fullSlides:['screenshots/01.png','screenshots/02.png'],
      backgroundOnly:'deck-hybrid-slides-png/',officeRender:'visual-review/report.json'}});
  const html=await readFile(join(dir,build.preview.index),'utf8');
  assert.deepEqual(Array.from(html.matchAll(/<img src="([^"]+)"/g),m=>m[1]),build.preview.fullSlides);
  assert.match(html,/href="deck\.hybrid\.pptx"/);
});
