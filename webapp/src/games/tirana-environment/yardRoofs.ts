import * as T from 'three';
import {installTerracottaRoofPhoto} from './terracottaRoofPhoto';
import {roofFitting,appendGlazing} from './yardRoofGlazing.mjs';
import {hipCentre} from './yardRoofForms.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';

export type HouseShell = {
  id:string; p:number[][]; h:number; heightSource?:string; roofShape?:string|null;
  roofHeight?:number|null; tags?:Record<string,string>; holes?:unknown[]; part?:boolean;
  polygons?:unknown[]|null; minHeight?:number
};
export type RoofSite = [HouseShell,number,(readonly number[])?];

const roofs = [0xb35839,0xb55d42,0x954330,0xc26d4c,0x995343,0x8b4634];

function eligible(b:HouseShell, seed:number) {
  return b.tags?.building==='yes' && b.h>=2.8 && b.h<=7 && b.heightSource==='unknown' &&
    !b.roofShape && b.roofHeight==null && !b.tags.height && !b.tags['building:levels'] &&
    !b.holes?.length && !b.part && (b.minHeight??0)<=.1 && (b.polygons?.length??0)<=1 &&
    !Object.keys(b.tags).some(k=>k.startsWith('roof:')) && seed%5!==0;
}

function eaveRing(b:HouseShell,x:number,z:number) {
  const y=b.h+.36+Math.max(...b.p.map(q=>groundHeight(q[0],q[1])));
  return b.p.map(([u,v])=>{
    const t=.22/Math.hypot(u-x,v-z);
    return [u+t*(u-x), y, v+t*(v-z)];
  });
}

// Regular hips, ridge-less square pavilions and painted gable ends. Preserve
// the parapet, public buildings, known elevations and authored roof forms.
export function roofFor(b:HouseShell, seed:number) {
  if (b.p.length!==4 || !eligible(b,seed)) return;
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
  const eaves=eaveRing(b,center[0],center[1]);
  const top=eaves[0][1]-.02+Math.min(2.1,short*(.132+(seed%7)*.01));
  // Adjacent map IDs can differ by one. Mix before selecting a profile.
  const variant=(Math.imul(seed^(seed>>>16),0x85ebca6b)>>>16)%5;
  const gable=variant===1 && length[first]>1.12*short;
  const pyramid=variant>=2 && length[first]<1.12*short;
  const ridge=(length[first]-short*(variant===4 ? .62 : .87))/2;
  const ends=[-1,1].map((sign,i)=>{
    if (gable) {
      const k=(first+(i?1:3))%4;
      const u=eaves[k],v=eaves[(k+1)%4];
      return [(u[0]+v[0])/2,top,(u[2]+v[2])/2];
    }
    return [center[0]+dx*sign*ridge,top,center[1]+dz*sign*ridge];
  });
  if (pyramid) ends[0]=ends[1]=[center[0],top,center[1]];
  const peaks=eaves.map((_,k)=>ends[(k+4-first)%4<2?1:0]);
  return {eaves,ends,peaks,first,style:gable?'gable':pyramid?'pyramid':'hip',tint:roofs[(seed>>>6)%roofs.length]};
}

// The fallback only applies to vetted residential sites in the yard layer.
// A shared apex and radial overhang keep irregular hips inside the envelope
// of the original walls, including at corners that fold into the building.
export function yardRoofFor(b:HouseShell,seed:number,gate?:readonly number[]) {
  const simple=roofFor(b,seed);
  if (simple) return simple;
  if (!gate?.[6] || gate[7]!==seed || !eligible(b,seed)) return;
  const centre=hipCentre(b.p);
  if (!centre) return;
  const {x,z,run}=centre, eaves=eaveRing(b,x,z);
  const top=[x,eaves[0][1]+Math.min(2.08,run*(.33+.022*(seed%7))),z];
  return {eaves,ends:[top,top],peaks:eaves.map(()=>top),first:0,style:'custom',tint:roofs[(seed>>>6)%roofs.length]};
}

// Each section describes drop, inset toward the wall and relative luminance.
// Keep the drip edge and the bottom of the soffit identical across LOD changes.
const plainEave = [[0,0,.21],[.095,0,.13],[.394,1.04,.41]];
const channel = [[0,0,.24],[.04,.01,.19],[.062,.24,.062],[.079,.24,.041],
  [.095,0,.47],[.142,.04,.26],[.174,.26,.075],[.394,1.04,.41]];

