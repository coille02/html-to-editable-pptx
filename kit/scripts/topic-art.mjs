import {paletteFor} from './design-selector.mjs';
import {readFile} from 'node:fs/promises';
import {GeneratorUnavailable, imageInput, localPictures, raster} from './image-input.mjs';
import {topics, vectorKey, vectorArt} from './vector-art.mjs';
import {decision, example, diagramChoice, evidenceChoice} from './body-layouts.mjs';

const subjects = {
  accelerator: 'Single advanced AI accelerator chip package with a yellow rim against near-black graphite',
  processors: 'A chip pair on a demonstration circuit board, yellow and black with gold traces on white',
  maintenance: 'Black rack server front, yellow latch and tiny status lights, macro photograph',
  objects: 'A navy cube of separate objects with yellow blocks floating into alignment',
  layers: 'A stack of fine parallel white and navy data sheets with a yellow index tab',
  archive: 'A navy archive drawer with a yellow divider among white paper records',
  latency: 'Signal delay as a single tangled bundle of yellow optical fibres on charcoal'
};
const alternative={accelerator:'dev-ai-accelerator',processors:'gpu',maintenance:'ops-server-patching',
  objects:'hw-object-storage',layers:'database',archive:'ops-log-retention',latency:'ops-latency'};
const colors={charcoal:'graphite and yellow',yellow:'warm yellow and charcoal',navy:'deep navy, white and yellow'};
const pictures={
  objects:'scenes/objects.png',archive:'scenes/archive.png',
  accelerator:'art/accelerator.jpg',processors:'art/processors.jpg',maintenance:'art/maintenance.jpg',
  'fin-cafe-payment':'scenes/cafe-payment.png','hw-disk-replacement':'scenes/disk-replacement.png',
  'ops-duplicate-logs':'scenes/duplicate-logs.png'
};

function subject(slide, theme, source) {
  const text = [slide.title,slide.body,slide.caption].join(' ').normalize('NFC');
  if (slide.kind === 'actions') {
    if (/두\s*칩|듀얼\s*칩|\b(?:dual|two)[- ]chip/i.test(text) && /SRAM|반도체|프로세서|\bprocessor/i.test(slide.items.flat().join(' '))) return 'processors';
    if (theme==='stage' && /\bS3\s+Tables|Apache Iceberg|표\s*데이터\s*분석/i.test(text)) return 'layers';
    return;
  }
  if (/(?:AI|추론|인공지능)\s*가속기|\b(?:AI|inference) accelerator/i.test(text)) return 'accelerator';
  if (theme==='stage' && (/\bobject storage\b|오브젝트\s*스토리지/i.test(text) ||
    /\bS3\b/i.test(text) && /\b(aws|amazon|re:invent|cloud|metadata|tables)\b|스토리지/i.test(text))) return 'objects';
  if (theme==='paper' && /(?:^|[^\p{L}])(?:로그(?!인)|logs?\b).{0,15}(?:보관|저장|retention|archiv)/iu.test(text)) return 'archive';
  if (theme==='alert' && /(?:^|[^\p{L}])지연|\b(?:latency|delays?|bottleneck)\b/iu.test(slide.title)
      && !/일정\s*지연|지연(?:이|도|은)?\s*없|\b(?:no|without) (?:request )?(?:latency|delays?)\b/i.test(slide.title)) return 'latency';
  if (theme==='charcoal' && /패치|사전\s*점검|\bpatch(?:es|ing)?\b/i.test(text)
      && /서버(?!리스)|\bservers?\b/i.test(text+' '+source)) return 'maintenance';
}

const priority = /비교|절차|순서|단계|가설|원인|장애|조사\s*중|관측|미확인|비용|[0-9]\s*(?:%|원|만원|건|초|배|TB|GB)|\b(?:steps?|procedures?|compar\w+|hypothes[ei]s|incident|cost|pricing|unconfirmed|evidence)\b/i;
function concept(s) {
  if (s.kind!=='actions' || s.items.length>3 || diagramChoice(s) || evidenceChoice(s)) return false;
  const copy=[s.title,s.label,...s.items.flat(),s.note].join(' ').normalize('NFC');
  return !decision.test(copy) && !priority.test(copy);
}

function preference(s,theme,key) {
  if (s.kind==='actions') return s.items.length===2 && example.test(s.items[1][0]) ? 'worked-example' : 'image';
  if (theme==='paper' || theme==='alert' || decision.test(s.title)) return 'decision-or-incident';
  if (key && !subjects[key] && (/\d|[％%]/.test(s.value) || priority.test(s.title) ||
    /검토|현황|성과|결과|점검|조치|실적|제한|판단|사전|훈련|지표|\b(?:report|review|status|results?|checklist|scope|limitations?)\b/i.test(s.title))) return 'evidence';
  if (theme==='charcoal' && /%|％|완료율|달성률|성공률|\b(?:kpi|rate)\b/i.test(s.value+' '+s.caption)) return 'kpi';
  return 'image';
}

