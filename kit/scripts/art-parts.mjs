// Coordinates in a 800 x 800 viewBox. Palette tokens resolve once, at export.
export const rect=(x,y,w,h,color,r=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" rx="${r}"/>`;
export const dot=(x,y,r,color,ry=r)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${color}"/>`;
export const fill=(d,color)=>`<path d="${d}" fill="${color}"/>`;
export const line=(d,color,width=16)=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
export const group=(transform,body,opacity=1)=>`<g transform="${transform}" opacity="${opacity}">${body}</g>`;
export const move=(x,y,body,angle=0,scale=1)=>group(`translate(${x} ${y}) rotate(${angle}) scale(${scale})`,body);
export const repeat=(n,draw)=>Array.from({length:n},(_,i)=>draw(i)).join('');
export const shadow=(x=400,y=696,rx=249,ry=29)=>group('',dot(x,y,rx,'INK',ry),.14);
export const ink='INK',side='SIDE',accent='ACCENT',glow='GLOW',muted='MUTED',face='FACE',paper='PAPER';
