// Data-driven layouts. A comparison is graphed only after compareRows validates
// two observations with the same unit. Separate metrics never share an axis.
function pair(row) {
  return row.slice(1,3).map(x=>Number.parseFloat(x.trim().replaceAll(',','')));
}
export function pickLayout(s,i,brief,design) {
  const yellow = design === 'kakaopay-yellow';
  const compact = s.items?.every(row=>row.every(v=>v.length<=34 && !v.includes('\n')));
  switch(s.kind){
    case 'lead':
      if(s.value.length > 8 || s.title.length > 44) return 'summary-stack';
      return yellow ? 'headline-first' : 'proposal-first';
    case 'table': {
      const pairs = s.compare && s.rows.length === 3 && s.rows[0].slice(1).every(x=>x.length<=6) &&
        s.rows.slice(1).every(r=>{
          const a=pair(r);
          return a.every(n=>Number.isFinite(n) && n>0) && Math.min(...a)/Math.max(...a) >= .025 &&
            r[0].length<=15 && r.slice(1).every(x=>x.length<=6);
        });
      if(pairs && yellow) return 'paired-bars';
      return s.compare ? 'comparison-table' : s.rows.length<=4 ? 'short-table' : 'full-table';
    }
    case 'architecture': return yellow && compact ? 'vertical-fork' : 'horizontal-fork';
    case 'actions':
      if(i === brief.slides.length-1 && s.items.length<=3 && compact && s.items.length>=2) {
        // Reserve the split for a compact request. Extended headings need full width.
        if(!yellow && (s.title?.length>32 || s.label?.length>18 || s.title?.split('\n').length>4 ||
            s.items.some(([a,b])=>a.length>20 || b.length>32))) return 'action-list';
        if(s.items.length===2 || /미정|남은|미결|확인 사항|미확정|보류 사항|open|pending|undecided|TBD/i.test(s.items[2][0]))
          return yellow ? 'decision-pair' : 'decision-ledger';
      }
      return yellow && s.items.length===4 && compact ? 'action-grid' : 'action-list';
    case 'metrics': return (yellow || s.items.length===3) && compact && s.items.every(x=>x[1].length<=8) ? 'figures' : 'metric-rows';
    case 'steps': return yellow && compact && s.items.every(x=>x[1].length<=19) ? 'timeline' : 'step-rows';
    default: throw Error('Unsupported slide type');
  }
}
export function renderEvidence(s,i,brief,api) {
  const {text:t,shape:sh,attrs,escape,source,folio,compareRows,design}=api;
  const sun=design==='kakaopay-yellow';
  const name=pickLayout(s,i,brief,design);
  const lead=s.kind==='lead', n=s.items?.length||0;
  const cls=(s.title.length>34?' vz-long':'')+(s.value?.length>5?' vz-wordy':'')+
    (name==='decision-ledger' && s.title?.length>26?' vz-medium':'');
  const decision=name==='decision-ledger';
  const paper=!sun && (decision || ['actions','steps','table'].includes(s.kind));
  const h=t('title','vz-title',s.title,decision?5:lead?3:2,'h1');
  const mark=(id,cls)=>sh(id,'vz-'+cls);
  const line=(id)=>sh(id,'vz-link vz-'+id,' data-pptx-shape="line"');
  let body='',decor='';
  if(lead) {
    const copy='<div class="vz-text">'+h+t('body','vz-sub',s.body,4)+'</div>';
    const figure='<div class="vz-hero">'+t('value','vz-num',s.value,1)+t('caption','vz-caption',s.caption,2)+'</div>';
    body=copy+figure;
    decor=mark('lead-rule','lead-rule');
  } else if(s.kind==='table'){
    const rows=s.compare ? compareRows(s.rows,brief.lang) : s.rows;
    if(name==='paired-bars'){
      body=rows.slice(1).map((row,j)=>{
        const values=pair(row), key='bar'+j+'-';
        const bars=values.map((v,k)=>{
          const width=v*100/Math.max(...values);
          return '<div class="vz-measure">'+t(key+k+'-name','vz-side',rows[0][k+1],1)+
            '<div class="vz-track">'+sh(key+k,'vz-bar',' style="width:'+width+'%"')+'</div>'+
            t(key+k+'-value','vz-amount',row[k+1],1)+'</div>';
        }).join('');
        return '<div class="vz-series">'+t(key+'topic','vz-metric',row[0],1)+bars+
          mark(key+'bottom','thin')+'<div class="vz-delta">'+t(key+'label','vz-side',rows[0][3],1)+t(key+'change','vz-change',row[3],1)+'</div></div>';
      }).join('');
    } else {
      const cols=rows[0].length, first=cols===2?40:cols===3?36:28;
      const widths=s.compare?[29,19,19,33]:rows[0].map((_,k)=>k?(100-first)/(cols-1):first);
      const row=(cells,tag)=>'<tr>'+cells.map(x=>'<'+tag+'>'+escape(x)+'</'+tag+'>').join('')+'</tr>';
      body='<table class="vz-table" '+attrs('table','table')+' data-rows="'+rows.length+'" data-pptx-table-mode="native" data-pptx-preview-native="true"><colgroup>'+
        widths.map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup><thead>'+row(rows[0],'th')+
        '</thead><tbody>'+rows.slice(1).map(r=>row(r,'td')).join('')+'</tbody></table>';
    }
  } else {
    body=s.items.map(([a,b,c],k)=>{
      const id='item-'+(k+1)+'-';
      let content='';
      if(s.kind==='architecture') {
        const impact = sun && k===0 && /[0-9].*(?:증가|감소|단축|절감|증설|하락|상승|increase|decrease|reduction)/i.test(b);
        content=t(id+'topic','vz-h',a,2)+t(id+'detail',impact ? 'vz-d vz-impact' : 'vz-d',b,2);
      } else if(s.kind==='actions') {
        content=(name==='decision-pair' && k<2 ? '' : mark(id+'line','thin'))+t(id+'topic','vz-h',a,2)+t(id+'detail','vz-d',b,2);
      } else if(s.kind==='metrics'){
        content=mark(id+'line','thin')+t(id+'label','vz-h',a,2)+t(id+'value','vz-amount',b,1)+t(id+'detail','vz-d',c,3);
      } else {
        content=t(id+'period','vz-period',a,2)+mark(id+'line','thin')+t(id+'action','vz-h',b,2)+t(id+'detail','vz-d',c,3);
      }
      return '<div class="vz-entry">'+content+'</div>';
    }).join('');
    if(s.kind==='architecture') body+=['stem','span','arm-a','arm-b'].map(line).join('');
    if(name==='decision-pair') decor=mark('choice','choice');
    if(decision) decor=mark('decision','decision-fill');
    if(name==='horizontal-fork' && !sun) {
      body+=['join','exit-a','exit-b'].map(id=>sh(id,'vz-port vz-'+id,' data-pptx-shape="ellipse"')).join('');
    }
  }
  if(!sun) decor+=mark('footline','footline');
  return '<section class="slide viz '+(sun?'sun':'ink'+(paper?' vz-paper':''))+' vz-'+name+(lead?' vz-front':'')+cls+'" data-size="'+n+
    '" data-layout="'+name+'" data-pptx-slide aria-label="'+escape(s.title)+'">'+decor+
    '<header>'+t('label','vz-label',s.label,1)+(lead?'':h)+'</header>'+
    '<main style="--n:'+n+'">'+body+'</main>'+
    (lead?'':'<aside>'+mark('note-mark','note-mark')+t('note','vz-note',s.note,2)+'</aside>')+
    '<footer>'+t('source','source-note',source,1)+t('page','page-num',folio,1)+'</footer></section>';
}
