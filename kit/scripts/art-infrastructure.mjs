// Original axonometric parts. The palette and 800 × 800 frame belong to the caller.
const repeat = (n, draw) => Array.from({length:n}, (_,i) => draw(i)).join('');
const group = (transform, content) => `<g transform="${transform}">${content}</g>`;
const rect = (x,y,w,h,color,r=0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
const dot = (x,y,r,color,ry=r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${color}"/>`;
const path = (d,stroke,w,fill='none') => `<path d="${d}" stroke="${stroke}" stroke-width="${w}" fill="${fill}"/>`;
const gradient = (id,colors) => `<linearGradient id="${id}">`+
  colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')+'</linearGradient>';
const silver='url(#metal)', gold='url(#brass)', steel='url(#titanium)';
const paints='<defs>'+gradient('metal',['MUTED','FACE','PAPER','FACE','MUTED','SIDE'])+
  gradient('brass',['ACCENT','GLOW','ACCENT'])+gradient('titanium',['INK','SIDE','INK'])+'</defs>';
const flat = (x,y,z,content) => group(`matrix(1 .5 -1 .5 ${x-y} ${(x+y)/2-z})`,content);
const front = (x,y,z,content) => group(`matrix(1 .5 0 1 ${x-y} ${(x+y)/2-z})`,content);
const side = (x,y,z,content) => group(`matrix(1 -.5 0 1 ${x-y} ${(x+y)/2-z})`,content);
const light=['PAPER','FACE','MUTED'], dark=['MUTED','SIDE','INK'], hot=['GLOW','ACCENT','ACCENT'];

// The local origin is the backmost floor corner. x, y run along the floor, z rises.
function block(x,y,z,w,d,h,[lid,face,edge]=light) {
  return front(x,y+d,z+h,rect(0,0,w,h,face))+side(x+w,y+d,z+h,rect(0,0,d,h,edge))+
    flat(x,y,z+h,rect(0,0,w,d,lid)+path(`M0 ${d}h${w}V0`,lid,1));
}
const scene=(y,content)=>group('translate(400 '+y+')',content);
const shadow=(x,y,w,d)=>flat(x,y,-15,`<g opacity=".23">${rect(0,0,w,d,"INK",10)}</g>`);
function blade(x,y,z,w,d,h,accent) {
  return block(x,y,z,w,d,h,accent?hot:dark)+front(x,y+d,z+h,
    rect(5,4,w-10,h-8,'INK',4)+rect(10,8,6,h-16,accent?'ACCENT':'MUTED',2)+
    repeat(3,i=>dot(w-18-i*11,h/2,3,i?'MUTED':'ACCENT'))+
    repeat(Math.floor((w-72)/8),i=>rect(26+8*i,9,4,h-18,'SIDE',2)));
}

function rack() {
  return group('translate(428 590)',shadow(-124,-123,246,260)+block(-116,-119,0,232,238,408,dark)+
    front(-116,119,408,rect(9,10,214,387,'INK')+rect(0,8,4,390,'FACE'))+
    side(116,119,408,rect(7,11,220,387,'SIDE')+rect(14,18,206,373,'INK')+
      rect(14,18,206,11,'ACCENT')+repeat(20,i=>rect(36+i*8,306,4,60,'SIDE',2)))+
    flat(-116,-119,408,rect(9,9,214,220,'FACE')+rect(19,19,194,200,'MUTED')+
      repeat(11,i=>rect(41+i*14,62,7,110,'SIDE',3)))+
    repeat(7,i=>blade(-102,119,18+i*54,204,i===2?87:3,50,i===2)));
}
function cylinder(y,r,h,body,lid) {
  return path(`M${-r} ${y}v${h}a${r} ${r/2} 0 0 0 ${2*r} 0v${-h}`,'none',0,body)+dot(0,y,r,lid,r/2);
}
const grooves=(r,n)=>repeat(n,i=>`<ellipse rx="${r-7*i}" ry="${(r-7*i)/2}" fill="none" stroke="SIDE" stroke-width="1.5"/>`);
function disks() {
  return scene(390,dot(0,200,262,'INK',130)+repeat(4,i=>group('translate(0 '+(130-i*95)+')',
    cylinder(0,264,22,i===2?'ACCENT':steel,i===2?gold:silver)+grooves(246,5)+grooves(140,3)+
    dot(0,0,97,'INK',48.5)+cylinder(-49,63,48,steel,'MUTED')+dot(0,-49,41,'INK',20))));
}
function cluster() {
  const unit=(x,y,n)=>shadow(x,y,127,127)+repeat(n,i=>blade(x,y,i*44,124,124,39,i===n-1));
  return scene(499,unit(-166,-166,5)+unit(45,-166,3)+unit(-166,45,3)+unit(45,45,2)+
    flat(0,0,99,path('M-100 -41V0H100V-51M-41 -100H0V45','ACCENT',7)+dot(0,0,20,'INK')+dot(0,0,13,'ACCENT')));
}
function backup() {
  const tape=rect(12,12,334,251,'INK',14)+rect(24,24,310,160,'SIDE',12)+
    rect(65,67,223,74,'INK',34)+repeat(2,i=>group('translate('+(103+150*i)+' 104)',
      dot(0,0,69,'INK')+dot(0,0,i?43:60,'ACCENT')+dot(0,0,34,'PAPER')+
      repeat(6,j=>group('rotate('+j*60+')',rect(-4,-29,8,13,'INK',2)))+dot(0,0,17,'INK')))+
    rect(29,198,300,47,'FACE',4)+rect(46,211,204,7,'MUTED')+rect(46,226,131,6,'MUTED')+rect(277,198,36,47,'ACCENT');
  return scene(485,shadow(-180,-139,360,278)+repeat(3,i=>block(-179,-138,i*59,358,276,54,i===1?dark:light)+
    front(-179,138,i*59+54,rect(15,8,328,38,'INK',4)+rect(24,16,44,22,'ACCENT')+
      repeat(17,j=>rect(210+j*7,16,3,22,'MUTED'))))+flat(-179,-138,172,tape));
}
function database() {
  return scene(402,dot(0,191,243,'INK',124)+repeat(3,i=>group('translate(0 '+(67-i*133)+')',
    cylinder(7,222,131,steel,'SIDE')+cylinder(0,239,113,i===1?gold:silver,'FACE')+
    dot(0,0,212,'PAPER',106)+dot(0,0,170,'MUTED',85)+dot(0,0,158,'FACE',79)+
    rect(-81,147,162,52,'INK',26)+repeat(4,j=>dot(-48+32*j,173,8,j?'FACE':'ACCENT')))));
}
function networkSwitch() {
  return group('translate(400 411) scale(.95)',shadow(-210,-153,423,251)+
    block(-208,-147,0,416,223,110,dark)+
    flat(-208,-147,110,rect(9,9,398,205,'FACE')+repeat(2,i=>repeat(15,j=>rect(29+i*185+j*11,36,6,80,'SIDE',3))))+
    front(-208,76,110,rect(6,5,404,100,'INK',6)+repeat(11,i=>group(`translate(${18+i*34} 18)`,
      repeat(2,j=>rect(0,33*j,28,25,'MUTED',2)+rect(3,33*j+4,22,17,'INK'))+
      rect(3,66,10,5,i%4?'ACCENT':'SIDE'))))+
    repeat(3,i=>block(-131+i*68,76,27,28,28,31,i===1?hot:light)+block(-125+i*68,104,33,16,16,18,dark))+
    flat(0,0,42,repeat(3,i=>path(`M${-117+i*68} 120v${70-i*28}q0 22 22 22h${211-i*20}q22 0 22 22v${120+25*i}`,
      i===1?'ACCENT':'MUTED',13))));
}
function gateway() {
  const frame=(y,hue)=>block(-161,y,0,44,48,410,hue)+block(117,y,0,44,48,410,hue)+
    block(-161,y,410,322,48,50,hue);
  return group('translate(400 583) scale(.86)',shadow(-168,-154,336,308)+
    flat(0,0,4,path('M0 -140V282','ACCENT',12)+path('M-38 248L0 291L38 248','ACCENT',14))+
    frame(-126,dark)+frame(-20,light)+frame(83,hot)+
    front(-161,131,456,rect(17,50,10,320,'INK')+rect(295,50,10,320,'INK'))+
    repeat(2,i=>block(-36,12+i*149,82,72,72,72,i?hot:light)));
}
function firewall() {
  let wall='';
  for(let i=0;i<6;i++) {
    const widths=i%2?[55,110,110,110,55]:[110,110,110,110];
    let x=-252;
    for (const width of widths) {
      wall+=block(x,-93,i*68,width-5,96,63,(x+252+i*7)%4===0?['FACE','MUTED','SIDE']:light);
      x+=width;
    }
  }
  const shield='M0 -125Q46 -92 121 -95V-5Q121 97 0 143Q-121 97 -121 -5V-95Q-46 -92 0 -125Z';
  return scene(637,shadow(-252,-93,440,106)+wall+
    group('translate(34 -147)',path(shield,'INK',18,gold)+path(shield,'GLOW',5)+
      dot(0,-15,38,'INK')+path('M0 -18L22 56H-22Z','none',0,'INK')));
}
function campus() {
  const hall=(x,y,w,d,h,n)=>block(x,y,0,w,d,h)+
    front(x,y+d,h,rect(0,12,w,16,'ACCENT')+repeat(n,i=>rect(12+i*31,40,23,h-56,'SIDE')))+
    side(x+w,y+d,h,rect(0,12,d,16,'ACCENT')+repeat(5,i=>rect(0,46+i*14,d,6,'INK')))+
    flat(x,y,h,rect(8,8,w-16,d-16,'MUTED')+repeat(n-1,i=>repeat(2,j=>group(`translate(${28+i*32} ${30+j*40})`,
      dot(0,0,15,'INK')+dot(0,0,11,'SIDE')+dot(0,0,4,'FACE')))));
  return scene(495,shadow(-161,-161,322,322)+block(-160,-160,-20,320,320,20,dark)+
    hall(-144,-138,267,98,226,8)+hall(-138,-9,206,98,135,6)+
    block(-102,89,0,72,39,87,hot)+front(-102,128,87,rect(9,10,54,77,'INK')+rect(34,10,4,77,'ACCENT'))+
    repeat(3,i=>block(97,3+i*42,0,40,32,60,dark)));
}
function fiber() {
  const core=(x,y,c)=>group(`translate(${x} ${y})`,dot(0,0,45,c)+dot(0,0,35,'INK')+
    repeat(6,i=>group('rotate('+i*60+')',dot(0,21,8,c)))+dot(0,0,9,'PAPER'));
  return scene(400,group('translate(40 -1) scale(.86) rotate(-40)',
    rect(-340,-185,460,370,steel)+rect(-337,-183,452,33,'SIDE')+rect(-340,-155,455,17,'MUTED')+
    repeat(3,i=>dot(-118+i*34,0,92,i===1?'ACCENT':steel,190))+
    dot(105,0,125,silver,198)+dot(118,0,116,'INK',185)+
    group('translate(118 0) scale(.65 1)',core(0,0,'PAPER')+
      repeat(6,i=>group('rotate('+i*60+')',core(0,112,i===1?'MUTED':'ACCENT'))))+
    repeat(6,i=>path(`M171 ${-71+i*11}Q270 ${-70+i*11} 349 ${-191+i*47}`,i%2?'MUTED':'ACCENT',5)+
      dot(349,-191+i*47,10,'ACCENT'))));
}
function globe() {
  return scene(391,dot(-33,-6,245,steel)+group('translate(-33 -6) rotate(20)',
    repeat(3,i=>`<ellipse rx="${72+i*74}" ry="245" fill="none" stroke="MUTED" stroke-width="3"/>`)+
    repeat(5,i=>{
      const y=(i-2)*80;
      const x=Math.round(Math.sqrt(245**2-y*y));
      return path(`M${-x} ${y}q${x} ${x/2} ${2*x} 0`,'MUTED',3);
    }))+
    path('M-228 -102Q-82 -344 100 5Q224 -43 247 195M-228 -102Q-327 99 -171 246','ACCENT',8)+
    [[-228,-102],[100,5],[247,195],[-171,246]].map(([x,y])=>dot(x,y,31,'ACCENT')+dot(x,y,17,'INK')+dot(x,y,8,'GLOW')).join(''));
}
function cache() {
  const module=(x,y,z)=>block(x,y,z,380,154,11,dark)+
    flat(x,y,z+11,rect(3,3,374,148,'SIDE')+repeat(35,i=>rect(16+i*10,128,7,25,'ACCENT'))+
      repeat(4,i=>repeat(7,j=>rect(34+i*84+j*9,15,5,94,'MUTED'))))+
    repeat(4,i=>block(x+24+i*84,y+26,z+14,72,72,21,i===2?hot:dark));
  return scene(513,shadow(-191,-140,384,300)+module(-190,-8,0)+module(-190,-72,106)+module(-190,-142,212));
}
function container() {
  return scene(517,shadow(-205,-112,410,224)+block(-205,-112,0,410,224,231,hot)+
    flat(-205,-112,231,repeat(15,i=>rect(18+25*i,17,12,190,'ACCENT',4)))+
    front(-205,112,231,repeat(15,i=>rect(17+25*i,16,13,194,'GLOW')+rect(30+25*i,16,4,194,'SIDE'))+
      repeat(2,i=>repeat(2,j=>rect(388*i,212*j,22,19,'INK',4))))+
    side(205,112,231,rect(0,0,224,231,'INK')+repeat(2,i=>group(`translate(${10+i*105} 9)`,
      rect(0,0,99,213,'SIDE')+repeat(4,j=>rect(9,13+j*48,81,40,'INK',3))+
      repeat(2,j=>rect(21+j*52,-2,7,217,silver)+rect(21+j*52,118,25,12,'ACCENT'))))));
}
function balancing() {
  const dest=(x)=>group(`translate(${x} -84)`,shadow(-54,-54,108,108)+
    repeat(3,i=>blade(-54,-54,i*49,108,108,45,i===2)));
  return scene(392,path('M-225 72H225M-225 72V-4M0 188V-4M225 72V-4','ACCENT',12)+
    repeat(3,i=>path(`M${-253+i*225} 28l28 -28l28 28`,'ACCENT',11))+
    dest(-225)+dest(0)+dest(225)+
    group('translate(0 253)',blade(-96,-62,0,192,117,85,true)+flat(-96,-62,85,path('M96 96V37M96 74L54 32M96 74L138 32','INK',9))));
}
function drive() {
  const shell=color=>rect(0,0,368,280,color,22)+repeat(2,i=>repeat(2,j=>dot(17+334*i,17+j*246,7,'INK')));
  const platter=group('translate(139 140)',dot(0,0,124,'INK')+dot(0,0,117,silver)+group('scale(1 2)',grooves(105,5))+
    dot(0,0,46,'SIDE')+dot(0,0,34,'FACE')+dot(0,0,21,'INK')+
    repeat(6,i=>group('rotate('+i*60+')',dot(28,0,4,'INK'))));
  return scene(389,group('matrix(1.12 .83 -.63 1.06 -125 -322)',
    group('translate(26 26)',shell('INK'))+group('translate(17 17)',shell('SIDE'))+shell('FACE')+
    rect(16,19,336,242,'MUTED',23)+platter+rect(269,35,65,112,'INK',6)+
    repeat(11,i=>rect(278,43+9*i,47,4,'ACCENT'))+
    path('M332 169L301 232L165 105L284 153Z','INK',6,gold)+dot(301,190,42,'INK')+
    dot(301,190,33,silver)+dot(301,190,16,'SIDE')));
}
function cloud() {
  const outline='M-191 66A112 112 0 0 1 -189 -158A163 163 0 0 1 109 -181A125 125 0 1 1 159 66Z';
  return scene(403,path('M-184 174V146L0 86L184 146V174M0 99V225','ACCENT',10)+
    repeat(3,i=>group(`translate(${-186+i*186} ${i===1?248:180})`,blade(-52,-52,0,104,104,51,i===1)))+
    path('M0 120V10','ACCENT',10)+group('translate(48 18)',path(outline,'SIDE',4,'SIDE'))+
    path(outline,'FACE',4,'FACE')+path('M-219 -104Q-196 -130 -158 -117Q-135 -260 -2 -226','PAPER',27)+
    path('M-71 -9L0 -80L71 -9M0 -80V78','INK',48)+path('M-71 -9L0 -80L71 -9M0 -80V78','ACCENT',31));
}
const scenes={rack,disk:disks,cluster,backup,database,switch:networkSwitch,gateway,firewall,
  datacenter:campus,fiber,dns:globe,cache,container,balancing,drive,cloud};

export function infrastructure(key) {
  if (Object.hasOwn(scenes,key)) return paints+'<g stroke-linejoin="round" stroke-linecap="round">'+scenes[key]()+'</g>';
}
