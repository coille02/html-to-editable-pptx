import {coverDirection} from './cover-direction.mjs';
import {artCompositions} from './theme-art.mjs';

const pictures = new Map([
  ['charcoal-bold','cinema'],
  ['technical-diagram','field'],
  ['minimal-white','portrait'],
  ['photo-driven','folio']
]);

function opening(s, {shape,text}, direction) {
  const duration=/^\s*\d+(?:\.\d+)?\s*(?:분|시간|초|min|seconds?|hours?)\s*$/i.test(s.value);
  const variant=duration?'duration':'result';
  const highlighted=!duration && ['data-focus','charcoal-bold','conference'].includes(direction);
  const plate=duration?shape('field','stat-field'):'';
  const head=text('label','label',s.label,1);
  const claim=text('title','',s.title,3)+text('body','body',s.body,4);
  const emphasis=text('value','value',s.value,1)+text('caption','caption',s.caption,2);
  return {variant,html:plate+'<main class="cover-stat'+(highlighted?' bold-stat':'')+'">'+head+
    '<div class="stat-copy">'+claim+'</div><div class="stat-main">'+emphasis+'</div></main>'};
}

function coverVariant(title, direction, art) {
  const question=/[?？]$/.test(title.trim());
  if (art) return pictures.get(direction)??(question?'invitation':'product');
  if (direction==='conference'||direction==='charcoal-bold') return 'keynote';
  if (direction==='minimal-white') return 'margin';
  return question?'journal':'masthead';
}

export function editorialCover(s, api, {direction,art,first,lang,composition}) {
  if (!first || !['cover','lead'].includes(s.kind)) return null;
  if (s.kind==='lead') {
    // Keep authored and photo layouts (including a rate's source denominator)
    // and never promote dates, unresolved statuses or repeated headings.
    if (art || s.layout || artCompositions.includes(composition) || s.value.length>6 || !/\d/.test(s.value)) return null;
    if (coverDirection(s,'stage',lang).includes('supporting-value')) return null;
    return opening(s,api,direction);
  }
  const variant=coverVariant(s.title,direction,art);
  const {attrs,shape,text}=api;
  const image=art?'<img class="illustration" '+attrs('art','image')+' src="'+api.escape(art.src)+'" alt="'+
    (lang==='ko'?'표지 그림':'Cover artwork')+'">':'';
  const rule=['journal','masthead','field','margin'].includes(variant)?shape('accent','cover-mark'):'';
  const cover=['cinema','keynote','invitation'].includes(variant)?'charcoal':
    ['product','field','masthead'].includes(variant)?'yellow':'warm';
  // Keep short Korean modifiers together with their noun when a heading wraps.
  const title=variant==='field'?s.title.replace(/ (사전|사후|정기|현장) (?=\S+$)/u,'\n$1 '):s.title;
  const content=text('label','label',s.label,2)+rule+text('title','',title,3);
  return {variant,cover,html:image+'<main class="cover-head">'+content+'</main>'};
}
