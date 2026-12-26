import {installTreeSoilRelief} from './treeSoilMaterial';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {millimetreSoilHalf,missingRequiredSoilDisk,recoverTreeSoilPose,type TreeSoilRecoveryRecord} from './sidewalkTreeSoilRecovery';
import {
  BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter,
  Mesh, MeshStandardMaterial, Object3D, RGBAFormat, SRGBColorSpace, UnsignedByteType,
} from 'three';
import type {Road} from '../tirana-environment/roadSurfaceCore.mjs';

const CELL=240, RADII=[.49,.42,.35,.28] as const;
export const TREE_PAVER_COURSE=.145;
const MAX_WALK_SHIFT=.13;
const MAX_RADIUS=(RADII[0]+TREE_PAVER_COURSE)*Math.SQRT2+MAX_WALK_SHIFT;
export type TreeSoilPlacement={x:number;z:number;angle:number};
export const TREE_PAVER_FIT_VERSION='tirana-aligned-paver-v1';
export type TreePaverFit=readonly [id:string,x:number,z:number,half:number,offsetX:number,offsetZ:number,angle:number];
export type TreePaverFitCache={version:string;rows:readonly TreePaverFit[]};
const localOrigin={x:0,z:0};
const WIDTH=TREE_PAVER_COURSE;
type SurfaceVertex={point:Point;uv:number[];style:number[];altitude:number};
type Fragment={poly:Point[];vertices:SurfaceVertex[];angle:number};
type BrickBand={box:Bounds;lengthAxis:0|2};
export function treePaverBands(root:{x:number;z:number},inner:number):BrickBand[]{
 const {x,z}=root,o=inner+WIDTH;
 return [
  {box:[x-o,z-o,x+o,z-inner],lengthAxis:0},
  {box:[x-o,z+inner,x+o,z+o],lengthAxis:0},
  {box:[x-o,z-inner,x-inner,z+inner],lengthAxis:2},
  {box:[x+inner,z-inner,x+o,z+inner],lengthAxis:2},
 ];
}
type Point=[number,number,number];
type Bounds=readonly number[];
type Surface={position:ReturnType<BufferGeometry['getAttribute']>;index:BufferGeometry['index'];
 uv?:ReturnType<BufferGeometry['getAttribute']>;style?:ReturnType<BufferGeometry['getAttribute']>};
