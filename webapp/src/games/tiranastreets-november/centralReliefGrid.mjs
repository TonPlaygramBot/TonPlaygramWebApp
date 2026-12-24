// Reuse the exact existing anonymous upper-window grid; this is visual
// surface relief only, not new windows, floor layouts or geometry.
import {windowBayDimensions,windowVertex} from '../tirana-neighbourhood/wallWindows.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
export const centralReliefPalette=index=>index===0||index===2||index===5;

export function markCentralRelief(T,geo,b,character,centres,halfHeight,eligible=false) {
 const position=geo.getAttribute('position'),normal=geo.getAttribute('normal');
 const data=new Uint16Array(position.count*4);
 // The original palette merge requires the same attribute on every member;
 // a zero marker is a bit-exact shader fallback on unreviewed/owned shapes.
 geo.setAttribute('centralRelief',new T.BufferAttribute(data,4,true));
 if(!eligible||!character||!Array.isArray(centres)||centres.length<2||centres.length>12||
    !Number.isFinite(halfHeight)||halfHeight<.30||halfHeight>.9||geo.index||
    position.count%3||normal.count!==position.count)return 0;
 for(const name of ['bllokuFrontage','cokoFrontage','samiLanaFinish']){
  const marker=geo.getAttribute(name);if(marker&&marker.array.some(v=>v!==0))return 0;
 }
 const spacing=centres[1]-centres[0],first=centres[0],last=centres[centres.length-1];
 if(!Number.isFinite(spacing+first+last)||spacing<2.3||spacing>5.5||first-halfHeight<.2||
   last+halfHeight>b.h-.1||first/spacing>2.5||centres.some((y,i)=>!Number.isFinite(y)||Math.abs(y-first-i*spacing)>1e-5))return 0;
 const edges=facadeEdges(b.p).filter(e=>e.length>=6&&e.length<=120).map(e=>{
  const {columns,glassWidth}=windowBayDimensions(e.length,character);
  const size=Math.round(255*glassWidth/(e.length/columns))*256+Math.round(255*2*halfHeight/spacing);
  return {...e,columns,projection:{columns,first,spacing,max:centres.length,size}};
 }).filter(e=>e.columns>0&&Number.isFinite(e.projection.size));
 let marked=0;
 // Match precisely the existing façade plane and full triangle, not a nearest
 // feature or any named site. Ambiguous/degenerate edges receive no relief.
 for(let i=0;i<position.count;i+=3){
  if([i,i+1,i+2].some(j=>Math.abs(normal.getY(j))>.01))continue;
  const matches=edges.filter(e=>[i,i+1,i+2].every(j=>{
   const dx=position.getX(j)-e.a[0],dz=position.getZ(j)-e.a[1],u=dx*e.ux+dz*e.uz;
   return normal.getX(j)*e.nx+normal.getZ(j)*e.nz>.9999&&Math.abs(dx*e.nx+dz*e.nz)<.001&&u>=-.001&&u<=e.length+.001;
  }));
  if(matches.length!==1)continue;
  const e=matches[0];
  for(let j=i;j<i+3;j++){
   const dx=position.getX(j)-e.a[0],dz=position.getZ(j)-e.a[1],u=Math.max(0,Math.min(1,(dx*e.ux+dz*e.uz)/e.length));
   data.set(windowVertex(e.projection,u,position.getY(j)),j*4);
   marked++;
  }
 }
 return marked;
}
