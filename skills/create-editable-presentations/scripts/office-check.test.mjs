import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import JSZip from 'jszip';
import {readNativeEvidence} from './native-evidence.mjs';

const run = promisify(execFile);
const cli = fileURLToPath(new URL('./office-check.py', import.meta.url));
const asset = suffix => fileURLToPath(new URL('../assets/kakaopay/KakaoPay-Log-Pilot' + suffix + '.pptx',import.meta.url));

test('prepare native edits on copies and reject mismatched or reused PowerPoint evidence', async t => {
  const work = await mkdtemp(join(tmpdir(), 'office-check-'));
  t.after(() => rm(work, {recursive:true,force:true}));
  const check = (input, out, ...args) => run(process.env.PYTHON || 'python3', [cli,input,'--out',out,...args]);
  const pdf = join(work, 'missing.pdf');
  for (const suffix of ['', '-Yellow']) {
    const file = asset(suffix);
    const original = await readFile(file);
    const out = join(work,'edited' + suffix);
    const {stdout} = await check(file, out, '--prepare-only');
    const data = JSON.parse(stdout);
    assert.equal(data.powerpoint,'pending');
    assert.equal(data.status,'prepared');
    assert.equal(data.counts.notes,4);
    assert.equal(data.counts.tables,suffix ? 0 : 1);
    assert.equal(data.counts.charts,suffix ? 2 : 0);
    const changed = await readNativeEvidence(join(out, 'probe.pptx'));
    assert.equal(changed[0].texts[0], 'Q5X');
    if (suffix) {
      const target = data.editTargets.charts;
      assert.equal(data.chartData,'xlsx-cache-verified');
      assert.deepEqual([target.page,target.position,target.cell,target.before], [2,1,'B2','42']);
      assert.notEqual(target.before,target.after);
      const expected = await readNativeEvidence(file);
      expected[1].charts[0].series[0].values[0] = Number(target.after);
      assert.deepEqual(changed[1].charts,expected[1].charts);
    } else {
      assert.equal(data.chartData,'not-applicable');
      assert.equal(changed[1].tables[0][0][0], 'Z5Q');
    }
    await assert.rejects(check(file,out,'--prepare-only'), {code:2});
    const invalid = join(work,'invalid' + suffix);
    await assert.rejects(check(file, invalid, '--powerpoint-pdf',pdf,
      '--powerpoint-edited',file,'--powerpoint-edited-pdf',pdf), {code:1});
    const failure = JSON.parse(await readFile(join(invalid,'report.json'),'utf8'));
    assert.match(failure.error,/changed native texts/);
    assert.equal(failure.powerpoint,'pending');
    assert.deepEqual(await readFile(file),original);
  }
});

test('a supplied export needs a visible edit for every marker, regardless of other changed pixels', async t => {
  const work = await mkdtemp(join(tmpdir(),'office-markers-'));
  t.after(() => rm(work, {recursive:true,force:true}));
  const python = process.env.PYTHON || 'python3';
  const {default:PptxGenJS} = await import('pptxgenjs');
  const deck = new PptxGenJS();
  const slide = deck.addSlide();
  slide.addText('Original', {x:1,y:1,w:4,h:1});
  slide.addNotes('Check the text.');
  const file = join(work,'original.pptx');
  await deck.writeFile({fileName:file});
  const prep=join(work,'probe');
  await run(python, [cli,file,'--out',prep,'--prepare-only']);
  await run(python, ['-c',`
import fitz
for kind in ('before','visible','hidden','covered','unchanged'):
    with fitz.open() as d:
        p=d.new_page(width=720,height=405)
        if kind in ('before','hidden','unchanged'):
            p.insert_text((72,100),'Original',fontsize=24)
        if kind != 'before':
            p.insert_text((72,100),'Q5X',fontsize=24,render_mode=3 if kind=='hidden' else 0)
            p.draw_rect((1,1,4,4),color=None,fill=(1,0,0))
        if kind == 'covered':
            p.draw_rect((65,65,160,120),color=None,fill=(1,1,1))
        if kind == 'unchanged':
            p.draw_rect((65,65,160,120),color=None,fill=(1,1,1))
            p.insert_text((72,100),'Original',fontsize=24)
        d.save(kind+'.pdf')
`],{cwd:work});
  const verify = kind => run(python,[cli,file,'--out',join(work,kind),
    '--powerpoint-pdf',join(work,'before.pdf'),'--powerpoint-edited',join(prep,'probe.pptx'),
    '--powerpoint-edited-pdf',join(work,kind+'.pdf')]);
  const {stdout} = await verify('visible');
  assert.equal(JSON.parse(stdout).powerpoint,'export-pair-matched-app-unverified');
  for (const kind of ['hidden','covered','unchanged']) {
    await assert.rejects(verify(kind),{code:1});
    const report=JSON.parse(await readFile(join(work,kind,'report.json'),'utf8'));
    assert.match(report.error,/visible marker/);
    assert.equal(report.powerpoint,'pending');
  }
});