type Reject=(tree:TreeSoilSeed,half:number,placement?:TreeSoilPlacement)=>boolean;
export type TreeSoilSeed={id:string;x:number;z:number;zone?:string;crown?:number};
type Root=TreeSoilSeed & {owner:string;cells:string[];neighborGap:number;cachedFit?:TreePaverFit;auditRecovery?:boolean;wideAudit?:boolean};
type Cell={group:Object3D;visible:boolean;fragments:Map<string,Fragment[]>;mesh?:Mesh;rim?:Mesh;beds:number;sidewalkCenters:number;recovery:TreeSoilRecoveryRecord[];byReason:Record<SoilReason,number>};
type SoilReason='pending-neighbour'|'park-crossing-or-island'|'no-whole-square'|'no-visible-root-clearance'|'adjacent-tree-clearance';
const key=(x:number,z:number)=>`${Math.floor(x/CELL)}:${Math.floor(z/CELL)}`;
const notPavers=new Set([20,22,29,31]);
const natural=new Set(['grass','dirt','earth','ground','gravel','fine_gravel','compacted','sand','unpaved','mud','woodchips']);
const hardSidewalk=new Set(['asphalt','concrete','concrete:plates','paved','paving_stones','sett','cobblestone','unhewn_cobblestone']);
export function isTreeSoilPavement(road:Road,raised:boolean,style:number,grass:boolean,right?:boolean){
 const tags=road.tags??{},surface=tags.surface??road.surface;
 if(grass||notPavers.has(style)||road.bridge||road.tunnel||road.cycle||
   Number(road.layer??tags.layer??0)!==0||tags.covered==='yes'||['private','no'].includes(road.access??tags.access??'')||
   tags.footway==='crossing'||tags.highway==='cycleway'||tags.highway==='steps')return false;
 if(raised)return !road.walk;
 if(road.walk)return tags.footway==='sidewalk'&&(surface===undefined||!natural.has(surface));
 // Unraised aprons are not presumed sidewalks. Accept only a side of a
 // mapped public carriageway explicitly tagged as paved sidewalk. The
 // normal partition's actual visible ownership still supplies every metre.
 if(right===undefined)return false;
 const side=right?'right':'left';
 const attached=tags['sidewalk:'+side]??tags['sidewalk:both']??tags.sidewalk;
 const finish=tags['sidewalk:'+side+':surface']??tags['sidewalk:both:surface']??tags['sidewalk:surface'];
 return (attached==='yes'||attached==='both'||attached===side)&&hardSidewalk.has(finish);
}
function touched(x:number,z:number,r:number){
 const out:string[]=[];
 for(let a=Math.floor((x-r)/CELL);a<=Math.floor((x+r)/CELL);a++)
 for(let b=Math.floor((z-r)/CELL);b<=Math.floor((z+r)/CELL);b++)out.push(`${a}:${b}`);
 return out;
}
const square=(p:{x:number;z:number},h:number)=>[p.x-h,p.z-h,p.x+h,p.z+h] as const;
const intersects=(a:Bounds,b:Bounds)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
const area=(p:Point[])=>Math.abs(p.reduce((s,a,i)=>{
 const b=p[(i+1)%p.length];return s+(a[0]-p[0][0])*(b[2]-p[0][2])-(b[0]-p[0][0])*(a[2]-p[0][2]);
},0))*.5;
function clipEdge(points:Point[],axis:0|2,edge:number,side:number){
 const out:Point[]=[];
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];
  const inA=(a[axis]-edge)*side>=0,inB=(b[axis]-edge)*side>=0;
  if(inA)out.push(a);
  if(inA!==inB){
   const t=(edge-a[axis])/(b[axis]-a[axis]);
   const p:Point=[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])];
   p[axis]=edge;out.push(p);
  }
 }
 return out;
}
/** Y follows the actual donor triangle, without lifting or recutting pavement. */
export function clipSoilPatch(points:Point[],box:Bounds){
 for(const [axis,edge,side] of [[0,box[0],1],[0,box[2],-1],[2,box[1],1],[2,box[3],-1]] as const){
  points=clipEdge(points,axis,edge,side);
  if(points.length<3)return [];
 }
 return area(points)>1e-9?points:[];
}
function clipDonor(g:Surface,box:Bounds,angle:number):Fragment[]{
 const p=g.position,count=g.index?.count??p.count,out:Fragment[]=[];
 const point=(i:number):Point=>[p.getX(i),p.getY(i),p.getZ(i)];
 for(let i=0;i+2<count;i+=3){
  const id=(j:number)=>g.index?.getX(i+j)??i+j, a=id(0),b=id(1),c=id(2);
  const x=p.getX(a),u=p.getX(b),w=p.getX(c),z=p.getZ(a),v=p.getZ(b),s=p.getZ(c);
  if(Math.max(x,u,w)<=box[0]||Math.min(x,u,w)>=box[2]||Math.max(z,v,s)<=box[1]||Math.min(z,v,s)>=box[3])continue;
  const cut=clipSoilPatch([point(a),point(b),point(c)],box);
  if(cut.length)out.push({poly:cut,angle,vertices:[a,b,c].map(i=>({point:point(i),altitude:cityAltitude(p.getX(i),p.getZ(i)),
   uv:g.uv?[g.uv.getX(i),g.uv.getY(i)]:[p.getX(i)/3,p.getZ(i)/3],
   style:g.style?[g.style.getX(i),g.style.getY(i)]:[4,127]}))});
 }
 return out;
}
// Procedural trunk flare is .055 of crown width, with up to 13% UV
// lobing. Leave 7 cm exposed at each edge; do not apply a misleading
// speck inside the trunk where a full visible square cannot fit.
// Imported trunk forms are visually checked separately (no rig changes).
export function minimumTreeSoilHalf(crown?:number){
 return Math.max(.28,Number.isFinite(crown)&&crown!>0?crown!*.055*1.13+.07:0);
}
/** Shared, seamless garden-soil art for existing accepted beds; no new placements. */
export function earthTexturePixels(packHeight=false){
 const size=128,data=new Uint8Array(size*size*4);
 const wrap=(n:number,period:number)=>(n%period+period)%period;
 const hash=(x:number,y:number,period=128)=>{
  let n=Math.imul(wrap(x,period)+32,73856093)^Math.imul(wrap(y,period)+51,19349663);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
 };
 const noise=(x:number,y:number,period:number)=>{
  const sx=x*period/size,sy=y*period/size,ix=Math.floor(sx),iy=Math.floor(sy);
  const a=sx-ix,b=sy-iy,u=a*a*(3-2*a),v=b*b*(3-2*b);
  const top=hash(ix,iy,period)*(1-u)+hash(ix+1,iy,period)*u;
  const bottom=hash(ix,iy+1,period)*(1-u)+hash(ix+1,iy+1,period)*u;
  return top*(1-v)+bottom*v;
 };
 // Precompute the small periodic pebble catalogue once per tile;
 // the neighbouring lookup never recomputes hashes or trigonometry.
 const stones=packHeight?Array.from({length:256},(_,index)=>{
  const tx=index%16,ty=Math.floor(index/16),selector=hash(tx,ty,16);
  const turn=hash(tx+4,ty+8,16)*Math.PI;
  return {selector,x:8*hash(tx+3,ty+5,16),z:8*hash(tx+5,ty+1,16),
   c:Math.cos(turn),s:Math.sin(turn),rx:.8+1.65*hash(tx+7,ty+11,16),
   rz:.7+1.15*hash(tx+9,ty+2,16),colour:selector>.91?[121,99,58]:selector>.79?[107,99,88]:[92,82,65]};
 }):[];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const soil=noise(x,y,4),clump=noise(x,y,16),fine=noise(x,y,32);
  const grain=(soil-.5)*19+(clump-.5)*24+(fine-.5)*10+(hash(x,y)-.5)*15;
  const cx=Math.floor(x/8),cy=Math.floor(y/8);
  const seed=hash(cx,cy,16),px=2+4*hash(cx+3,cy+5,16),py=2+4*hash(cx+5,cy+1,16);
  const dx=x%8-px,dz=y%8-py,ellipse=dx*dx/2.4+dz*dz/1.2;
  // Tiny, sparse gravel and dry leaf flecks, not white speckle noise.
  const fleck=seed>.70&&ellipse<1;
  const rgb=fleck?(seed>.88?[113,94,57]:[96,88,75]):[73,60,44];
  const relief=fleck?(dz<0?5:-5):0;
  for(let k=0;k<3;k++)data[(y*size+x)*4+k]=Math.round(rgb[k]+grain+relief);
  if(packHeight){
   // Neighbouring jittered cells let gravel cluster and cross the
   // artificial 8 px grid. Rounded irregular footprints and a darker
   // contact ring replace the repetitive rows of equal-size flecks.
   let gravel=0,contact=0,gravelHeight=0,pebble=[96,88,75];
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const tx=cx+i,ty=cy+j,stone=stones[wrap(ty,16)*16+wrap(tx,16)];
    if(stone.selector<.64)continue;
    const ox=x-(tx*8+stone.x),oz=y-(ty*8+stone.z);
    const u=ox*stone.c+oz*stone.s,v=-ox*stone.s+oz*stone.c;
    const d=Math.hypot(u/stone.rx,v/stone.rz);
    const face=Math.max(0,Math.min(1,(1.13-d)/.30));
    contact=Math.max(contact,Math.max(0,1-Math.abs(d-1)/.32)*.16);
    if(face>gravel){
     gravel=face;gravelHeight=Math.max(0,1-d*d)*.37;
     pebble=stone.colour;
    }
   }
   const earth=[73,60,44],clod=(clump-.5)*12+(fine-.5)*8;
   for(let k=0;k<3;k++){
    const dark=(earth[k]+grain+clod)*(1-contact*(1-gravel));
    data[(y*size+x)*4+k]=Math.round(Math.max(0,Math.min(255,dark*(1-gravel)+(pebble[k]+grain*.42)*gravel)));
   }
   // Linear height in the spare byte; no extra texture or sampler.
   const height=.20+.20*soil+.23*clump+.15*fine+gravelHeight;
   data[(y*size+x)*4+3]=Math.round(Math.min(1,height)*255);
  }else data[(y*size+x)*4+3]=255;
 }
 return {size,data};
}
function earthTexture(){
 const {size,data}=earthTexturePixels(true);
 const t=new DataTexture(data,size,size,RGBAFormat,UnsignedByteType);
 t.colorSpace=SRGBColorSpace;t.generateMipmaps=true;t.minFilter=LinearMipmapLinearFilter;
 t.magFilter=LinearFilter;t.needsUpdate=true;return t;
}
function eachTrianglePoint(p:Point[],point:(q:Point)=>void){
 for(let i=1;i+1<p.length;i++){
  const a=p[0],b=p[i],c=p[i+1];
  const signed=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
  if(Math.abs(signed)<1e-10)continue;
  point(a);point(signed>0?b:c);point(signed>0?c:b);
 }
}
export function treePaverFrame(angle:number){
 const right=Math.PI*.5;
 return ((angle+Math.PI*.25)%right+right)%right-Math.PI*.25;
}
function transformPlacement(p:TreeSoilPlacement){
 const c=Math.cos(p.angle),s=Math.sin(p.angle);
 return {
  local(q:Point):Point{const x=q[0]-p.x,z=q[2]-p.z;return [x*c+z*s,q[1],-x*s+z*c];},
  world(q:Point):Point{return [p.x+q[0]*c-q[2]*s,q[1],p.z+q[0]*s+q[2]*c];},
  bounding(h:number){return h*(Math.abs(c)+Math.abs(s));},
 };
}
// CityRelief samples at newly clipped vertices. A bed must follow the
// original donor face, not independently sample a different terrain plane.
// Keep local geometry untouched and apply only this visual projection residual.
export function treeDonorReliefCorrection(point:Point,vertices:SurfaceVertex[],worldPoint:Point=point){
 const [a,b,c]=vertices,dx=b.point[0]-a.point[0],dz=b.point[2]-a.point[2],
  ex=c.point[0]-a.point[0],ez=c.point[2]-a.point[2],det=dx*ez-dz*ex;
 if(Math.abs(det)<1e-12)return 0;
 const px=point[0]-a.point[0],pz=point[2]-a.point[2];
 const wa=(px*ez-pz*ex)/det,wb=(dx*pz-dz*px)/det;
 return a.altitude*(1-wa-wb)+b.altitude*wa+c.altitude*wb-cityAltitude(worldPoint[0],worldPoint[2]);
}
function emitBand(fragment:Fragment,band:BrickBand,positions:number[],uv:number[],codes:number[],st:number[],relief:number[],world:(q:Point)=>Point){
 const points=clipSoilPatch(fragment.poly,band.box);
 if(!points.length)return;
 const [a,b,c]=fragment.vertices;
 const dx=b.point[0]-a.point[0],dz=b.point[2]-a.point[2],ex=c.point[0]-a.point[0],ez=c.point[2]-a.point[2];
 const det=dx*ez-dz*ex;if(Math.abs(det)<1e-12)return;
 const u=band.lengthAxis===0?0:2,v=u===0?2:0;
 const bu=u===0?0:1,bv=1-bu;
 const length=band.box[bu+2]-band.box[bu],units=Math.max(1,Math.round(length/.235));
 eachTrianglePoint(points,q=>{
  const px=q[0]-a.point[0],pz=q[2]-a.point[2];
  const wa=(px*ez-pz*ex)/det,wb=(dx*pz-dz*px)/det,w0=1-wa-wb;
  const placed=world(q);positions.push(...placed);
  relief.push(treeDonorReliefCorrection(q,fragment.vertices,placed));
  uv.push(a.uv[0]*w0+b.uv[0]*wa+c.uv[0]*wb,a.uv[1]*w0+b.uv[1]*wa+c.uv[1]*wb);
  codes.push(a.style[0],a.style[1]*w0+b.style[1]*wa+c.style[1]*wb);
  st.push(units*(q[u]-band.box[bu])/length,(q[v]-band.box[bv])/WIDTH);
 });
}
/** A seam-spanning square remains atomic when neighbouring cells stream
 * out/in. One shared material; at most one mesh for each loaded owner. */
