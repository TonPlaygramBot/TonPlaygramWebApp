import * as T from 'three';
import type {Road} from '../tirana-environment/roadSurfaceCore.mjs';
import {urbanDistance} from '../tirana-east/terrainCore.mjs';
import {ROAD_LEVEL} from './sidewalkLevels';

type Cover={x:number;z:number;yaw:number};
export type DrainPool=Cover & {amount:number};
type Placement={site:Cover;owner:T.Group};
type Drain={owner:T.Group;pool:DrainPool;threshold:number};
type Strip={positions:number[];indices:number[]};
// Reuse the street kit's 42% placement on eligible long road records.
// A rendered cover is set dressing, never an assertion of surveyed utilities.
export function fittedCover(road:Road,strip:Strip,start:number) {
 const {a,b}=road,dx=b[0]-a[0],dz=b[1]-a[1];
 if(road.w<3||road.walk||road.tunnel||road.bridge||dx*dx+dz*dz<=36**2)return;
 const x=a[0]+dx*.42,z=a[1]+dz*.42;
 const p=strip.positions,idx=strip.indices;
 // Require support under the centre and rim after intersection cuts.
 for(let k=-1;k<12;k++){
   const u=x+(k<0?0:.4*Math.cos(k*Math.PI/6)),v=z+(k<0?0:.4*Math.sin(k*Math.PI/6));
   let supported=false;
   for(let i=start;i<idx.length;i+=3){
     const ia=3*idx[i],ib=3*idx[i+1],ic=3*idx[i+2];
     const ax=p[ia],az=p[ia+2],bx=p[ib]-ax,bz=p[ib+2]-az,cx=p[ic]-ax,cz=p[ic+2]-az;
     const det=bx*cz-cx*bz;
     if(Math.abs(det)<1e-8)continue;
     const m=((u-ax)*cz-(v-az)*cx)/det,n=((v-az)*bx-(u-ax)*bz)/det;
     if(m>=-1e-6&&n>=-1e-6&&m+n<=1.000001){supported=true;break;}
   }
   if(!supported)return;
 }
 return {x,z,yaw:Math.atan2(dx,dz)};
}
// A single indexed casting. The rolled edge, dark retaining groove and
// outer seat share their boundary vertices. No full disc behind the lid.
function castIron(){
 const positions:number[]=[],colors:number[]=[],normals:number[]=[],indices:number[]=[];
 const color=new T.Color();
 function vertex(x:number,y:number,z:number,tint:number,nx=0,nz=0,gain=1){
   positions.push(x,y,z);
   const scale=127/Math.hypot(nx,1,nz);
   normals.push(Math.round(nx*scale),Math.round(scale),Math.round(nz*scale));
   color.setHex(tint).multiplyScalar(255*gain);
   colors.push(Math.round(color.r),Math.round(color.g),Math.round(color.b));
   return positions.length/3-1;
 }
 const segments=30;
 const center=vertex(0,.002,0,0x525552);
 let previous=0;
 function band(radius:number,y:number,tint:number,slope:number){
   const start=positions.length/3;
   for(let i=0;i<segments;i++){
     const a=i*2*Math.PI/segments,c=Math.cos(a),s=Math.sin(a);
     vertex(c*radius,y,s*radius,tint,slope*c,slope*s,.94+.08*Math.cos(a*7));
     const j=(i+1)%segments;
     if(!previous)indices.push(center,start+j,start+i);
     else indices.push(previous+i,previous+j,start+i,start+i,previous+j,start+j);
   }
   previous=start;
 }
 band(.288,.002,0x30322f,-.16);
 band(.308,.007,0x918575,.11);
 band(.323,.001,0x181b19,.05);
 band(.346,.006,0x80786d,-.12);
 band(.370,0,0x403f3b,.32);

 // Tapered tread with a polished ridge. Tilt the side normals to catch
 // low light even in the absence of a normal map. Hard limit 9 mm.
 for(let row=-3;row<=3;row++)for(const col of [-2,-1,1,2]){
   if(Math.abs(row)===3 && Math.abs(col)===2)continue;
   const x=Math.sign(col)*(Math.abs(col)===1?.059:.177),z=row*.073;
   const slope=(col===-2||col===1)?.31:-.31;
   const start=positions.length/3;
   for(const side of [-1,1]){
     const dx=.049*side;
     vertex(x+dx,.002,z+dx*slope-.014,0x4b4d48,.42*slope,-.42);
     vertex(x+dx*.85,.009,z+dx*.85*slope,0x898a81);
     vertex(x+dx,.002,z+dx*slope+.014,0x4b4d48,-.42*slope,.42);
   }
   for(const i of [0,1,3,3,1,4,1,2,4,4,2,5,0,2,1,3,4,5])indices.push(start+i);
 }
 for(const side of [-1,1]){
   const x=side*.256,i=positions.length/3;
   for(const dx of [-.016,.016])for(const z of [-.036,.036])vertex(x+dx,.003,z,0x171a19);
   indices.push(i,i+1,i+2,i+2,i+1,i+3);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true));
 geometry.setAttribute('normal',new T.Int8BufferAttribute(normals,3,true));
 geometry.setIndex(indices);
 return geometry;
}