// The compiler stores the street boundary with the house on its left.
// Locate its matching eave independently of the building ring's winding.
function streetEdge(eaves:number[][],row:readonly number[]) {
  const [ax,az,bx,bz]=row, dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
  return eaves.findIndex((a,i)=>{
    const b=eaves[(i+1)%eaves.length];
    const x=b[0]-a[0], z=b[2]-a[2];
    if (Math.abs(x*dx+z*dz)<.992*len*Math.hypot(x,z)) return false;
    const gap=((a[2]+b[2]-az-bz)*dx-(a[0]+b[0]-ax-bx)*dz)/(2*len);
    return gap>1 && gap<4.1;
  });
}

/** Small stucco or brick vent on the street slope. Interpolate the flashing
 * on the actual roof triangle, including for slightly skewed footprints. */
function appendVent(a:number[],b:number[],peak:number[],seed:number,x0:number,z0:number,
  points:number[],colors:number[],uv:number[]) {
  const dx=b[0]-a[0], dz=b[2]-a[2], span=Math.hypot(dx,dz), ux=dx/span, uz=dz/span;
  // Local u follows the eave. The sign of depth distinguishes the two windings.
  const along=(peak[0]-a[0])*ux+(peak[2]-a[2])*uz;
  const depth=(peak[0]-a[0])*uz-(peak[2]-a[2])*ux;
  const rise=peak[1]-a[1];
  if (Math.abs(depth)<2 || rise<.6) return;
  const t=.5+((seed>>>8)%4)*.04, v=t*depth;
  const u=t*along+(1-t)*span*(.35+((seed>>>11)%7)*.05);
  // Check both sides of the foot against the inclined hip tiles. Never
  // bridge two slopes, even on a short, near-square roof.
  for (const f of [(v-.45)/depth,(v+.45)/depth]) {
    if (f<=0 || f>=1 || u-.53<f*along || u+.53>f*along+(1-f)*span) return;
  }
  const y=a[1]+t*rise, slope=rise/depth;
  const top=Math.min(a[1]+2.08,y+.88+((seed>>>15)%4)*.09);
  const masonry=[0xc3ab8c,0xad6045,0xddd0ad,0x94503c][(seed>>>17)%4];
  const metal=0x545c5c, lip=seed&4 ? 0x9e4831 : 0xe1d3b6;
  const c=new T.Color();
  function ring(w:number,d:number,h:number,incline=0) {
    return [[-w,-d],[w,-d],[w,d],[-w,d]].map(([du,dv])=>[
      a[0]-x0+ux*(u+du)+uz*(v+dv), h+incline*dv,
      a[2]-z0+uz*(u+du)-ux*(v+dv)
    ]);
  }
  function emit(q:number[],gain:number) {
    points.push(q[0],q[1],q[2]);
    uv.push(.02,.03);
    colors.push(c.r*gain,c.g*gain,c.b*gain);
  }
  let base=ring(.35,.31,y-.018,slope);
  function course(next:number[][],tint:number,lo=1,hi=1) {
    c.setHex(tint);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      emit(base[i],lo);emit(base[j],lo);emit(next[j],hi);
      emit(base[i],lo);emit(next[j],hi);emit(next[i],hi);
    }
    base=next;
  }
  course(ring(.35,.31,y+.022,slope),metal);
  course(ring(.232,.19,y+.042,slope),metal,.86,.54);
  course(ring(.232,.19,top-.32),masonry,.58,1.12);
  course(ring(.28,.238,top-.285),masonry,.47,1);
  course(ring(.28,.238,top-.226),lip);
  course(ring(.211,.17,top-.216),lip);
  course(ring(.211,.17,top-.115),0x2b2c29,.86,.45);
  course(ring(.32,.277,top-.101),metal,.32,.66);
  course(ring(.32,.277,top-.05),lip);
  course(ring(.247,.207,top),lip);
  for(const i of [0,1,2,0,2,3]) emit(base[i],1.1);
}