export class SidewalkTreeSoil {
 private readonly roots=new Map<string,Root[]>();
 private readonly owners=new Map<string,Root[]>();
 private readonly cells=new Map<string,Cell>();
 private texture?:DataTexture;
 private material?:MeshStandardMaterial;
 private rimMaterial?:MeshStandardMaterial;
 private createRimMaterial?:()=>MeshStandardMaterial;
 setRimMaterial(create:()=>MeshStandardMaterial){this.createRimMaterial=create;}
 coverage(){
  const out={centers:0,beds:0};
  for(const c of this.cells.values())if(c.visible){out.centers+=c.sidewalkCenters;out.beds+=c.beds;}
  return out;
 }
 constructor(seeds:readonly TreeSoilSeed[],private readonly excluded:Reject=()=>false,cache?:TreePaverFitCache,recoverOwner?:(owner:string)=>boolean|'wide'){
  // An explicitly supplied unknown cache version schedules nothing. A standalone
  // audit omits the cache to exercise the deterministic exhaustive solver.
  const fits=new Map<string,TreePaverFit>();
  if(cache?.version===TREE_PAVER_FIT_VERSION)for(const row of cache.rows){
   const [id,x,z,half,u,v,angle]=row;
   if(id&&[x,z,half,u,v,angle].every(Number.isFinite)&&millimetreSoilHalf(half)&&
      Math.hypot(u,v)<=MAX_WALK_SHIFT+1e-7&&Math.abs(angle)<=Math.PI*.25+1e-7)fits.set(id,row);
  }
  const allOwners=new Map<string,Root[]>();
  const ids=new Set<string>(),positions=new Map<string,TreeSoilSeed[]>(),step=.12;
  const xy=(x:number,z:number)=>`${x}:${z}`;
  for(const seed of seeds){
   if(!seed.id||!Number.isFinite(seed.x)||!Number.isFinite(seed.z)||ids.has(seed.id))continue;
   const x=Math.floor(seed.x/step),z=Math.floor(seed.z/step);
   let same=false;
   for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++)
    if(positions.get(xy(i,j))?.some(t=>Math.hypot(seed.x-t.x,seed.z-t.z)<step))same=true;
   if(same)continue;
   ids.add(seed.id);
   const prior=positions.get(xy(x,z))??[];prior.push(seed);positions.set(xy(x,z),prior);
   const owner=key(seed.x,seed.z),cells=touched(seed.x,seed.z,MAX_RADIUS);
   const root:Root={id:seed.id,x:seed.x,z:seed.z,zone:seed.zone,crown:seed.crown,owner,cells,neighborGap:Infinity};
   const trees=allOwners.get(owner)??[];trees.push(root);allOwners.set(owner,trees);
   const cachedFit=fits.get(seed.id);
   const auditMode=recoverOwner?.(owner),auditRecovery=!!auditMode&&!cachedFit;
   if(cache&&!auditRecovery&&(!cachedFit||cachedFit[1]!==seed.x||cachedFit[2]!==seed.z))continue;
   root.auditRecovery=auditRecovery;root.wideAudit=auditMode==='wide';
   root.cachedFit=cachedFit;
   const selected=this.owners.get(owner)??[];selected.push(root);this.owners.set(owner,selected);
   for(const cell of cells){const list=this.roots.get(cell)??[];list.push(root);this.roots.set(cell,list);}
  }
  // Fixed bisectors keep separate soil/paver footprints from overlapping.
  // Tiny duplicate roots were already removed above; this guards genuine
  // neighboring trunks without changing either position.
  for(const roots of this.owners.values())for(const root of roots){
   const related=touched(root.x,root.z,2*MAX_RADIUS).flatMap(k=>allOwners.get(k)??[]);
   for(const other of related)if(other!==root){
    const span=Math.max(Math.abs(root.x-other.x),Math.abs(root.z-other.z))*.5-.012;
    root.neighborGap=Math.min(root.neighborGap,span);
   }
  }
 }
 collector(cell:string){
  const roots=this.roots.get(cell)??[],fragments=new Map<string,Fragment[]>();
  return {fragments,capture:function*(geo:BufferGeometry,box:Bounds,angle=0){
   const position=geo.getAttribute('position');
   for(const r of roots){
    const rootBox=square(r,MAX_RADIUS);
    if(!intersects(rootBox,box))continue;
    const found=clipDonor({position,index:geo.index,uv:geo.getAttribute('uv'),style:geo.getAttribute('corridorMaterial')},rootBox,angle);
    if(found.length){const list=fragments.get(r.id)??[];list.push(...found);fragments.set(r.id,list);}
    yield;
   }
  }};
 }
 private getMaterial(){
  if(!this.material){
   this.texture=earthTexture();
   this.material=installTreeSoilRelief(new MeshStandardMaterial({map:this.texture,roughness:.97,metalness:0,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  }
  this.material.userData.tiranaDonorRelief=true;
  return this.material;
 }
 private affected(cell:string){
  return new Set([cell,...(this.roots.get(cell)??[]).map(root=>root.owner)]);
 }
 commit(cell:string,group:Object3D,fragments:Map<string,Fragment[]>,visible=true){
  this.removeMesh(this.cells.get(cell));
  this.cells.set(cell,{group,visible,fragments,beds:0,sidewalkCenters:0,recovery:[],byReason:this.emptyReasons()});
  this.affected(cell).forEach(owner=>this.rebuild(owner));
 }
 setVisible(key:string,visible:boolean){
  const c=this.cells.get(key);if(!c||c.visible===visible)return;
  c.visible=visible;this.affected(key).forEach(owner=>this.rebuild(owner));
 }
 private emptyReasons():Record<SoilReason,number>{
  return {'pending-neighbour':0,'park-crossing-or-island':0,'no-whole-square':0,'no-visible-root-clearance':0,'adjacent-tree-clearance':0};
 }
 recoveryInfo(cell:string){return this.cells.get(cell)?.recovery??[];}
 info(cell:string){
  const c=this.cells.get(cell);return c?{beds:c.beds,rejected:{...c.byReason}}:undefined;
 }
 private removeMesh(c?:Cell){
  if(!c)return;
  for(const m of [c.mesh,c.rim])if(m){m.removeFromParent();m.geometry.dispose();}
  c.mesh=undefined;c.rim=undefined;
 }
 evict(cell:string){
  this.removeMesh(this.cells.get(cell));this.cells.delete(cell);
  this.affected(cell).forEach(owner=>this.rebuild(owner));
 }
 private rebuild(owner:string){
  const cell=this.cells.get(owner);if(!cell)return;
  this.removeMesh(cell);cell.beds=0;cell.sidewalkCenters=0;cell.recovery=[];cell.byReason=this.emptyReasons();
  if(!cell.visible)return;
  const positions:number[]=[],uv:number[]=[],rim:number[]=[],rimUV:number[]=[],rimCodes:number[]=[],rimSt:number[]=[],soilRelief:number[]=[],rimRelief:number[]=[];
  const accepted:Array<{id:string;x:number;z:number;half:number;outer:number;offsetX:number;offsetZ:number;angle:number}>=[];
  for(const root of this.owners.get(owner)??[]){
   const original=root.cells.flatMap(k=>this.cells.get(k)?.fragments.get(root.id)??[]);
   if(!original.length){cell.byReason['no-whole-square']++;continue;}
   const centerRadius=.015,centerArea=4*centerRadius*centerRadius;
   const centerParts=original.map(f=>({area:area(clipSoilPatch(f.poly,square(root,centerRadius))),angle:f.angle}))
     .filter(p=>p.area>1e-10).sort((a,b)=>b.area-a.area);
   const centerCovered=centerParts.reduce((n,p)=>n+p.area,0)>=centerArea*.995;
   if(!centerCovered || this.excluded(root,centerRadius)){
    cell.byReason[centerCovered?'park-crossing-or-island':'no-whole-square']++;continue;
   }
   cell.sidewalkCenters++;
   let reason:SoilReason='no-whole-square',painted=false;
   const minHalf=minimumTreeSoilHalf(root.crown),tangent=treePaverFrame(centerParts[0]?.angle??0);
   const axes=Math.abs(tangent)>.07?[0,tangent]:[0];
   const fit=(half:number,angle:number,offsetX=0,offsetZ=0)=>{
    const outer=half+WIDTH,p={x:root.x+offsetX,z:root.z+offsetZ,angle};
    const mapping=transformPlacement(p),reach=mapping.bounding(outer);
    if(touched(p.x,p.z,reach).some(k=>!this.cells.get(k)?.visible)){reason='pending-neighbour';return false;}
    const local=original.map(f=>({fragment:f,poly:f.poly.map(mapping.local)}));
    const outside=square(localOrigin,outer),inner=square(localOrigin,half),expected=4*outer*outer;
    const coverage=local.reduce((n,f)=>n+area(clipSoilPatch(f.poly,outside)),0);
    if(Math.abs(coverage-expected)>Math.max(1e-5,expected*.001))return false;
    if(this.excluded(root,outer,p)){reason='park-crossing-or-island';return false;}
    const turn=Math.cos(angle),bank=Math.sin(angle);
    const localShift=Math.max(Math.abs(offsetX*turn+offsetZ*bank),Math.abs(-offsetX*bank+offsetZ*turn));
    if(half-localShift<minHalf-1e-8){reason='no-visible-root-clearance';return false;}
    if(reach+Math.max(Math.abs(offsetX),Math.abs(offsetZ))>root.neighborGap){reason='adjacent-tree-clearance';return false;}
    if(this.createRimMaterial){
     for(const {fragment,poly} of local){
      const bandFragment={...fragment,poly,vertices:fragment.vertices.map(v=>({...v,point:mapping.local(v.point)}))};
      for(const band of treePaverBands(localOrigin,half))emitBand(bandFragment,band,rim,rimUV,rimCodes,rimSt,rimRelief,mapping.world);
     }
    }
    for(const {poly,fragment} of local)eachTrianglePoint(clipSoilPatch(poly,inner),q=>{
     const placed=mapping.world(q);positions.push(...placed);soilRelief.push(treeDonorReliefCorrection(placed,fragment.vertices));uv.push((q[0]+half)/(2*half),(q[2]+half)/(2*half));
    });
    cell.beds++;accepted.push({id:root.id,x:root.x,z:root.z,half,outer,offsetX,offsetZ,angle});
    return true;
   };
   if(root.cachedFit){
    const [,,,half,u,v,angle]=root.cachedFit;
    // A coordinate match is necessary, not sufficient. The same exact live
    // triangles, visibility, exclusion and clearance guards remain authoritative.
    painted=fit(half,angle,u,v);
   }else if(root.auditRecovery){
    const requiredRadius=minHalf+WIDTH,record={id:root.id,x:root.x,z:root.z,requiredRadius,attempts:0};
    const witness=missingRequiredSoilDisk(root,original.map(f=>f.poly),requiredRadius,tangent);
    // Large-root audit may test a longer footprint only on already paved
    // donor faces and only up to the explicit 1.24 m soil-core diameter.
    // Older roots/cache poses are untouched; border depth is invariant.
    const auditMax=root.wideAudit&&minHalf>.49?.62:.49;
    if(root.cells.some(k=>!this.cells.get(k)?.visible)){
     reason='pending-neighbour';cell.recovery.push({...record,result:'not-ready'});
    }else if(witness){
     cell.recovery.push({...record,...witness,result:'proven-width'});
    }else if(minHalf>auditMax){
     reason='no-visible-root-clearance';cell.recovery.push({...record,result:'proven-root'});
    }else if(root.neighborGap<requiredRadius-1e-3){
     reason='adjacent-tree-clearance';cell.recovery.push({...record,result:'proven-adjacent',available:root.neighborGap});
    }else{
     const survey=Array.from(new Set([0,...centerParts.map(f=>treePaverFrame(f.angle)).filter(a=>Math.abs(a)>.07)
      .map(a=>Number(a.toFixed(7)))]));
     const probe=recoverTreeSoilPose(minHalf,survey,fit,auditMax);
     painted=probe.accepted;
     cell.recovery.push({...record,attempts:probe.attempts,result:painted?'recovered':'bounded-miss',lastGuard:reason});
    }
   }else for(const angle of axes){if(RADII.some(half=>fit(half,angle))){painted=true;break;}}
   if(!root.cachedFit&&!root.auditRecovery&&!painted)probe:for(const angle of axes)for(const half of RADII){
    // Inner-root clearance is measured in the same local coordinates as
    // the proposed paving. Never shift a trunk or trade visible soil away.
    const shift=Math.min(MAX_WALK_SHIFT,half-minHalf);
    if(shift<.025)continue;
    const mapping=transformPlacement({x:0,z:0,angle});
    for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]]){
     const [x,,z]=mapping.world([u*shift,0,v*shift]);
     if(fit(half,angle,x,z)){painted=true;break probe;}
    }
   }
   if(!painted)cell.byReason[reason]++;
  }
  if(!positions.length)return;
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(new Float32Array(positions),3));
  geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));
  geometry.setAttribute('tiranaDonorReliefCorrection',new BufferAttribute(new Float32Array(soilRelief),1));geometry.computeVertexNormals();
  const mesh=new Mesh(geometry,this.getMaterial());
  mesh.name='Tirana:sidewalk-only square tree soil';mesh.receiveShadow=true;
  mesh.userData={treeSoilBeds:cell.beds,treeSoilCenters:accepted,rejected:cell.byReason};
  cell.group.add(mesh);cell.mesh=mesh;
  if(rim.length&&this.createRimMaterial){
   this.rimMaterial??=this.createRimMaterial();
   this.rimMaterial.userData.tiranaDonorRelief=true;
   const g=new BufferGeometry();
   g.setAttribute('position',new BufferAttribute(new Float32Array(rim),3));
   g.setAttribute('uv',new BufferAttribute(new Float32Array(rimUV),2));
   g.setAttribute('corridorMaterial',new BufferAttribute(new Float32Array(rimCodes),2));
   g.setAttribute('treeBrickUv',new BufferAttribute(new Float32Array(rimSt),2));
   g.setAttribute('tiranaDonorReliefCorrection',new BufferAttribute(new Float32Array(rimRelief),1));g.computeVertexNormals();
   cell.rim=new Mesh(g,this.rimMaterial);cell.rim.name='Tirana:single-course tree bed pavers';
   cell.rim.userData.treeSoilRim=true;cell.rim.receiveShadow=true;
   cell.group.add(cell.rim);
  }
 }
 dispose(){
  this.cells.forEach(c=>this.removeMesh(c));this.cells.clear();
  this.material?.dispose();this.rimMaterial?.dispose();this.texture?.dispose();
 }
}