// Stable per physical lid, even if the same road loads from another sector.
// Restrict flat pools to the datum streets used in RainPuddles.
function partialBlockage({x,z}:Cover){
 if(urbanDistance(x,z)>0)return;
 let h=Math.imul(Math.round(x*10),73856093)^Math.imul(Math.round(z*10),19349663);
 h=Math.imul(h^(h>>>16),0x45d9f3b);
 const seed=((h^(h>>>16))>>>0)/4294967296;
 return seed<.32 ? .12+seed*.7 : undefined;
}

// Small asymmetric folds gathered on one side of the slots. This geometry
// is shared by all local blockages and only created during a downpour.
function leafClump(){
 const positions:number[]=[],colors:number[]=[];
 const leaves=[
   [-.13,-.09,.32,.068,0x83532e],[-.09,-.13,-.61,.059,0x9a7939],
   [-.14,-.05,1.45,.055,0x62643a],[-.04,-.09,.85,.047,0x716638],
   [-.11,-.08,2.04,.061,0xa38745],[.06,-.17,-.82,.047,0x73502e]
 ];
 leaves.forEach(([x,z,angle,length,tint],i)=>{
   const c=Math.cos(angle),s=Math.sin(angle),color=new T.Color(tint);
   const corner=(u:number,v:number,y=0)=>{
     positions.push(x+length*(c*u-s*v),y+i*.001,z+length*(s*u+c*v));
     colors.push(color.r,color.g,color.b);
   };
   for(const side of [-1,1]){
     corner(-side,0);corner(-.18,side*.43);corner(0,0,.004);
     corner(0,0,.004);corner(-.18,side*.43);corner(side,0);
   }
 });
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.computeVertexNormals();
 return geometry;
}