function* candidates(brief,theme,source) {
  for (const [i,s] of brief.slides.entries()) {
    if (s.layout && !(s.kind==='cover' && s.layout==='art-cover')) continue;
    const cover = !i && (s.kind==='lead' || s.kind==='cover');
    if (!cover && (i===brief.slides.length-1 || !concept(s))) continue;
    const title = s.title.normalize('NFC');
    const conceptTitle = /개념|기본 원리|생기는 원리|유형|종류|기능 소개|작동\s*원리|기술\s*소개|구성\s*요소|살펴보기|\b(?:concept|how it works|introduction|overview)\b/i.test(title);
    const match = cover || conceptTitle ? vectorKey(title,[s.body,s.caption,s.note].join(' ')) : undefined;
    const key = pictures[match] ? match : subject(s,theme,source) ?? match;
    const labels = !cover && conceptTitle && s.items.length>=2 &&
      s.items.every(([name,detail])=>name.length<=14 && detail.length<=32)
      ? s.items.map(([name,detail])=>vectorKey(name,[title,detail,s.note].join(' '))) : [];
    const icons = labels.length && labels.every(Boolean) && new Set(labels).size===labels.length ? labels : undefined;
    if (!cover && !key && !conceptTitle && !/활용\s*예시|\b(?:use case|illustration)\b/i.test(title)) continue;
    const vector=topics.find(t=>t[0]===key);
    const scene = subjects[key] ?? (vector && 'Editorial study of '+vector[0]+' ('+vector[1]+') in '+colors[paletteFor(theme)]) ?? ('Single physical subject evoking the following topic in '+colors[paletteFor(theme)]+'. Topic '+JSON.stringify(s.title));
    yield {page:i+1,theme,key,icons,role:cover?'cover':'concept',preference:s.kind==='cover'?'image':preference(s,theme,key),
      prompt:scene+'. Square editorial illustration, one central subject with breathing room. No writing, digits, logos, interface, diagram or chart.'};
  }
}

export function artPlan(brief, theme, source='') {
  const jobs=[];
  let last=-2;
  for(const job of candidates(brief,theme,source)) {
    if (job.page-last<3) continue;
    jobs.push(job);
    if (job.role==='concept') last=job.page;
    if (jobs.length===4) break;
  }
  return jobs;
}

async function bundled(key, pins) {
  if (!Object.hasOwn(pictures,key)) return;
  try {
    const file='assets/'+pictures[key];
    const asset=raster(await readFile(new URL('../'+file,import.meta.url)));
    if (asset.sha256!==(await pins())[file]) throw Error('Topic illustration integrity check failed: '+key);
    return asset;
  } catch(e) {
    if (e.code!=='ENOENT') throw e;
  }
}

export function artworkRequested({art,command,svgModel,svgDir}={}) {
  return art!==undefined ? art!=='off' : command!=null || svgModel!=null || svgDir!=null;
}

export async function loadArtwork(brief,theme,options={}) {
  const {sourceText,art,svgModel,svgDir}=options;
  let {command}=options;
  const images=new Map();
  const first=brief.slides[0];
  const coverOnly=!artworkRequested(options);
  if (art==='off' || coverOnly && !(first?.kind==='cover' && first.layout==='art-cover')) return images;
  let index;
  const pins=()=>index??=readFile(new URL('./public-references.json',import.meta.url),'utf8').then(JSON.parse);
  const directory=['auto','illustrated'].includes(art)?undefined:art;
  const jobs=[...candidates(coverOnly?{slides:[first]}:brief,theme,sourceText??'')];
  // A directory selects only the pages for which the user supplied art.
  if (svgModel && !jobs.length) throw Error('No illustration candidates. Check --art-plan.');
  const sourceDir=svgDir??directory;
  const reserved=new Set(sourceDir ? jobs.filter(j=>localPictures(sourceDir,j.page,svgDir!=null).length).map(j=>j.page).slice(0,4) : []);
  if(svgDir!=null && !reserved.size) throw Error('No matching slide-NN SVG files. Check --art-plan.');
  let last=-2;
  for (const {role,key,icons,preference,...job} of jobs) {
    if (sourceDir ? !reserved.has(job.page) : job.page-last<3) continue;
    let provided;
    try { provided=await imageInput({directory,command,svgModel,svgDir},job); }
    catch (err) {
      if (!(err instanceof GeneratorUnavailable)) throw err;
      console.warn('[art] '+err.message+' Using local selection for the rest of this deck.');
      command=undefined;
    }
    if (!provided && preference!=='image' && art!=='illustrated') continue;
    if (!provided && icons) {
      const art=icons.map(id=>vectorArt(id,theme));
      images.set(job.page,{icons:art,meta:{role:'icons',origin:'vector',subjects:icons,hashes:art.map(a=>a.sha256)}});
      last=job.page;
      if (images.size===4) break;
      continue;
    }
    if (!provided && !key) continue;
    const asset=provided ?? await bundled(key,pins) ?? vectorArt(alternative[key]??key,theme);
    const {src,width,height,sha256}=asset;
    const origin=provided ? command?'generator':'local' : asset.vector?'vector':'bundled';
    const meta={role,origin,subject:provided?'custom':(asset.vector??key),width,height,sha256,...asset.meta};
    if (Math.min(width,height)<(role==='cover'?600:400) || Math.max(width,height)>2*Math.min(width,height)) {
      meta.skipped='size';
    }
    images.set(job.page,{src,meta});
    if (role==='concept' && !meta.skipped) last=job.page;
    if (images.size===4) break;
  }
  return images;
}
