// Original technical spot illustrations. All drawing coordinates and paint IDs are internal.
const ink='INK', side='SIDE', face='FACE', paper='PAPER', accent='ACCENT', glow='GLOW', muted='MUTED';
const metal='url(#sys-metal)', neon='url(#sys-neon)', steel='url(#sys-steel)';
const paints=[
  ['metal',paper,face,muted], ['neon',glow,accent,accent], ['steel',side,ink,ink]
].map(([id,start,middle,end])=>`<linearGradient id="sys-${id}" x2="50%" y2="100%"><stop stop-color="${start}"/><stop offset=".66" stop-color="${middle}"/><stop offset="1" stop-color="${end}"/></linearGradient>`).join('');
const many=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
const group=(transform,content)=>`<g transform="${transform}">${content}</g>`;
const at=(x,y,content)=>group(`translate(${x} ${y})`,content);
const turn=(a,content,x=400,y=400)=>group(`rotate(${a} ${x} ${y})`,content);
const path=(d,fill,stroke='none',weight=0)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${weight}"/>`;
const line=(d,stroke,weight)=>path(d,'none',stroke,weight);
const rect=(x,y,width,height,rx,fill)=>`<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" fill="${fill}"/>`;
const oval=(x,y,rx,ry,fill)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const disk=(x,y,r,fill)=>oval(x,y,r,r,fill);
const ring=(x,y,r,stroke,weight)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${stroke}" stroke-width="${weight}"/>`;
const stud=(x,y)=>disk(x,y,9,ink)+disk(x-1,y-2,6,muted)+line(`M${x-2} ${y}l3 -4`,ink,2);
const solid=(d,fill,edge=side,drop=15)=>at(0,drop,path(d,edge,ink,5))+path(d,fill,ink,5);
const cube=(x,y,w)=>at(x,y,group(`scale(${w/60})`,path('M-60 -32L0 0V67L-60 35Z',accent,ink,3)+
  path('M0 0L60 -32V35L0 67Z',side,ink,3)+path('M0 -64L60 -32L0 0L-60 -32Z',glow,ink,3)));

function neural(){
  const hemisphere='M-14 255V-220C-17 -311 -133 -329 -157 -247C-205 -250 -250 -207 -239 -155C-308 -131 -319 -57 -286 -24C-341 24 -288 118 -253 119C-263 193 -219 219 -176 212C-163 294 -29 319 -14 255Z';
  const veins=['M-157 -247Q-138 -195 -95 -213Q-65 -224 -72 -249','M-239 -155Q-190 -159 -186 -99Q-177 -36 -119 -72Q-63 -95 -87 -141Q-101 -172 -136 -147','M-286 -24Q-232 -43 -219 13Q-214 58 -253 69','M-119 -72Q-157 -19 -117 14Q-54 51 -48 -7','M-176 212Q-207 156 -169 126Q-114 90 -164 43','M-168 126Q-76 105 -83 199'];
  const traces=[[-99,-236,-177],[-178,-170,-117],[-245,-91,-54],[-161,-49,6],[-247,43,78],[-193,135,135],[-107,217,193]];
  return at(400,406,solid(hemisphere,metal)+veins.map(d=>line(d,side,13)).join('')+
    group('scale(-1 1)',solid(hemisphere,neon)+traces.map(([x,y,a])=>
      line(`M-14 ${a}H${x+Math.abs(y-a)+28}L${x+28} ${y}H${x}`,ink,9)+disk(x,y,19,ink)+disk(x,y,10,paper)).join(''))+
    many(4,i=>rect(-38,-96+i*63,76,22,10,ink)+rect(-24,-92+i*63,48,7,3,muted)));
}

function agent(){
  const orbit=oval(400,400,328,138,ink);
  const band=()=>`<ellipse cx="400" cy="400" rx="326" ry="144" fill="none" stroke="${muted}" stroke-width="8"/>`;
  const burst='M400 169C432 341 459 365 624 400C461 429 435 468 400 631C365 467 344 436 176 400C341 365 367 334 400 169Z';
  return turn(44,orbit+band())+turn(-44,orbit+band())+
    disk(400,404,222,steel)+ring(400,400,209,side,4)+solid(burst,neon,side,12)+
    path('M400 200Q370 374 212 400L400 400Z M400 600Q429 431 589 400L400 400Z',glow)+
    [-44,44].map(a=>turn(a,line('M74 400A326 144 0 0 0 726 400',muted,9))).join('')+
    cube(631,174,50)+cube(173,174,35)+cube(170,623,53)+cube(630,623,38);
}

