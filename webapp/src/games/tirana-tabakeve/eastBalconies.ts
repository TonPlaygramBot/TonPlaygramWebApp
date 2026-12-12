import * as T from 'three';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {eastFrontParts,eastFronts,facePoint,type Blocked,type Front,type Piece} from './eastFronts';

type Viewer={x:number;z:number};
const CAPACITY=2700,LOW_CAPACITY=1000;
const plateWidth=.47,plateHeight=.32;
const slotWidth=128,slotHeight=80,across=8;

// All street numbers are retained tags. The enamel frame and mounting
// position are original artwork. One atlas and one indexed batch suffice.
function makePlates(fronts:Front[]){
 const numbered=fronts.filter(f=>f.address);
 if(!numbered.length)return;
 const canvas=document.createElement('canvas');
 const down=Math.ceil(numbered.length/across);
 canvas.width=slotWidth*across;
 canvas.height=slotHeight*down;
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 const slots=new Map<Front,number>();
 numbered.forEach((f,i)=>{
  slots.set(f,i);
  const x=i%across*slotWidth,y=Math.floor(i/across)*slotHeight;
  ctx.fillStyle='#123768';
  ctx.fillRect(x,y,slotWidth,slotHeight);
  ctx.strokeStyle='#f3f3dc';ctx.lineWidth=2.8;
  ctx.strokeRect(x+6,y+6,slotWidth-12,slotHeight-12);
  ctx.fillStyle=ctx.strokeStyle;
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 54px sans-serif';
  ctx.fillText(f.address!,x+slotWidth/2,y+slotHeight/2+3,slotWidth-24);
 });
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const geo=new T.BufferGeometry();
 const count=numbered.length*4;
 const attr=(size:number)=>new T.BufferAttribute(new Float32Array(count*size),size).setUsage(T.DynamicDrawUsage);
 const pos=attr(3),normal=attr(3),uv=attr(2);
 geo.setAttribute('position',pos);geo.setAttribute('normal',normal);geo.setAttribute('uv',uv);
 const indices:number[]=[];
 for(let i=0;i<count;i+=4)indices.push(i,i+1,i+2,i,i+2,i+3);
 geo.setIndex(indices);
 const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({map,roughness:.58}));
 mesh.name='Tirana:Petro-Todi-addresses';mesh.frustumCulled=false;
 mesh.visible=false;
 function show(active:Front[]){
  let cursor=0;
  for(const f of active){
   const slot=slots.get(f);
   if(slot===undefined)continue;
   const e=f.edge;
   const p=facePoint(e,.58,.052);
   for(const [du,dv] of [[0,0],[1,0],[1,1],[0,1]]){
    pos.setXYZ(cursor,p.x+e.nz*(du-.5)*plateWidth,f.base+3.215+(dv-.5)*plateHeight,p.z-e.nx*(du-.5)*plateWidth);
    normal.setXYZ(cursor,e.nx,0,e.nz);
    uv.setXY(cursor,(slot%across+.012+du*.976)/across,1-(Math.floor(slot/across)+.988-dv*.976)/down);
    cursor++;
   }
  }
  geo.setDrawRange(0,cursor*1.5);
  pos.needsUpdate=normal.needsUpdate=uv.needsUpdate=cursor>0;
  mesh.visible=cursor>0;
 }
 return {mesh,show,dispose(){map.dispose();mesh.material.dispose();geo.dispose();mesh.removeFromParent();}};
}

export class EastBalconies {
 readonly group=new T.Group();
 readonly fronts:Front[];
 private mesh?:T.InstancedMesh<T.BoxGeometry,T.MeshStandardMaterial>;
 private plates?:ReturnType<typeof makePlates>;
 private cache=new Map<Front,{near:Piece[];far:Piece[]}>();
 private dummy=new T.Object3D();
 private color=new T.Color();
 private signature='';
 private layout=new Map<string,Front[]>();

 constructor(blocked:Blocked|null){
  this.group.name='Tirana:Petro-Todi-balconies';
  this.fronts=eastFronts(NEIGHBOURHOOD.buildings,blocked);
  for(const f of this.fronts){
   if(!this.layout.has(f.id))this.layout.set(f.id,[]);
   this.layout.get(f.id)!.push(f);
  }
  this.group.visible=false;
 }

 // The legacy shutter model uses a fixed 4 m pitch. Keep it only on
 // adjacent walls where no new storey-aligned bay owns the face.
 keepLegacyEdge(id:string,e:{a:number[];b:number[]}){
  const matches=this.layout.get(id);
  if(!matches)return true;
  const x=(e.a[0]+e.b[0])*.5,z=(e.a[1]+e.b[1])*.5;
  return !matches.some(f=>Math.hypot(x-f.x,z-f.z)<.001);
 }

 private start(){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.82}),CAPACITY);
  mesh.name='Tirana:Petro-Todi-facade-kit';
  mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  this.group.add(mesh);this.mesh=mesh;
  this.plates=makePlates(this.fronts);
  if(this.plates)this.group.add(this.plates.mesh);
  return mesh;
 }

 update(viewer:Viewer,battery:boolean){
  const radius=battery?65:130;
  const closeRadius=battery?25:44;
  if(!this.group.visible&&(viewer.x<540||viewer.x>2210||viewer.z<0||viewer.z>600))return;
  const nearby:{front:Front;index:number;d:number}[]=[];
  this.fronts.forEach((front,index)=>{
   if(Math.abs(viewer.x-front.x)>=radius)return;
   const d=Math.hypot(viewer.x-front.x,viewer.z-front.z);
   if(d<radius)nearby.push({front,index,d});
  });
  nearby.sort((a,b)=>a.d-b.d);
  if(!nearby.length){
   this.group.visible=false;
   this.signature='';this.cache.clear();
   return;
  }
  const key=(battery?'l':'h')+nearby.map(v=>v.index+(v.d<closeRadius?'n':'f')).join(',');
  if(this.signature===key)return;
  this.signature=key;
  const mesh=this.mesh??this.start();
  const limit=battery?LOW_CAPACITY:CAPACITY;
  const keep=new Set<Front>();
  const active:Front[]=[];
  mesh.count=0;
  for(const {front,d} of nearby){
   let cache=this.cache.get(front);
   if(!cache){
    cache={near:eastFrontParts(front,true),far:eastFrontParts(front,false)};
    this.cache.set(front,cache);
   }
   keep.add(front);
   const budget=limit-mesh.count;
   const parts=d<closeRadius&&cache.near.length<=budget?cache.near:cache.far;
   // Never cut a façade mid-balcony when the budget fills.
   if(parts.length>budget)continue;
   active.push(front);
   for(const p of parts){
    this.dummy.position.set(p.x,p.y,p.z);
    this.dummy.rotation.set(0,p.yaw,p.tilt);
    this.dummy.scale.set(p.w,p.h,p.d);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(mesh.count,this.dummy.matrix);
    mesh.setColorAt(mesh.count++,this.color.setHex(p.color));
   }
  }
  for(const f of this.cache.keys())if(!keep.has(f))this.cache.delete(f);
  this.plates?.show(active);
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  this.group.visible=mesh.count>0;
 }
 dispose(){
  this.cache.clear();this.layout.clear();
  this.plates?.dispose();this.plates=undefined;
  if(this.mesh){
   this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();
   this.mesh.removeFromParent();this.mesh=undefined;
  }
  this.group.removeFromParent();
 }
}
