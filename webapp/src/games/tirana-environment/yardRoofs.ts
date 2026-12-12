import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';

export type HouseShell = {
  id:string; p:number[][]; h:number; heightSource?:string; roofShape?:string|null;
  roofHeight?:number|null; tags?:Record<string,string>
};

const roofs = [0xb35839,0xb55d42,0x954330,0xc26d4c,0x995343,0x8b4634];

// Apply a visual hip only on simple low-rise placeholders. Preserve the
// parapet, public buildings, known elevations and all authored roof forms.
export function roofFor(b:HouseShell, seed:number) {
  if (b.tags?.building!=='yes' || b.p.length!==4 || b.h>7 || b.heightSource!=='unknown' ||
      b.roofShape || b.roofHeight || b.tags.height || b.tags['building:levels'] ||
      Object.keys(b.tags).some(k=>k.startsWith('roof:')) || seed%5===0) return;
  const p=b.p;
  const length=p.map(([x,z],i)=>Math.hypot(p[(i+1)%4][0]-x,p[(i+1)%4][1]-z));
  const short=Math.min(...length);
  if (short<4.5 || Math.max(...length)>22) return;
  const center=p.reduce(([x,z],[a,c])=>[x+a/4,z+c/4],[0,0]);
  const first=length[0]>length[1]?0:1;
  const a=p[first], next=p[first+1];
  const dx=(next[0]-a[0])/length[first], dz=(next[1]-a[1])/length[first];
  // The source corners remain the eaves. Exclude trapezoids, bowed ends
  // and inward corners rather than letting the ridge project off the shell.
  for (const [x,z] of p) {
    const u=(x-center[0])*dx+(z-center[1])*dz;
    const v=(x-center[0])*dz-(z-center[1])*dx;
    if (Math.abs(Math.abs(u)-length[first]/2)>.15 || Math.abs(Math.abs(v)-short/2)>.15) return;
  }
  const ridge=Math.max(0,(length[first]-short*.87)/2);
  const y=b.h+Math.max(...p.map(q=>groundHeight(q[0],q[1])));
  const top=y+.34+Math.min(2.1,short*(.132+(seed%7)*.01));
  const ends=[-ridge,ridge].map(d=>[center[0]+dx*d,top,center[1]+dz*d]);
  const eaves=p.map(([x,z])=>{
    const r=Math.hypot(x-center[0],z-center[1]);
    return [x+.22*(x-center[0])/r, y+.36, z+.22*(z-center[1])/r];
  });
  return {eaves,ends,first,tint:roofs[(seed>>>6)%roofs.length]};
}