test('an explicit chart edit keeps text, tables, notes and other charts, with no probe markers', async t => {
  const work = await mkdtemp(join(tmpdir(),'office-data-'));
  t.after(() => rm(work, {recursive:true, force:true}));
  const file = asset('-Yellow');
  const input = await readFile(file);
  const edit = (folder, target) => run(process.env.PYTHON || 'python3',
    [cli, file, '--out', join(work, folder), '--edit-chart', target]);
  const {stdout} = await edit('ok','2:2:B3=0.007');
  const report = JSON.parse(stdout);
  assert.equal(report.status, 'edited');
  assert.equal(report.renderCheck, 'not-run');
  assert.equal(report.powerpoint, 'pending');
  const output = join(work,'ok','editable.pptx');
  const expected = await readNativeEvidence(file);
  expected[1].charts[1].series[0].values[1] = 0.007;
  assert.deepEqual(await readNativeEvidence(output), expected);
  const old = await JSZip.loadAsync(input);
  const edited = await JSZip.loadAsync(await readFile(output));
  const parts = [];
  for (const [name, part] of Object.entries(old.files)) {
    if (!part.dir && !(await part.async('nodebuffer')).equals(await edited.file(name).async('nodebuffer')))
      parts.push(name);
  }
  const {chartPart,workbookPart} = report.editTargets.charts;
  assert.deepEqual(parts.sort(), [chartPart,workbookPart].sort());
  for (const [idx, invalid] of ['1:1:B3=1','2:2:A2=8','2:2:B3=0.003','2:2:B3=SUM(B2)'].entries()) {
    await assert.rejects(edit('invalid'+idx,invalid), {code:1});
    await assert.rejects(readFile(join(work,'invalid'+idx,'editable.pptx')), {code:'ENOENT'});
  }
  assert.deepEqual(await readFile(file),input);
});

test('reject workbook loss and one-sided workbook or chart cache edits', async t => {
  const work = await mkdtemp(join(tmpdir(),'office-loss-'));
  t.after(() => rm(work, {recursive:true,force:true}));
  const check = (file, folder) => run(process.env.PYTHON || 'python3',
    [cli, file, '--out', join(work, folder), '--prepare-only']);
  const file = asset('-Yellow');
  const {stdout} = await check(file, 'valid');
  const {chartPart,workbookPart} = JSON.parse(stdout).editTargets.charts;
  const original = await JSZip.loadAsync(await readFile(file));
  for (const [key, part] of [['cache',chartPart], ['xlsx',workbookPart], ['lost',null]]) {
    const zip = await JSZip.loadAsync(await readFile(join(work,'valid','probe.pptx')));
    if (part) zip.file(part, await original.file(part).async('nodebuffer'));
    else zip.file(chartPart, (await zip.file(chartPart).async('string'))
      .replace(/<c:externalData[\s\S]*?<\/c:externalData>/,''));
    const damaged = join(work,key+'.pptx');
    await writeFile(damaged, await zip.generateAsync({type:'nodebuffer'}));
    await assert.rejects(check(damaged, key), {code:1});
    const report = JSON.parse(await readFile(join(work,key,'report.json')));
    assert.equal(report.status, 'failed');
    assert.match(report.error, part ? /cache differs from embedded XLSX cell B2/ : /Slide 2, .*Expected one c:externalData, found 0/);
  }
});

test('workbook precision and chart label precision are checked independently', async t => {
  const dir = await mkdtemp(join(tmpdir(),'office-percent-'));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const {stdout} = await run(process.env.PYTHON || 'python3',
    [cli,asset('-Yellow'),'--out',join(dir,'out'),'--edit-chart','2:2:B3=0.0034']);
  const report = JSON.parse(stdout);
  assert.equal(report.status,'edited');
  assert.match(report.warnings[0],/B3.*0\.0%/);
  const [_,page] = await readNativeEvidence(join(dir,'out','editable.pptx'));
  assert.equal(page.charts[1].series[0].values[1],0.0034);
  assert.match(page.charts[1].displayWarning,/B3.*0\.0%/);
});

test('native comparisons preserve chart labels and word boundaries in notes', async t => {
  const dir = await mkdtemp(join(tmpdir(),'office-native-'));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const zip = await JSZip.loadAsync(await readFile(asset('-Yellow')));
  const chart = 'ppt/charts/chart2.xml', note = 'ppt/notesSlides/notesSlide1.xml';
  const original = await zip.file(chart).async('string');
  const words = (await zip.file(note).async('string')).replace(/<a:t>[^<]+<\/a:t>/,'<a:t>The service is now here.</a:t>');
  zip.file(note,words);
  const before = join(dir,'before.pptx'), after = join(dir,'after.pptx');
  await writeFile(before,await zip.generateAsync({type:'nodebuffer'}));
  async function compare(part, text) {
    zip.file(chart,original).file(note,words).file(part,text);
    await writeFile(after,await zip.generateAsync({type:'nodebuffer'}));
    return run(process.env.PYTHON || 'python3',['-c',
      "import runpy,sys; o=runpy.run_path(sys.argv[1]); o['compare_native'](sys.argv[3],o['inventory'](sys.argv[2])[0])",
      cli,before,after]);
  }
  await compare(note,words.replace('now here','now  here'));
  await assert.rejects(compare(note,words.replace('now here','nowhere')),/changed native notes/);
  for (const changed of [original.replaceAll('0.0%','0.0'),original.replaceAll('0.0%','0%'),
      original.replace('<c:showVal val="1"/>','<c:showVal val="0"/>')]) {
    assert.notEqual(changed,original);
    await assert.rejects(compare(chart,changed),/changed native chartLabels|percentage labels/);
  }
});

