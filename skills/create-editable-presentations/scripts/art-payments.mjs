// The palette is assigned after composition. Geometry is local and never includes brief text.
const ink='INK', side='SIDE', face='FACE', paper='PAPER', accent='ACCENT', glow='GLOW', muted='MUTED';
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const group=(transform,body,opacity=1)=>`<g transform="${transform}" opacity="${opacity}">${body}</g>`;
const move=(x,y,body,angle=0,scale=1)=>group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`,body);
const fade=(opacity,body)=>`<g opacity="${opacity}">${body}</g>`;
const area=(fill,d)=>`<path fill="${fill}" d="${d}"/>`;
const line=(stroke,width,d)=>`<path stroke="${stroke}" stroke-width="${width}" d="${d}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const rect=(fill,x,y,w,h,r=0)=>`<rect fill="${fill}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const dot=(fill,cx,cy,rx,ry=rx)=>`<ellipse fill="${fill}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`;
const gleam=(x,y,s=1)=>move(x,y,area(paper,'M0 -42 Q4 -5 33 0 Q4 5 0 42 Q-4 5 -33 0 Q-4 -5 0 -42'),0,s);
const shadow=(x,y,w)=>fade(.22,dot(ink,x,y,w,w*.105));
const check=(x,y,s)=>move(x,y,dot(ink,0,7,65)+dot(accent,0,0,65)+line(ink,14,'M-29 1 l19 20 39 -43'),0,s);
const chip=rect(ink,0,0,94,74,13)+rect(glow,3,3,88,68,11)+line(ink,3,'M26 1 v18 h42 v36 h-42 v-36 M68 1 v18 M26 54 v19 M68 54 v19 M1 25 h24 M1 49 h24 M69 25 h24 M69 49 h24');
function card(color) {
  return rect(side,-275,-154,550,330,29)+rect(paper,-275,-168,550,330,29)+rect(color,-275,-164,550,326,29)+
    fade(.55,repeat(21,i=>move(133,0,`<ellipse cy="12" rx="${61+i*3}" ry="52" fill="none" stroke="INK" stroke-width="1.65"/>`,i*8)))+
    move(-224,-65,chip)+line(ink,12,'M-223 78 h49 M-149 78 h52 M-72 78 h44')+line(side,7,'M-224 111 h94');
}
function payment() {
  return shadow(408,701,270)+move(376,306,rect(side,-262,-148,524,313,28)+rect(face,-262,-159,524,313,28)+
    rect(ink,-262,-104,524,62)+rect(paper,-217,-16,320,39,5),-19)+
    move(420,460,card(accent),9)+gleam(226,236,.8)+gleam(634,593);
}
function bill() {
  return rect(side,-254,-120,508,253,10)+rect(face,-254,-124,508,244,10)+rect(side,-226,-98,452,192,4)+
    rect(paper,-220,-92,440,180,4)+repeat(4,i=>dot(side,i%2?216:-216,i<2?-90:86,26))+
    repeat(2,i=>dot(muted,i?140:-140,0,22)+dot(face,i?140:-140,0,12))+dot(side,0,0,86)+dot(accent,0,0,67)+
    repeat(15,i=>move(0,0,`<ellipse rx="26" ry="54" fill="none" stroke="INK" stroke-width="1.6"/>`,12*i));
}
function wallet() {
  return shadow(403,681,260)+move(395,417,
    rect(ink,-283,-160,554,363,43)+rect(side,-283,-171,554,363,43)+
    move(-37,-112,bill(),-16,.84)+move(37,-104,bill(),5,.88)+
    rect(ink,-283,-98,563,344,42)+rect(accent,-283,-112,563,344,42)+
    `<rect x="-263" y="-91" width="522" height="302" rx="29" fill="none" stroke="INK" stroke-dasharray="8 8" stroke-width="3"/>`+
    fade(.24,area(glow,'M-232 200 L-30 -80 H192 L-16 200 Z'))+
    rect(ink,55,-4,244,140,46)+rect(side,55,-15,244,140,46)+
    dot(ink,134,58,45)+dot(glow,134,52,42)+dot(accent,134,52,32)+gleam(153,30,.55),-6);
}
function terminal() {
  return shadow(412,690,247)+move(356,388,
    rect(ink,-190,-225,380,521,52)+rect(muted,-190,-248,380,515,44)+rect(face,-190,-259,380,515,44)+
    rect(ink,-160,-223,320,201,20)+dot(accent,-65,-123,13)+
    repeat(3,i=>line(accent,13,`M${-27+i*36} ${-147-i*18} q${19+i*14} ${24+i*18} 0 ${48+i*36}`))+
    repeat(12,i=>move(-150+(i%3)*102,7+Math.floor(i/3)*49,rect(muted,0,5,89,35,9)+rect(i===11?accent:side,0,0,89,35,9)))+
    rect(ink,-140,214,280,19,9),-14)+move(555,517,card(accent),20,.51)+gleam(565,207,.8);
}
function stack(x,y,s,count,light=false) {
  return move(x,y,repeat(count,i=>move(0,-i*25,
    dot(ink,0,6,99,34)+rect(light?side:accent,-98,-25,196,26)+dot(light?side:accent,0,0,98,34)+
    fade(.35,repeat(11,j=>line(ink,4,`M${j*17-85} ${Math.round(34*Math.sqrt(1-((j-5)*.17)**2))-18} v13`)))+
    dot(ink,0,-23,99,34)+dot(light?paper:glow,0,-26,98,33)+dot(light?muted:accent,0,-26,77,24))),0,s);
}
function coin(x,y,r,tilt=0) {
  return move(x,y, dot(ink,10,12,103)+dot(accent,9,9,101)+dot(glow,0,0,102)+
    dot(ink,0,0,83)+dot(accent,0,0,79)+area(ink,'M0 -52 L40 0 0 52 -40 0Z')+
    area(glow,'M0 -36 L27 0 0 36 -27 0Z')+gleam(-62,-74,.68),tilt,r/100);
}
function transfer() {
  const arrow=area(accent,'M-256 -82 Q-153 -331 112 -257 L92 -314 229 -211 59 -182 92 -215 Q-104 -279 -256 -82Z');
  return move(400,400,arrow+move(0,0,arrow,180),-4)+stack(188,519,1.14,4,true)+stack(610,433,1.16,6)+
    move(386,364,line(muted,6,'M-60 -77 h-52 M-84 -48 h-67 M-87 -17 h-32')+coin(0,0,65,15),-16);
}
const lines=(n,step=46)=>repeat(n,i=>move(0,i*step,rect(i?muted:ink,0,0,115+(i%3)*36,12,5)+rect(i?side:ink,237,0,61,12,5)));
function receipt() {
  const cut=repeat(12,()=> 'l-16 -17 -16 17 ');
  return shadow(403,710,250)+move(378,399,
    rect(side,-203,-275,461,126,63)+dot(ink,196,-213,48)+dot(muted,196,-213,17)+
    area(face,`M194 -275 Q141 -272 141 -210 V277 ${cut}V-213 Q-243 -275 -184 -275Z`)+
    move(-201,-182,lines(7,43))+line(side,3,'M-201 127 H94')+rect(ink,-201,162,117,21,5)+
    rect(accent,12,157,82,25,4)+fade(.12,area(side,'M-243 -201 Q-239 -279 -173 -275 H194 Q130 -257 141 -191Z')),-10)+
    check(551,558,1.72)+gleam(626,470,.86);
}
function settlement(){
  const pan=line(muted,6,'M-121 0 L0 -223 121 0')+area(side,'M-126 0 Q0 180 126 0Z')+rect(glow,-129,-8,258,14,6);
  return shadow(400,694,233)+rect(muted,372,168,56,472,22)+rect(face,377,160,26,470,13)+
    area(side,'M341 608 H459 L530 655 H270Z')+rect(accent,230,651,340,24,10)+
    line(accent,24,'M184 225 L400 165 616 225')+
    repeat(3,i=>dot(ink,400+(i-1)*216,i===1?165:225,i===1?48:25)+dot(glow,400+(i-1)*216,i===1?165:225,i===1?29:13))+
    move(184,439,pan,0,.958)+move(616,439,pan,0,.958)+stack(185,418,.76,4)+stack(615,418,.76,4,true)+gleam(442,123,.9);
}
function currency(){
  return shadow(394,668,260)+move(366,398,repeat(6,i=>rect(i%2?side:muted,-254,-62-i*11,508,256,10))+
    bill()+rect(accent,-126,-128,98,318,5)+rect(glow,-126,121,98,10)+rect(side,-113,-107,4,206),-18,1.06)+
    coin(569,520,128,11)+gleam(651,277)+gleam(606,230,.52);
}
function savings(){
  const body=area(accent,'M154 426 C145 271 327 216 483 258 Q526 194 608 215 L585 302 Q624 327 633 381 L694 391 V510 L627 515 Q605 554 559 577 L545 653 H461 L449 608 H316 L294 653 H207 L215 559 Q154 512 154 426Z');
  return shadow(395,676,246)+line(accent,15,'M177 384 C91 410 88 311 130 328 S83 433 73 309')+
    move(3,14,body)+body+fade(.19,area(ink,'M159 466 Q333 659 626 486 L694 479 V522 H630 Q602 556 559 591 L545 667 H461 L449 622 H316 L294 667 H207 L215 573 Q165 518 159 466Z'))+
    area(glow,'M218 372 Q238 268 431 276 Q295 314 218 372 M500 280 Q537 235 581 237 L561 307Z')+
    rect(glow,618,383,77,125,25)+rect(ink,662,422,12,47,6)+dot(ink,547,377,16)+
    line(ink,14,'M292 297 Q369 271 435 291')+coin(357,184,90,-12)+gleam(462,159,.75);
}
function investment(){
  return shadow(399,693,280)+repeat(4,i=>move(91+i*140,591-i*94,
    area(i===3?accent:face,'M0 0 L61 -37 181 -37 120 0Z')+
    area(i===3?glow:muted,`M0 0 H120 V${72+94*i} H0Z`)+
    area(i===3?accent:side,`M120 0 l61 -37 v${72+94*i} l-61 37Z`)))+
    line(accent,23,'M99 444 L222 288 305 348 445 148')+
    area(accent,'M373 138 L494 83 486 218Z')+coin(602,175,79,17);
}
function insurance(){
  return shadow(401,679,251)+repeat(12,i=>line(muted,6,`M${110+i%3*52+(i%6>2?477:0)} ${411+i%3*33+(i>5?120:0)} l-22 43`))+
    rect(side,382,104,36,497,17)+
    area(accent,'M76 375 C122 47 682 47 724 375 Q664 323 586 375 Q495 321 400 375 Q300 323 214 375 Q142 326 76 375Z')+
    area(glow,'M400 129 Q242 160 214 375 Q300 323 400 375 Z M400 129 Q578 173 586 375 Q664 323 724 375 Q667 136 400 129')+
    area(side,'M248 497 L400 378 554 497 V648 H248Z')+area(face,'M248 497 L400 378 467 430 V648 H248Z')+
    line(ink,21,'M213 523 L400 370 585 523')+line(accent,15,'M213 519 L400 366 585 519')+
    rect(ink,282,551,57,97,5)+rect(muted,365,510,66,63)+line(face,6,'M398 510 v63 M366 542 h65')+gleam(352,237);
}
function fraud(){
  return shadow(432,683,265)+move(322,344,rect(muted,-199,-214,398,451,19)+rect(face,-199,-224,398,450,19)+
    rect(accent,-164,-186,70,64,11)+move(-160,-66,lines(5)),-13)+
    line(side,76,'M502 471 L665 645')+line(muted,13,'M555 498 L673 625')+
    dot(ink,417,391,201)+dot(accent,417,381,199)+dot(ink,417,381,173)+dot(side,417,381,155)+
    area(ink,'M278 337 Q318 303 417 342 Q514 303 556 337 L510 437 Q469 471 417 414 Q364 471 323 437Z')+
    area(glow,'M330 356 Q370 352 393 384 Q352 403 330 356 M504 356 Q465 352 442 384 Q482 403 504 356')+
    line(paper,8,'M308 297 Q343 247 402 244')+gleam(555,237,.94);
}
function lock(){
  const ring='M248 385 V266 A150 150 0 0 1 548 266 V385';
  return shadow(402,696,259)+line(side,91,ring)+line(face,60,ring)+line(muted,18,ring)+
    line(paper,13,'M222 287 V268 A175 175 0 0 1 378 92')+
    rect(side,177,346,482,317,44)+rect(glow,150,319,480,322,42)+rect(accent,150,328,480,321,42)+
    area(glow,'M185 623 L354 349 H489 L320 623Z')+dot(glow,387,477,101)+dot(ink,387,477,94)+
    dot(side,387,477,85)+dot(ink,387,456,42)+area(ink,'M368 468 H408 L422 540 H354Z')+
    dot(accent,387,452,33)+area(accent,'M377 471 H397 L409 531 H365Z')+
    repeat(3,i=>line(side,7,`M${541+i*21} 559 v41`))+gleam(275,135,1.35);
}
function fingerprint(){
  const corner=line(accent,14,'M-286 -168 V-253 Q-286 -286 -253 -286 H-171');
  return move(400,400,rect(side,-251,-251,502,515,65)+rect(ink,-251,-251,502,502,65)+
    repeat(4,i=>move(0,0,corner,90*i))+
    repeat(7,i=>{
      const r=31+i*23;
      return line(face,11,`M${-r-37+i*5} ${126-i*14} Q${-r} ${94-i*10} ${-r} -20 A${r} ${r} 0 0 1 ${r} -20 Q${r} ${41+i*10} ${r+34-i*3} ${164-13*i}`);
    })+line(face,11,'M-114 119 Q-133 148 -153 154 M-85 141 l-30 36 M-90 184 Q-45 146 -30 104 M-50 197 Q3 127 0 -22 M-11 199 Q19 158 20 126 M27 194 L42 164 M61 197 L69 177 M98 184 Q151 169 176 134 M136 194 L170 178')+
    fade(.17,rect(accent,-226,-211,452,230,40))+rect(accent,-295,10,590,12,6)+rect(glow,-265,11,530,4,2)+
    dot(accent,-294,16,14)+dot(accent,294,16,14)+gleam(175,15),-6);
}
function vault(){
  const bar=area(accent,'M0 0 l12 -47 h79 l12 47Z')+area(glow,'M12 -47 l16 -11 h77 l-14 11Z')+area(muted,'M91 -47 l14 -11 11 45 -13 13Z');
  return shadow(394,676,306)+area(side,'M271 170 L384 111 H660 Q730 111 730 171 V532 L617 609Z')+
    rect(muted,203,145,453,488,36)+rect(ink,231,177,393,419,24)+rect(side,270,211,327,344,12)+area(ink,'M321 350 L596 301 V555 H321Z')+
    repeat(3,i=>move(333+40*i,532-48*i,repeat(3-i,j=>move(j*81,0,bar,0,.74))))+
    area(side,'M61 89 L330 158 V618 L61 677Z')+area(face,'M86 96 L318 154 V610 L86 659Z')+
    area(muted,'M108 142 L295 182 V583 L108 617Z')+dot(ink,198,378,80,124)+dot(side,189,373,75,122)+
    group('translate(183 372) scale(.64 1)',repeat(6,i=>move(0,0,line(ink,27,'M0 0 V-135')+line(accent,17,'M0 0 V-135'),60*i))+
      dot(ink,0,0,68)+dot(glow,0,0,53)+dot(accent,0,0,43))+
    repeat(2,i=>rect(ink,286,205+i*255,63,83,13)+rect(face,291,210+i*255,39,72,8))+gleam(513,310);
}
function keyArt(){
  const cut='M-149 -55 H311 V56 H275 V125 H211 V90 H176 V144 H104 V56 H-149Z';
  const key=dot(accent,-194,0,154)+area(accent,cut);
  return shadow(413,693,241)+move(403,389,move(-9,18,key)+key+
    line(glow,8,'M-331 18 A138 138 0 0 1 -72 -63 M-69 -44 H301')+
    dot(ink,-197,0,99)+dot(glow,-195,5,90)+dot(side,-195,12,74)+dot(ink,-195,6,72)+
    line(side,17,'M-22 -6 H271')+line(glow,7,'M-25 6 H272')+fade(.32,area(paper,'M-57 -53 H15 L65 56 H-7 Z')), -41,.918)+
    gleam(533,196,1.26)+gleam(587,136,.57)+gleam(223,361,.68);
}
function identity(){
  const badge=rect(side,-263,-154,526,361,24)+rect(face,-263,-165,526,359,24)+rect(ink,-65,-145,130,23,11)+
    rect(muted,-223,-82,178,220,24)+dot(face,-134,-1,46)+area(ink,'M-215 138 Q-212 61 -134 61 Q-53 61 -51 138Z M-179 -8 Q-170 -32 -159 -24 Q-104 -9 -90 -30 Q-108 -87 -166 -51 Q-186 -36 -179 -8Z')+
    rect(ink,1,-58,176,25,5)+repeat(3,i=>rect(muted,1,5+37*i,191-22*i,13,5))+
    rect(muted,-38,-266,76,148,20)+rect(ink,-25,-250,50,79,10)+dot(side,0,-141,10);
  return shadow(392,680,250)+line(side,54,'M145 99 L400 227 613 99')+line(accent,31,'M145 99 L400 227 613 99')+
    move(379,452,badge,6)+move(584,565,area(ink,'M-112 -77 L0 -126 112 -77 Q115 87 0 135 Q-115 87 -112 -77Z')+
      area(accent,'M-98 -66 L0 -110 98 -66 Q100 77 0 117 Q-100 77 -98 -66Z')+
      area(glow,'M0 -110 V117 Q-100 77 -98 -66Z')+line(ink,16,'M-43 -1 l30 31 57 -60'),-7)+gleam(642,471,.68);
}
const scenes={payment,wallet,terminal,transfer,receipt,settlement,currency,savings,investment,insurance,
  fraud,lock,fingerprint,vault,key:keyArt,identity};
export function payments(key) {
  if(Object.hasOwn(scenes,key)) return scenes[key]();
}