/** Local metre UVs keep individual clay tiles at a consistent scale. */
export function roofGeometry(sites:RoofSite[],x0:number,z0:number,near=false) {
  const points:number[]=[],uv:number[]=[],colors:number[]=[],slopeVertices:number[]=[];
  const c=new T.Color();
  for (const [b,seed,gate] of sites) {
    const roof=yardRoofFor(b,seed,gate);
    if (!roof) continue;
    const {eaves,ends,first,tint,peaks,style}=roof;
    const n=eaves.length;
    const winding=Math.sign(eaves.reduce((sum,a,i)=>{
      const p=eaves[(i+1)%n];
      return sum+a[0]*p[2]-p[0]*a[2];
    },0));
    const front=near && gate?.[6] && gate[7]===seed ? streetEdge(eaves,gate) : -1;
    c.setHex(tint);
    for (let i=0;i<n;i++) {
      const k=(first+i)%n;
      const a=eaves[k], f=eaves[(k+1)%n];
      const lo=peaks[(k+n-1)%n], hi=peaks[k];
      if (style==='gable' && i%2===1) {
        const plaster=new T.Color(seed&16?0xd5b698:0xe3d1b3);
        for (const q of winding>0?[a,hi,f]:[a,f,hi]) {
          points.push(q[0]-x0,q[1],q[2]-z0);
          uv.push(.02,.03);
          const shade=q===hi ? .58 : .9;
          colors.push(plaster.r*shade,plaster.g*shade,plaster.b*shade);
        }
        continue;
      }
      const dx=f[0]-a[0],dz=f[2]-a[2],length=Math.hypot(dx,dz);
      const vertex=(p:number[])=>{
        const u=((p[0]-a[0])*dx+(p[2]-a[2])*dz)/length;
        const h=((p[2]-a[2])*dx-(p[0]-a[0])*dz)/length;
        const shade=(p===a||p===f) ? .85 : 1.12;
        points.push(p[0]-x0,p[1],p[2]-z0);
        uv.push(u/1.84,Math.hypot(h,p[1]-a[1])/2.48);
        slopeVertices.push(points.length/3-1);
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
      for(let k=0;k<n;k++) {
        const a=eaves[k], prev=eaves[(k+n-1)%n], next=eaves[(k+1)%n];
        const turn=(a[0]-prev[0])*(next[2]-a[2])-(a[2]-prev[2])*(next[0]-a[0]);
        // A concave corner drains into a valley. A cap would dam that run.
        if (turn*winding>.03) cap(a,peaks[(k+n-1)%n],.17);
      }
      const vent=front>=0 && (seed>>>5)%3===0;
      if (vent) {
        appendVent(eaves[front],eaves[(front+1)%n],peaks[front],seed,x0,z0,points,colors,uv);
      }
      const fitting=roofFitting(eaves,peaks,seed,vent?front:-1);
      if (fitting) appendGlazing(fitting,x0,z0,points,colors,uv);
    }
    // The fine building cell and its parapet can appear after the yard.
    // Join each eave back to the actual shell, even before the parapet loads.
    const profile=front>=0 ? channel : plainEave;
    for(let i=0;i<n;i++) {
      const j=(i+1)%n;
      const soffit=(k:number, level:number)=>{
        const q=eaves[k], b0=b.p[k];
        const [drop,inset,shade]=profile[level];
        points.push(q[0]+(b0[0]-q[0])*inset-x0,q[1]-drop,
          q[2]+(b0[1]-q[2])*inset-z0);
        uv.push(.02,.03);
        if (profile===channel && level>1 && level<6) {
          if (seed&8) colors.push(shade*.78,shade*.91,shade);
          else colors.push(shade,shade*.66,shade*.46);
        } else colors.push(shade,shade*.84,shade*.64);
      };
      const l=winding>0?i:j, r=winding>0?j:i;
      for(let t=0;t<profile.length-1;t++) {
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
  const slopeMask=new Uint8Array(points.length/3);
  for(const vertex of slopeVertices)slopeMask[vertex]=1;
  geo.setAttribute('terracottaSlope',new T.Uint8BufferAttribute(slopeMask,1));
  geo.computeVertexNormals();
  return geo;
}

export function terracotta(loadPhoto=true) {
  const edge=128;
  const pixels=new Uint8Array(edge*edge*4);
  for (let y=0;y<edge;y++) for (let x=0;x<edge;x++) {
    const i=4*(y*edge+x);
    const u=x%16,v=y%16;
    // One curved interlock and a shallow water channel per tile, with
    // a brighter leading edge and a narrow overlap shadow below it.
    const bead=Math.max(0,1-((u-3)/3.5)**2);
    const pan=.68+.24*Math.sqrt(bead)+.12*Math.cos((u-1)*Math.PI/8)+.09*(15-v)/16;
    // Sun-faded rows of kiln-fired clay, with small differences in mineral
    // tint between neighbouring tiles and fine grit in the channel.
    const hash=Math.imul((x>>4)*53+(y>>4)*7,2654435761)>>>0;
    const patch=(hash>>>28)*.012;
    const grit=(Math.imul(i^(i>>>8),1597334677)>>>28)*.005-.036;
    const rim=v===15 ? .44 : v===14 ? .74 : v===0 ? 1.14 : 1;
    const level=Math.min(255,Math.round((pan+patch+grit)*rim*246));
    const fade=(hash>>>22)&15;
    pixels.set([level,Math.round(level*(.94+fade*.004)),Math.round(level*(.88+fade*.008)),255],i);
  }
  const map=new T.DataTexture(pixels,edge,edge);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.generateMipmaps=map.needsUpdate=true;
  const material=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.012,roughness:.91,vertexColors:true});
  return loadPhoto?installTerracottaRoofPhoto(material):material;
}