// One lazy draw shared by all loaded districts. Store coordinates with
// their owner so a cancelled or evicted district cannot leave floating lids.
export class StreetCovers{
 private drains:Drain[]=[];
 private pools:DrainPool[]=[];
 private leaves?:T.InstancedMesh;
 private runoff=0;
 private rainAt?:number;
 private lastInflow=0;
 private owners=new Map<T.Group,Cover[]>();
 private mesh?:T.InstancedMesh;
 private x=Infinity;private z=Infinity;private battery?:boolean;
 private matrix=new T.Matrix4();
 private placed:Placement[]=[];
 constructor(private group:T.Group){}
 visibilityChanged(owner:T.Group){
   if(this.owners.has(owner))this.x=Infinity;
 }
 add(owner:T.Group,covers:Cover[]){
   if(!covers.length)return;
   this.owners.set(owner,covers);this.x=Infinity;
 }
 remove(owner:T.Group){
   if(!this.owners.delete(owner))return;
   this.x=Infinity;
   if(this.drains.some(d=>d.owner===owner)){
     this.drains=this.drains.filter(d=>d.owner!==owner);
     this.refreshPools();
   }
 }
 /** One bounded catchment follows the game's clock, even away from any
  * loaded roads. A single rain spike cannot charge it across an idle gap.
  * Return a live list reused by RainPuddles, with no per-frame allocations. */
 updateDrainage(seconds:number,rain:number):readonly DrainPool[]{
   const dt=this.rainAt===undefined ? 0 : seconds-this.rainAt;
   this.rainAt=seconds;
   const inflow=T.MathUtils.smoothstep(rain,.52,.95);
   if(dt<0)this.runoff=0;
   else if(dt>0){
     const target=Math.min(this.lastInflow,inflow);
     this.runoff+=(target-this.runoff)*-Math.expm1(-dt/(target>this.runoff ? 11 : 23));
   }
   this.lastInflow=inflow;
   this.refreshPools();
   return this.pools;
 }
 private refreshPools(){
   let count=0,changed=false;
   if(this.runoff>.12)for(const {pool,owner,threshold} of this.drains){
     if(!owner.visible || this.runoff<=threshold)continue;
     pool.amount=T.MathUtils.smoothstep(this.runoff,threshold,1);
     if(this.pools[count]!==pool)changed=true;
     this.pools[count++]=pool;
   }
   if(!changed && count===this.pools.length)return;
   this.pools.length=count;
   if(!count){if(this.leaves)this.leaves.visible=false;return;}
   if(!this.leaves){
     const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.82});
     this.leaves=new T.InstancedMesh(leafClump(),material,24);
     this.leaves.name='Career · rain trapped leaves';
     this.leaves.receiveShadow=true;
     this.leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);
     this.group.add(this.leaves);
   }
   const mesh=this.leaves;
   for(let i=0;i<count;i++){
     const p=this.pools[i];
     mesh.setMatrixAt(i,this.matrix.makeRotationY(p.yaw+p.x+p.z).setPosition(p.x,ROAD_LEVEL+.012,p.z));
   }
   mesh.count=count;mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
 }
 update(viewer:{x:number;z:number},battery:boolean){
   if(this.battery===battery&&(viewer.x-this.x)**2+(viewer.z-this.z)**2<16)return;
   this.x=viewer.x;this.z=viewer.z;this.battery=battery;
   const distance=(p:Cover)=>(this.x-p.x)**2+(this.z-p.z)**2;
   const near:Placement[]=[],range=battery?44:72;
   for(const [owner,list] of this.owners)if(owner.visible)for(const site of list)if(distance(site)<range**2)near.push({site,owner});
   if(!near.length){
     if(this.mesh)this.mesh.visible=false;
     this.placed.length=this.drains.length=0;
     this.refreshPools();return;
   }
   if(!this.mesh){
     const material=new T.MeshStandardMaterial({metalness:.49,roughness:.66,vertexColors:true});
     material.userData.environmentSurface=true;
     material.userData.wallFinish='metal';
     this.mesh=new T.InstancedMesh(castIron(),material,24);
     this.mesh.name='Career · cast iron street kit';
     this.mesh.receiveShadow=true;this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
     this.group.add(this.mesh);
   }
   const mesh=this.mesh;
   const placed:Placement[]=[];
   near.sort((a,b)=>distance(a.site)-distance(b.site));
   for(const candidate of near){
     const p=candidate.site;
     if(placed.some(({site:q})=>(p.x-q.x)**2+(p.z-q.z)**2<4))continue;
     placed.push(candidate);
     if(placed.length===(battery?10:24))break;
   }
   // Distance decides the winners. Stable world order keeps immutable
   // sites in the same GPU slots even as the viewer drives past them.
   placed.sort((a,b)=>a.site.x-b.site.x||a.site.z-b.site.z);
   const previous=this.drains;
   this.drains=[];
   let moved=false;
   for(let i=0;i<placed.length;i++){
     const {site:p,owner}=placed[i];
     if(this.placed[i]?.site!==p){
       mesh.setMatrixAt(i,this.matrix.makeRotationY(p.yaw).setPosition(p.x,ROAD_LEVEL+.002,p.z));
       moved=true;
     }
     const threshold=partialBlockage(p);
     if(threshold!==undefined){
       // RainPuddles updates its transforms only when a drain appears or
       // leaves. Retain identity and order when the camera passes a lid.
       const known=previous.find(d=>d.owner===owner && d.pool.x===p.x && d.pool.z===p.z && d.pool.yaw===p.yaw);
       this.drains.push(known??{owner,threshold,pool:{x:p.x,z:p.z,yaw:p.yaw,amount:0}});
     }
   }
   const resized=mesh.count!==placed.length;
   mesh.count=placed.length;mesh.visible=true;this.placed=placed;
   if(moved)mesh.instanceMatrix.needsUpdate=true;
   if(moved||resized)mesh.computeBoundingSphere();
   this.refreshPools();
 }
 dispose(){
   this.owners.clear();this.placed.length=this.drains.length=this.pools.length=0;
   for(const mesh of [this.mesh,this.leaves])if(mesh){
     mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();
     (mesh.material as T.Material).dispose();
   }
   this.mesh=this.leaves=undefined;
 }
}