test('recover both embedded workbooks from numeric chart caches without undoing saved edits', async t => {
  const work = await mkdtemp(join(tmpdir(), 'office-recover-'));
  t.after(() => rm(work, {recursive:true,force:true}));
  const file = asset('-Yellow');
  const original = await readFile(file);
  const zip = await JSZip.loadAsync(original);
  const slide = 'ppt/slides/slide1.xml';
  zip.file(slide, (await zip.file(slide).async('string')).replace(/<a:t>[^<]+<\/a:t>/,'<a:t>Edited title</a:t>'));
  zip.remove('ppt/embeddings/');
  for (const n of [1, 2]) {
    const part = 'ppt/charts/chart' + n + '.xml';
    const xml = (await zip.file(part).async('string'))
      .replace(/<c:externalData[\s\S]*?<\/c:externalData>/, '')
      .replace(/<c:f>Sheet1![^<]+<\/c:f>/, '<c:f>label 0</c:f>')
      .replace(/<c:f>Sheet1![^<]+<\/c:f>/, '<c:f>categories</c:f>')
      .replace(/<c:f>Sheet1![^<]+<\/c:f>/, '<c:f>0</c:f>')
      .replace('<c:v>42</c:v>', '<c:v>12.5</c:v>')
      .replace('<c:v>0.003</c:v>', '<c:v>0.007</c:v>');
    zip.file(part, xml);
    zip.remove('ppt/charts/_rels/chart' + n + '.xml.rels');
  }
  const recover = async name => {
    const saved = join(work,name+'.pptx');
    const input = await zip.generateAsync({type:'nodebuffer'});
    await writeFile(saved,input);
    const result = await run(process.env.PYTHON || 'python3',
      [cli,file,'--out',join(work,name),'--recover-charts',saved]);
    assert.deepEqual(await readFile(saved),input);
    return JSON.parse(result.stdout);
  };
  const report = await recover('ok');
  assert.equal(report.status,'recovered');
  const output = join(work,'ok','recovered.pptx');
  const result = await JSZip.loadAsync(await readFile(output));
  const types = await result.file('[Content_Types].xml').async('string');
  assert.match(types, /<Types xmlns="http:\/\/schemas.openxmlformats.org\/package\/2006\/content-types"/);
  assert.equal((types.match(/Microsoft_Excel_Worksheet[12]\.xlsx/g) || []).length, 2);
  const expected = await readNativeEvidence(file);
  const actual = await readNativeEvidence(output);
  expected[1].charts[0].series[0].values[0] = 12.5;
  expected[1].charts[0].displayWarning = 'B2 (12.5) is rounded by chart label format 0"초".';
  expected[1].charts[1].series[0].values[1] = 0.007;
  assert.deepEqual(actual[1].charts,expected[1].charts);
  assert.ok(actual[0].texts.includes('Edited title'));
  await run(process.env.PYTHON || 'python3',[cli,output,'--out',join(work,'again'),'--edit-chart','2:2:B2=0.006']);
  const part = 'ppt/charts/chart2.xml';
  const xml = await zip.file(part).async('string');
  for (const [name, bad] of [['category',xml.replace('기존 경로','other')],
      ['column',xml.replace('<c:f>0</c:f>','<c:f>Sheet1!$C$2:$C$3</c:f>')],
      ['duplicate',xml.replace('<c:f>0</c:f>','<c:f>0</c:f><c:f>1</c:f>')],
      ['format',xml.replace('0.0%','0.0')],['precision',xml.replace('0.007<','0.1234567890123456<')],['invalid',xml.replace('0.007<','NaN<')],
      ['missing',xml.replace(/<c:pt idx="1"><c:v>0.007<\/c:v><\/c:pt>/,'')]]) {
    assert.notEqual(bad,xml);
    zip.file(part,bad);
    await assert.rejects(recover(name),{code:1});
    await assert.rejects(readFile(join(work,name,'recovered.pptx')),{code:'ENOENT'});
  }
  zip.file(part,xml);
  const rels='ppt/slides/_rels/slide2.xml.rels';
  const links=await zip.file(rels).async('string');
  const duplicate=links.replace(/Id="[^"]+"/g,'Id="rId1"');
  assert.notEqual(links,duplicate);
  zip.file(rels,duplicate);
  await assert.rejects(recover('ambiguous-id'),{code:1});
  await assert.rejects(readFile(join(work,'ambiguous-id','recovered.pptx')),{code:'ENOENT'});
  assert.deepEqual(await readFile(file),original);
});