function speech(){
  const wave=[38,109,67,159,90,57,84];
  const half=wave.map((h,i)=>rect(66+i*21,400-h,11,h*2,6,i%3?muted:accent)).join('');
  return half+group('translate(800 0) scale(-1 1)',half)+
    rect(373,494,54,184,10,steel)+rect(379,551,11,116,4,muted)+
    oval(400,687,144,34,ink)+oval(400,672,144,32,metal)+oval(400,670,68,16,side)+
    line('M245 294V397A155 155 0 0 0 555 397V294',ink,33)+
    line('M245 294V397A155 155 0 0 0 555 397V294',muted,22)+
    rect(283,80,234,427,117,ink)+rect(289,85,219,410,111,neon)+
    rect(318,115,161,347,76,steel)+
    many(10,i=>rect(298,148+i*28,201,10,5,i<5?glow:accent))+
    rect(382,109,33,358,15,accent)+rect(387,109,10,348,5,glow)+
    [246,554].map(x=>disk(x,326,35,ink)+disk(x,326,27,metal)+stud(x,326)).join('');
}

function embeddings(){
  const plane='M-314 0L0 -146L314 0L0 146Z';
  const sheet=(i)=>at(400,560-i*170,solid(plane,[steel,metal,neon][i],side,18)+
    group('matrix(1 .465 -1 .465 0 0)',many(8,x=>many(8,y=>
      disk((x-3.5)*35,(y-3.5)*35,((x+2*y+i)%4===0||x===i+3&&y<4)?14:5,
        i===0?(x%2===0?glow:face):i===1?side:(y<4?ink:paper))))));
  return sheet(0)+sheet(1)+sheet(2)+many(3,i=>
    line(`M${128+i*29} ${255+i*14}v340`,i===0?glow:accent,7)+
    many(3,j=>disk(128+i*29,255+i*14+j*170,8,ink)))+
    line('M661 257V603',muted,6)+many(3,i=>disk(661,257+i*173,12,accent));
}

function robot(){
  const pin=(x,y,r)=>disk(x,y,r,ink)+disk(x,y-3,r-7,metal)+disk(x,y-3,r*.64,steel)+
    disk(x,y-3,r*.36,accent)+stud(x,y-3);
  return oval(260,661,184,49,ink)+rect(77,596,366,68,13,steel)+oval(260,601,183,48,metal)+
    rect(150,536,220,59,5,side)+oval(260,594,110,36,side)+oval(260,542,110,36,steel)+
    line('M174 493Q30 272 264 168L516 242',ink,26)+line('M174 493Q30 272 264 168L516 242',muted,7)+
    solid('M188 539L230 172Q243 104 323 120L369 155L330 551Z',neon)+
    line('M231 444L266 227',glow,16)+line('M146 507H247L261 580H162Z',side,13)+
    solid('M278 243L316 92L632 240L590 352Z',metal,side,21)+
    line('M386 207L536 275',side,31)+line('M395 205L541 271',ink,16)+
    rect(554,289,96,130,20,steel)+rect(542,373,122,57,12,neon)+
    line('M573 425L517 474V559L539 578M637 425L693 474V559L671 578',ink,35)+
    line('M573 425L517 474V559L539 578M637 425L693 474V559L671 578',muted,23)+
    pin(260,491,104)+pin(298,176,91)+pin(602,287,66)+cube(605,590,78);
}

function gpu(){
  const fan=x=>at(x,374,disk(0,0,132,ink)+ring(0,0,127,muted,3)+
    many(12,i=>turn(i*30,path('M-6 -31Q-56 -44 -39 -108Q-23 -119 4 -117Q-23 -71 13 -38Z',metal),0,0))+
    disk(0,0,48,steel)+ring(0,0,48,accent,5)+disk(0,0,23,side)+stud(0,0));
  return group('translate(59 16) scale(.935)',turn(-24,rect(87,184,43,413,10,side)+rect(71,184,47,35,3,muted)+
    rect(180,511,391,88,2,ink)+many(19,i=>rect(194+i*19,561,14,34,1,accent))+
    solid('M114 208H637L703 268V483L655 538H114Z',steel,muted,31)+
    many(21,i=>line(`M${148+i*24} 542v25`,ink,9))+
    solid('M114 208H642L703 265V304L633 244H447L416 319L355 244H114Z',neon,ink,8)+
    path('M115 539V493H330L397 437L450 493H689L655 539Z',side)+
    fan(266)+fan(552)+stud(141,233)+stud(653,505)+stud(141,512)+stud(399,395)));
}

