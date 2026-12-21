import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {observedRate} from './cover-direction.mjs';

// The artwork already in the optional public references is text-free. Take
// only the pinned JPEG, never template HTML, notes, links or example copy.
async function photograph(id) {
  try {
    const pins=JSON.parse(await readFile(new URL('./public-references.json',import.meta.url),'utf8'));
    const catalog = await readFile(new URL('../assets/examples.json', import.meta.url));
    if (createHash('sha256').update(catalog).digest('hex') !== pins['assets/examples.json']) return '';
    const item = JSON.parse(catalog).examples[id];
    if (!item || !/^[a-z0-9-]+$/.test(item.directory) || !/^[a-zA-Z0-9_-]+\.html$/.test(item.source)) return '';
    const file = 'assets/' + item.directory + '/' + item.source;
    if (!Object.hasOwn(pins, file)) return '';
    const bytes=await readFile(new URL('../'+file,import.meta.url));
    if(createHash('sha256').update(bytes).digest('hex')!==pins[file])return '';
    const image=/data:image\/jpeg;base64,[A-Za-z0-9+/=]+/.exec(bytes.toString());
    return image?.[0]??'';
  } catch(e) {
    if(e.code==='ENOENT')return '';
    throw e;
  }
}

function artwork(markup) {
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">'+markup+'</svg>';
  return 'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64');
}
const times=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
function composition(brief,theme,sourceText) {
  const lead=brief.slides[0];
  const topic=[lead.title,lead.body,sourceText].join(' ').normalize('NFC');
  if(theme==='charcoal')return observedRate(lead,brief.lang)?'orbit':'band';
  if(theme==='yellow')return /오브젝트|스토리지|저장소|저장장치|서버 장비|\b(?:ceph|storage|hardware)\b/i.test(topic)?'storage':'headline';
  if(theme==='blueprint' || theme==='navy')return /데이터\s*센터|서버(?!리스)|전산실|\b(?:idc|datacenter|data center|servers?)\b/i.test(topic)?'facility':'schematic';
  return {paper:'ledger',alert:'beacon',stage:'stage',neutral:'plain'}[theme];
}

export async function coverArt(brief,theme,sourceText) {
  const lead=brief.slides[0];
  if(lead.kind!=='lead'||lead.layout)return {};
  let name=composition(brief,theme,sourceText);
  let src='';
  if(name==='orbit') src=await photograph('kakaopay');
  if(name==='storage') src=await photograph('ceph-proposal');
  if(name==='facility') src=await photograph('idc');
  if(!src) name=({storage:'headline',facility:'schematic'})[name]??name;
  if(name==='beacon')src=artwork(
    times(11,i=>'<circle cx="1010" cy="343" r="'+(209+29*i)+'" stroke="#ffdd12" opacity="'+(.50-i*.041).toFixed(2)+'" fill="none" stroke-width="1.6"/>')+
    '<circle cx="1010" cy="343" r="194" fill="#ffdd12"/>');
  if(name==='schematic')src=artwork(times(18,i=>'<path d="M 780 '+(252+i*13)+' l 210 -104 210 104 -210 104 Z" fill="#102746" stroke="#ffdd12" stroke-width="2"/>'));
  return {name,src};
}

export const artCompositions = ['orbit','storage','facility','beacon','schematic'];
export const chartAccent={charcoal:'FFDD12',yellow:'FFDD12',navy:'304C72',blueprint:'304C72',
  alert:'AC6400',paper:'304C72',stage:'304C72',neutral:'304C72'};
