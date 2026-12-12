import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';

// Narrow leaf sprays, old growth underneath and a lighter spring flush.
const palettes = [
  [0x223f28,0x37613b,0x588346,0x95af56],
  [0x243d26,0x456430,0x768f3e,0xa4b65c],
  [0x1a3d30,0x295440,0x447651,0x7f9d53],
  [0x313e20,0x526a31,0x738b47,0x9bab68]
].map(set=>set.map(c=>new T.Color(c)));
const petals = [0xf57a94,0xd14461,0xffeac0,0xf36c53,0xe691c8].map(c=>new T.Color(c));
const bark = new T.Color(0x66533a), pollen = new T.Color(0xffca70);
const turn = Math.PI*2;
type Point = [number,number,number,T.Color,number];

/** One original, untextured garden mesh per near cell. A frontage is the
 * sole owner of its planting, including in cells with all four yard edges.
 * X runs along the wall, positive Z into the plot, as in paintYard. */
export function createYardGarden(rows:readonly (readonly number[])[], x0:number, z0:number):T.BufferGeometry|null {
  const positions:number[] = [], colors:number[] = [];
  for (const [ax,az,bx,bz,h,style,gate,seed] of rows) {
    const len=Math.hypot(bx-ax,bz-az), run=(len-gate)/2;
    if (!(gate>=1.4 && run>=1.65 && h>=.8 && style>=0 && style<=3 && Number.isInteger(style) &&
      Number.isFinite(len+h+seed))) continue;
    // Scramble sequential house IDs before drawing any random values.
    let state=Math.imul(seed^(seed>>>16),0x45d9f3b)>>>0;
    const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    if (rand()<.30) continue;
    const ux=(bx-ax)/len, uz=(bz-az)/len;
    const span=Math.min(run-.79,1.85+rand()*1.15);
    const corner=.36+span/2+Math.min(1.05,run-.79-span)*rand();
    const origin=rand()<.5 ? corner : len-corner;
    const floor=groundHeight(ax+ux*origin-uz*.62,az+uz*origin+ux*.62);
    const height=h+.42+rand()*.79;
    const green=palettes[Math.floor(rand()*palettes.length)];
    const flowers=rand()<.57 ? petals[Math.floor(rand()*petals.length)] : undefined;
    const point=(x:number,y:number,z:number,color:T.Color,light=1):Point=>[x,y,z,color,light];
    function emit([x,y,z,c,k]:Point) {
      const u=origin+Math.max(-span/2, Math.min(span/2,x));
      const depth=Math.max(.20,Math.min(1.045,.62+z));
      positions.push(ax-x0+ux*u-uz*depth, floor+y, az-z0+uz*u+ux*depth);
      colors.push(Math.min(255,Math.round(255*c.r*k)),Math.min(255,Math.round(255*c.g*k)),Math.min(255,Math.round(255*c.b*k)));
    }
    function face(a:Point,b:Point,c:Point) { emit(a); emit(b); emit(c); }

    // Two tapered, crossed stems disappear inside the lowest crown.
    for (const sign of [-1,1]) {
      const p=point(sign*.052,0,0,bark,.69), q=point(sign*.022,0,.048,bark);
      const end=point(sign*span*.22,height*.47,.03,bark);
      face(p,q,end);
      face(p,end,point(sign*.01,0,-.05,bark));
    }
    function spray(root:Point,a:number,rise:number) {
      const [x,y,z]=root, c=Math.cos(a), s=Math.sin(a);
      const reach=.105+rand()*.12, width=.032+rand()*.034;
      const tip=point(x+c*reach,y+rise,z+s*reach*.62,green[rand()<.34?3:2],.84+rand()*.3);
      const left=point(x+c*reach*.45-s*width,y+rise*.61,z+(s*reach*.45+c*width)*.62,green[2]);
      const right=point(x+c*reach*.45+s*width,y+rise*.3,z+(s*reach*.45-c*width)*.62,green[1]);
      face(root,left,tip);
      face(root,tip,right);
    }
    function bloom(root:Point) {
      const bloomColor=flowers;
      if (!bloomColor) return;
      const [x,y,z]=root;
      for(let j=0;j<3;j++) {
        const cx=x+.078*(j-1), cy=y+(j===1 ? .075 : 0), r=.048+rand()*.027;
        const middle=point(cx,cy,z-.045,pollen,.92);
        face(root,point(cx,cy-.018,z-.045,green[1]),middle);
        const phase=rand()*turn;
        const petal=(angle:number,k:number)=>point(cx+r*Math.cos(angle),cy+r*Math.sin(angle),z-.067,bloomColor,k);
        for(let i=0;i<5;i++) {
          const a=phase+i*turn/5;
          face(middle,petal(a,.8),petal(a+1.12,1.1));
        }
      }
    }
    function crown(cx:number,cz:number,base:number,top:number,radius:number) {
      const peak=point(cx+(rand()-.5)*radius*.6,top,cz,green[3]);
      const foot=point(cx*.73,base,cz,green[0],.68);
      const phase=rand()*turn, ring:Point[]=[], shoulder:Point[]=[];
      for(let i=0;i<6;i++) {
        const a=phase+i*turn/6, w=.78+rand()*.25;
        ring.push(point(cx+radius*w*Math.cos(a),base+(top-base)*(.32+rand()*.21),
          cz+.295*w*Math.sin(a),green[1],.65+rand()*.35));
        shoulder.push(point(cx+radius*.79*Math.cos(a+.31),base+(top-base)*(.65+rand()*.21),
          cz+.224*Math.sin(a+.31),green[rand()<.5?2:1],.88+rand()*.3));
      }
      let front=shoulder[0];
      for(let i=0;i<6;i++) {
        const next=(i+1)%6, low=ring[i], high=shoulder[i];
        face(foot,low,ring[next]);
        face(low,high,ring[next]);
        face(high,shoulder[next],ring[next]);
        face(high,peak,shoulder[next]);
        const a=phase+i*turn/6;
        spray(low,a,-.09+rand()*.21);
        spray(high,a+.24,.06+rand()*.19);
        if(high[2]<front[2]) front=high;
      }
      for(let i=0;i<3;i++) spray(peak,phase+i*turn/3,.03+rand()*.15);
      if (top>height*.65) bloom(front);
    }
    // Overlap four uneven lobes. The upper shoots lean independently of
    // the broad shaded base, so neighbouring plots never share a silhouette.
    crown(0,.016,.12,height*.62,span*.34);
    for(const side of [-1,1]) crown(span*side*.218,(rand()-.5)*.104,
      height*.23,height*(.72+rand()*.22),span*.219);
    crown((rand()-.5)*span*.19,-.038,height*.39,height,span*.226);
  }
  if (!positions.length) return null;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