function search(){
  const file=(angle,fill)=>turn(angle,rect(136,156,389,483,34,ink)+rect(136,143,389,483,34,fill),330,377);
  return file(-12,side)+file(4,neon)+file(12,metal)+
    turn(12,many(9,i=>rect(185,202+i*44,[181,256,195][i%3],13,6,muted)),330,377)+
    turn(-42,rect(381,458,58,270,18,side)+rect(365,552,88,260,39,ink)+
    rect(369,566,77,235,36,steel)+rect(380,575,13,178,6,muted)+rect(359,540,95,35,6,neon)+
    disk(400,331,200,ink)+disk(400,311,197,neon)+disk(400,311,174,steel)+disk(400,311,154,side)+
    line('M267 284Q280 209 357 187',muted,11)+line('M510 384L518 370',muted,11)+
    turn(42,many(3,i=>rect(303,244+53*i,i===2?114:192,24,9,i===1?accent:paper)),400,311));
}

function pipeline(){
  const flow='M161 266V223A62 62 0 0 1 224 161H335A65 65 0 0 1 400 226V571A65 65 0 0 0 465 636H573A66 66 0 0 0 639 570V519';
  const collar=(x,y,angle)=>at(x,y,turn(angle,rect(-94,-25,188,50,11,ink)+rect(-89,-22,178,35,8,metal)+
    rect(-66,-22,20,35,1,paper)+rect(60,-22,20,35,1,side),0,0));
  return at(0,21,line(flow,ink,167))+line(flow,ink,162)+line(flow,side,154)+line(flow,muted,108)+line(flow,metal,94)+
    at(-15,-15,line(flow,paper,14))+collar(161,257,0)+collar(639,538,0)+
    collar(400,263,0)+collar(400,517,0)+rect(327,274,146,213,7,steel)+
    many(3,i=>path(`M350 ${319+i*62}l50 23 50 -23v28l-50 24 -50 -24Z`,i===0?glow:accent))+
    cube(161,368,68)+cube(161,517,48)+cube(639,384,71)+cube(639,225,43);
}

function streaming(){
  const signal=(r,color,w)=>[1,-1].map(s=>line(`M${400+s*r*.78} ${307-r*.63}a${r} ${r} 0 0 ${s===1?1:0} 0 ${r*1.26}`,color,w)).join('');
  const mast='M280 673L400 292L520 673M310 600L460 503L358 430L429 395M490 600L340 503L442 430L371 395';
  return oval(400,665,239,63,ink)+oval(400,650,239,63,metal)+oval(400,650,196,46,side)+oval(400,644,164,35,steel)+
    signal(309,side,20)+signal(244,muted,27)+signal(178,face,32)+signal(113,accent,40)+
    line(mast,ink,27)+line(mast,metal,14)+line('M400 311V642',accent,13)+
    disk(400,307,65,ink)+disk(400,307,56,neon)+disk(386,292,16,paper);
}

function monitoring(){
  return at(400,395,disk(0,22,315,ink)+disk(0,0,315,metal)+disk(0,0,294,side)+disk(0,0,277,steel)+
    many(4,i=>ring(0,0,64+i*61,side,3))+many(60,i=>turn(i*6,line(i%5?'M0 -270v7':'M0 -270v22',muted,i%5?2:5),0,0))+
    line('M0 -246V246M-246 0H246',side,3)+
    many(15,i=>turn(i*5-25,`<g opacity="${(i+1)/20}">${path('M0 0V-248L24 -247Z',accent)}</g>`,0,0))+
    line('M0 0L191 -159',glow,8)+disk(0,0,15,glow)+
    [[113,-145],[-96,-84],[-35,173],[172,61]].map(([x,y])=>disk(x,y,10,accent)+ring(x,y,21,glow,3)).join('')+
    many(8,i=>turn(i*45,stud(0,-304),0,0)));
}

function automation(){
  const wheel=(x,y,k,n,fill,angle)=>at(x,y,group(`scale(${k}) rotate(${angle})`,[ink,fill].map((material,j)=>at(0,j===0?20:0,
    disk(0,0,179,material)+many(n,i=>turn(i*360/n,path('M-28 -167L-21 -220H21L28 -167Z',material),0,0)))).join('')+
    ring(0,0,149,side,4)+disk(0,0,119,ink)+disk(0,10,103,side)+
    many(6,i=>turn(i*60,rect(-19,-138,38,146,12,fill),0,0))+disk(0,0,72,fill)+disk(0,0,44,steel)+
    ring(0,0,46,paper,3)+disk(0,6,32,ink)));
  return many(3,i=>line(`M${93+i*39} 370V${252+i*37}L${239+i*39} ${100+i*37}H386`,muted,6)+
    disk(386,100+i*37,11,accent)+line(`M${565+i*53} 573v87`,muted,7)+disk(565+i*53,660,13,accent))+
    wheel(575,245,.72,10,metal,-9)+wheel(311,499,1,13,neon,-2);
}

