import assert from 'node:assert/strict';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import {verifyDeck} from './qa-facts.mjs';

const sourceText = '로그 수집 지연이 평소 23초에서 장애 시점 95초로 증가했다. 작업을 분산한 뒤 지연은 31초로 줄었다.';
const labels = ['평소','장애 시점','작업 분산 후'];
const values = [23,95,31];

test('verify label/value pairs in the actual chart, workbook and notes without a sidecar', async t => {
  const pptx = new PptxGenJS();
  const page = pptx.addSlide();
  page.addChart(pptx.ChartType.bar, [{name:'지연', labels:[...labels], values:[...values]}],
    {x:1,y:1,w:7,h:4,showValue:true,dataLabelFormatCode:'0"초"'});
  page.addNotes('로그 수집 지연은 평소 23초에서 장애 시점에 95초로 늘었습니다. 작업 분산 후에는 31초로 줄었습니다.');
  const original = await pptx.write({outputType:'nodebuffer'});
  const dir = await mkdtemp(join(tmpdir(),'native-bindings-'));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const file = join(dir,'deck.pptx');
  const workbook = 'ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx';

  // Change cache and XLSX together so the package's structural checks still pass.
  async function check({points, categories, notes} = {}) {
    const deck = await JSZip.loadAsync(original);
    const book = await JSZip.loadAsync(await deck.file(workbook).async('nodebuffer'));
    async function permute(zip, part, pattern, items, order) {
      let count = 0;
      const xml = await zip.file(part).async('string');
      zip.file(part, xml.replace(pattern, value => {
        assert.equal(value, String(items[count]));
        return items[order[count++]];
      }));
      assert.equal(count, items.length);
    }
    if (points) {
      await permute(deck,'ppt/charts/chart1.xml',/(?<=<c:v>)\d+(?=<\/c:v>)/g,values,points);
      await permute(book,'xl/worksheets/sheet1.xml',/(?<=<c r="B[2-4]"><v>)\d+(?=<\/v>)/g,values,points);
    }
    if (categories) {
      const pattern = new RegExp(labels.join('|'),'g');
      await permute(deck,'ppt/charts/chart1.xml',pattern,labels,categories);
      await permute(book,'xl/sharedStrings.xml',pattern,labels,categories);
    }
    if (notes) await permute(deck,'ppt/notesSlides/notesSlide1.xml',/\d+(?=초)/g,values,notes);
    if (points || categories) deck.file(workbook,await book.generateAsync({type:'nodebuffer'}));
    await writeFile(file,await deck.generateAsync({type:'nodebuffer'}));
    return verifyDeck(file,{sourceText});
  }

  assert.equal((await check()).chartPoints,3);
  const conflict = /\[facts\.(binding|period|metric)\]/;
  for (const order of [[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]) {
    await assert.rejects(check({points:order}),conflict,'chart '+order);
    await assert.rejects(check({notes:order}),conflict,'notes '+order);
  }
  await assert.rejects(check({categories:[1,0,2]}),conflict);
  await assert.rejects(check({points:[1,0,2],notes:[1,0,2]}),conflict);
});

test('station identifiers bind actual PowerPoint text and notes even without a brief',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'native-sites-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const sourceText='센터1 8건, 센터2 13건.',swapped='센터1 13건, 센터2 8건.';
  const check=async (text,talk)=>{
    const doc=new PptxGenJS(),slide=doc.addSlide(),file=join(dir,'sites.pptx');
    slide.addText(text,{x:1,y:1,w:8,h:2});
    slide.addNotes(talk);
    await doc.writeFile({fileName:file});
    return verifyDeck(file,{sourceText});
  };
  await assert.doesNotReject(check(sourceText,sourceText));
  await assert.rejects(check(swapped,sourceText),/facts\.binding.*text/);
  await assert.rejects(check(sourceText,swapped),/facts\.binding.*notes/);
});
