import {spawnSync} from 'node:child_process';
import {constants, lstatSync} from 'node:fs';
import {open} from 'node:fs/promises';
import {isAbsolute, join, resolve} from 'node:path';
import {svgArtwork, svgLimit} from './svg-art.mjs';
import {digest, ensure} from './preflight-kit.mjs';

const limit = 12 * 1024 * 1024;
const invalid = 'Expected a single PNG or JPEG picture.';

function dimensions(b) {
  if (b.toString('hex',0,16)==='89504e470d0a1a0a0000000d49484452') {
    ensure(b.length>45 && b.toString('hex',b.length-12)==='0000000049454e44ae426082',invalid);
    return ['png',b.readUInt32BE(16),b.readUInt32BE(20)];
  }
  ensure(b.length>=12 && b.readUInt16BE(0)===0xffd8 && b.readUInt16BE(b.length-2)===0xffd9,invalid);
  for (let i=2; i+9<b.length && b[i]===0xff;) {
    if (b[i+1]===0xff) { i++; continue; }
    const marker=b[i+1], length=b.readUInt16BE(i+2);
    ensure(length>=2 && i+2+length<=b.length && marker!==0xda,invalid);
    if ([0xc0,0xc1,0xc2].includes(marker) && length>=11)
      return ['jpeg',b.readUInt16BE(i+7),b.readUInt16BE(i+5)];
    i+=2+length;
  }
  throw Error(invalid);
}

export function raster(bytes) {
  ensure(Buffer.isBuffer(bytes) && bytes.length<=limit,'Expected at most 12 MiB of image data.');
  const [type,width,height]=dimensions(bytes);
  ensure(width && height && Math.max(width,height)<=4096,'Picture dimensions must be 1–4096 px.');
  return {src:'data:image/'+type+';base64,'+bytes.toString('base64'),sha256:digest(bytes),width,height};
}

export class GeneratorUnavailable extends Error {}

export function localPictures(directory,page,svg=false) {
  ensure(directory.trim() && lstatSync(resolve(directory),{throwIfNoEntry:false})?.isDirectory(),'Expected a local image directory.');
  const base=join(directory,'slide-'+String(page).padStart(2,'0'));
  return (svg?['.svg','.txt','.json']:['.png','.jpg']).map(ext=>base+ext).filter(path=>lstatSync(path,{throwIfNoEntry:false}));
}

export async function imageInput({directory,command,svgModel,svgDir}, {page,theme,prompt}) {
  ensure(Number.isSafeInteger(page) && page>0,'Expected a positive page number.');
  if (svgDir!=null || svgModel!=null) {
    ensure(directory==null && command==null && (svgDir==null || svgModel==null),'Choose one image source.');
    const bytes=svgDir==null?undefined:await localInput(svgDir,page,true);
    if (bytes===null) return null;
    const {png,meta}=await svgArtwork({svgModel,bytes},{prompt});
    return {...raster(png),meta};
  }
  if (command!=null) {
    ensure(directory==null && isAbsolute(command),'Use one absolute image command or an image directory.');
    const result=spawnSync(command,[],{
      input:JSON.stringify({page,theme,prompt}), env:{PATH:process.env.PATH},
      stdio:['pipe','pipe','ignore'],timeout:120_000,killSignal:'SIGKILL',maxBuffer:limit,windowsHide:true
    });
    if (result.error || result.status!==0) throw new GeneratorUnavailable('Image command failed on slide '+page+'.');
    return raster(result.stdout);
  }
  if (directory==null) return null;
  return localInput(directory,page,false);
}

async function localInput(directory,page,svg) {
  const files=localPictures(directory,page,svg);
  if (!files.length) return null;
  ensure(files.length===1,'Choose one picture for slide '+page+'.');
  const path=files[0];
  ensure(lstatSync(path).isFile(),'Use a regular picture file.');
  const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try {
    const stat=await file.stat();
    ensure(stat.isFile() && stat.nlink===1 && stat.size<=(svg?svgLimit:limit),
      'Use an unlinked picture file of at most '+(svg?'128 KiB.':'12 MiB.'));
    const bytes=Buffer.alloc(stat.size);
    ensure((await file.read(bytes)).bytesRead===stat.size,'Incomplete picture file.');
    if (svg) return bytes;
    const picture=raster(bytes);
    ensure(picture.src.startsWith(path.endsWith('.png')?'data:image/png;':'data:image/jpeg;'),invalid);
    return picture;
  } finally { await file.close(); }
}