function deployment(){
  const fin='M337 384Q223 441 237 584L332 525Z';
  const plume='M343 551Q310 642 400 804Q484 650 457 551Z';
  return at(23,-3,turn(39,[-1,1].map(s=>many(4,i=>line(`M${400+s*(202+24*i)} ${234+i*50}v${89+i*37}`,i===0?accent:muted,6))).join('')+
    path(plume,neon)+group('translate(200 279) scale(.5)',path(plume,paper))+
    solid(fin,neon)+group('translate(800 0) scale(-1 1)',solid(fin,neon))+
    rect(314,478,172,92,13,steel)+many(7,i=>rect(328+i*22,508,8,52,3,side))+
    solid('M324 492Q220 212 400 15Q580 212 476 492Z',metal)+
    path('M311 165Q338 85 400 15Q464 88 489 165Q401 144 311 165Z',neon,ink,4)+
    disk(400,283,75,steel)+disk(400,283,60,side)+disk(400,279,48,ink)+line('M370 282Q372 257 397 251',face,9)+
    rect(302,451,196,37,9,neon)+many(5,i=>stud(336+i*32,470))));
}

function alerting(){
  const bell='M159 511C294 421 133 213 400 184C665 213 507 421 641 511L657 561H143Z';
  const sound='M195 140Q63 235 80 405M201 207Q127 278 138 377';
  return at(0,18,line(sound,accent,22)+group('translate(800 0) scale(-1 1)',line(sound,muted,22))+
    turn(-17,ring(400,161,59,ink,42)+ring(400,161,59,metal,29)+solid(bell,neon)+
    line('M243 487C306 424 245 275 357 235',glow,29)+
    line('M225 436Q375 403 575 436',ink,8)+line('M217 455Q375 421 583 455',ink,5)+
    oval(400,561,266,89,ink)+oval(400,550,266,89,metal)+oval(400,550,237,68,steel)+
    turn(14,line('M400 506V594',muted,27)+disk(400,597,73,ink)+disk(398,590,66,neon)+disk(378,570,15,paper),400,492)));
}

function audit(){
  return turn(-11,rect(159,119,425,555,32,ink)+rect(159,106,425,555,32,side)+rect(185,142,373,486,15,metal)+
    rect(268,103,208,83,10,steel)+disk(372,122,54,ink)+disk(372,122,21,muted)+rect(283,153,180,12,6,accent)+
    many(3,i=>at(232,i*122+238,rect(0,0,65,65,10,ink)+line('M13 30L29 48L59 11',accent,11)+
      rect(97,8,179,14,7,side)+rect(97,43,i%2?92:133,10,5,muted))))+
    turn(28,rect(486,140,106,418,17,ink)+rect(491,149,96,398,15,neon)+
    rect(491,231,96,23,2,muted)+rect(491,207,96,13,2,side)+rect(514,261,15,286,3,glow)+
    path('M490 546L539 676L589 546Z',paper,ink,5)+path('M518 620L539 676L560 620Z',ink),539,413);
}

function recovery(){
  const drum=rect(217,260,366,239,5,steel)+oval(400,500,183,62,steel)+
    many(3,i=>at(0,118*i,rect(217,265,366,66,3,side)+oval(400,323,183,59,side)+oval(400,264,183,59,metal)+
      oval(400,264,145,41,steel)+oval(400,264,114,28,muted)+disk(259,333,8,accent)+disk(289,341,8,paper)));
  return drum+many(2,i=>turn(i*180+9,line('M106 445A300 300 0 0 1 621 201',ink,51)+
    line('M106 445A300 300 0 0 1 621 201',accent,36)+
    path('M498 236L692 279L632 103Z',neon,ink,4)));
}

function logs(){
  const page='M254 95H597Q536 95 536 167C536 290 665 408 535 570H195C325 408 196 290 196 167Q196 95 254 95Z';
  return at(16,5,path('M592 98Q668 99 649 220H479V96Z',muted,ink,6)+solid(page,metal)+
    [206,209,218,231,245,255,260,257,247].map((x,i)=>at(x,160+i*41,
      disk(13,0,7,ink)+disk(301,0,7,ink)+rect(43,-8,37,16,4,i%3?accent:side)+
      rect(98,-5,[117,161,87,133][i%4],10,5,side))).join('')+
    path('M93 514H440C421 603 541 650 564 523L521 670H173Q83 666 93 514Z',side,ink,5)+
    path('M102 517H439Q403 650 525 666H182Q89 665 102 517Z',neon,ink,4)+
    line('M165 553H373M173 584H347M196 615H387',ink,10));
}


const scenes={neural,agent,speech,embeddings,robot,gpu,search,pipeline,streaming,monitoring,automation,deployment,alerting,audit,recovery,logs};
export function systems(key){
  if(!Object.hasOwn(scenes,key)) return;
  return `<defs>${paints}</defs><g stroke-linejoin="round" stroke-linecap="round">${scenes[key]()}</g>`;
}
