import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {linkSync,mkdtempSync,readFileSync,rmSync,symlinkSync,truncateSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {imageInput,raster} from './image-input.mjs';

const job={page:3,theme:'stage',prompt:'A prism',secret:'not exported'};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
function temp(t) {
  const dir=mkdtempSync(join(tmpdir(),'art input '));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  return dir;
}

test('embedded JPEG keeps its native dimensions, bytes and digest',async t=>{
  const jpg=readFileSync(new URL('../assets/art/maintenance.jpg',import.meta.url));
  const directory=temp(t);
  assert.equal(await imageInput({directory},job),null);
  writeFileSync(join(directory,'slide-03.jpg'),jpg);
  const image=await imageInput({directory},job);
  assert.equal(image.src,'data:image/jpeg;base64,'+jpg.toString('base64'));
  assert.deepEqual([image.width,image.height],[1254,1254]);
  assert.equal(image.sha256,createHash('sha256').update(jpg).digest('hex'));
  writeFileSync(join(directory,'slide-03.png'),png);
  await assert.rejects(imageInput({directory},job),/one picture/);
});

test('reject SVG, truncated data, huge dimensions, bad paths, links and oversize inputs',async t=>{
  for (const data of [Buffer.from('<svg/>'),png.subarray(0,-1),Buffer.alloc(0)]) assert.throws(()=>raster(data));
  const huge=Buffer.from(png);
  huge.writeUInt32BE(4097,16);
  assert.throws(()=>raster(huge),/4096/);
  const directory=temp(t), target=join(directory,'unrelated.png'), named=join(directory,'slide-03.png');
  await assert.rejects(imageInput({directory},{page:'../'}));
  writeFileSync(target,png);
  for (const link of [linkSync,...(process.platform==='win32'?[]:[symlinkSync])]) {
    link(target,named);
    await assert.rejects(imageInput({directory},job));
    rmSync(named);
  }
  writeFileSync(named,png);
  assert.deepEqual(await imageInput({directory},job),raster(png));
  truncateSync(named,12*1024*1024+1);
  await assert.rejects(imageInput({directory},job),/12 MiB/);
});

test('local executable receives only the image job and returns raw image bytes',{skip:process.platform==='win32'},async t=>{
  const directory=temp(t),command=join(directory,'image generator.cjs');
  await assert.rejects(imageInput({command:'relative'},job),/absolute/);
  await assert.rejects(imageInput({directory,command},job),/absolute/);
  writeFileSync(command,'#!'+process.execPath+'\n'+
    'const input=JSON.parse(require("fs").readFileSync(0));'+
    'if (Object.keys(input).sort().join()!=="page,prompt,theme" || input.page!==3 || input.theme!=="stage" || process.env.HOME) process.exit(1);'+
    'if (input.prompt!=="A prism") { console.error("private content"); process.exit(2); }'+
    'process.stdout.write(Buffer.from("'+png.toString('base64')+'","base64"));',{mode:0o700});
  assert.deepEqual(await imageInput({command},job),raster(png));
  await assert.rejects(imageInput({command},{...job,prompt:'other'}),{message:'Image command failed on slide 3.'});
});