/** Local metre UVs keep individual clay tiles at a consistent scale. */
export function roofGeometry(sites:Array<[HouseShell,number]>,x0:number,z0:number,near=false) {
  const points:number[]=[],uv:number[]=[],colors:number[]=[];
  const c=new T.Color();
  for (const [b,seed] of sites) {
    const roof=roofFor(b,seed);
    if (!roof) continue;
    const {eaves,ends,first,tint}=roof;
    c.setHex(tint);
    for (let i=0;i<4;i++) {
      const k=(first+i)%4;
      const a=eaves[k], f=eaves[(k+1)%4];
      const lo=ends[i===0||i===3?0:1], hi=ends[i<2?1:0];
      const dx=f[0]-a[0],dz=f[2]-a[2],length=Math.hypot(dx,dz);
      const vertex=(p:number[])=>{
        const u=((p[0]-a[0])*dx+(p[2]-a[2])*dz)/length;
        const h=((p[2]-a[2])*dx-(p[0]-a[0])*dz)/length;
        const shade=(p===a||p===f) ? .85 : 1.12;
        points.push(p[0]-x0,p[1],p[2]-z0);
        uv.push(u/1.84,Math.hypot(h,p[1]-a[1])/2.48);
        colors.push(c.r*shade,c.g*shade,c.b*shade);
      };
      const triangle=(p:number[],q:number[],r:number[])=>{
        vertex(p);
        if ((q[2]-p[2])*(r[0]-p[0])>(q[0]-p[0])*(r[2]-p[2])) {vertex(q);vertex(r);}
        else {vertex(r);vertex(q);}
      };
      triangle(a,f,hi);
      if (lo!==hi) triangle(a,hi,lo);
    }
    // Barrel tiles over the four hips and the ridge. Their outer lip
    // tucks through the same roof planes, with the raised centre fading to
    // the original silhouette at the height cap. Use the existing tile mesh.
    if (near) {
      const cap=(a:number[],b:number[],inset=0)=>{
        const dx=b[0]-a[0], dz=b[2]-a[2], run=Math.hypot(dx,dz);
        if(run<.18)return;
        const sx=-dz*.132/run,sz=dx*.132/run;
        const start=a.map((value,i)=>value+(b[i]-value)*(inset/run));
        const emit=(end:number,side:number)=>{
          const p=end ? b : start;
          const edge=Math.abs(side);
          const lift=Math.min(.089,eaves[0][1]+2.09-p[1]);
          const y=p[1]+(edge?-.086:lift);
          points.push(p[0]-x0+side*sx,y,p[2]-z0+side*sz);
          uv.push(.02+side*.055,end*run/2.48);
          const k=edge ? .66 : 1.28;
          colors.push(c.r*k,c.g*k,c.b*k);
        };
        for(const side of [-1,0]){
          emit(0,side); emit(0,side+1); emit(1,side);
          emit(1,side); emit(0,side+1); emit(1,side+1);
        }
      };
      cap(ends[0],ends[1]);
      for(let i=0;i<4;i++)cap(eaves[(first+i)%4],ends[i===0||i===3?0:1],.17);
    }
    // The fine building cell and its parapet can appear after the yard.
    // Join each eave back to the actual shell, even before the parapet loads.
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      const a=eaves[i], f=eaves[j], inward=eaves[(i+2)%4];
      const cross=(f[0]-a[0])*(inward[2]-a[2])-(f[2]-a[2])*(inward[0]-a[0]);
      const soffit=(k:number, level:number)=>{
        const q=eaves[k], b0=b.p[k];
        const inset=level===2?1.04:0;
        points.push(q[0]+(b0[0]-q[0])*inset-x0,q[1]-[0,.095,.394][level],
          q[2]+(b0[1]-q[2])*inset-z0);
        uv.push(.02,.03);
        const shade=level===0 ? .21 : level===1 ? .13 : .41;
        colors.push(shade,shade*.84,shade*.64);
      };
      const l=cross>0?i:j, r=cross>0?j:i;
      for(const t of [0,1]) {
        soffit(l,t);soffit(r,t);soffit(l,t+1);
        soffit(l,t+1);soffit(r,t);soffit(r,t+1);
      }
    }
  }
  if (!points.length) return null;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

export function terracotta() {
  const edge=128;
  const pixels=new Uint8Array(edge*edge*4);
  for (let y=0;y<edge;y++) for (let x=0;x<edge;x++) {
    const i=4*(y*edge+x);
    const u=x%16,v=y%16;
    // One curved interlock and a shallow water channel per tile, with
    // a brighter leading edge and a narrow overlap shadow below it.
    const bead=Math.max(0,1-((u-3)/3.5)**2);
    const pan=.68+.24*Math.sqrt(bead)+.12*Math.cos((u-1)*Math.PI/8)+.09*(15-v)/16;
    const patch=(Math.imul((x>>4)*53+(y>>4)*7,2654435761)>>>28)*.012;
    const level=Math.min(255,Math.round((pan+patch)*(v===15 ? .44 : v===14 ? .74 : v===0 ? 1.14 : 1)*246));
    pixels.set([level,level,level,255],i);
  }
  const map=new T.DataTexture(pixels,edge,edge);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.012,roughness:.91,vertexColors:true});
}
