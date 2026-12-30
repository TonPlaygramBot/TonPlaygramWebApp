import * as T from 'three';
import type {Road} from '../tirana-environment/roadSurfaceCore.mjs';
import {urbanDistance} from '../tirana-east/terrainCore.mjs';
import {ROAD_LEVEL} from './sidewalkLevels';

type Cover={x:number;z:number;yaw:number};
export type DrainPool=Cover & {amount:number};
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
function castIron(){
 const positions:number[]=[],colors:number[]=[],normals:number[]=[];
 const part=(geo:T.BufferGeometry,tint:number)=>{
   const color=new T.Color(tint),p=geo.getAttribute('position'),n=geo.getAttribute('normal');
   for(let i=0;i<(geo.index?.count??p.count);i++){
     const j=geo.index?.getX(i)??i;
     positions.push(p.getX(j),p.getY(j),p.getZ(j));
     normals.push(n.getX(j),n.getY(j),n.getZ(j));colors.push(color.r,color.g,color.b);
   }
   geo.dispose();
 };
 const ring=(r:number,R:number,y:number,tint:number)=>part(new T.RingGeometry(r,R,36).rotateX(-Math.PI/2).translate(0,y,0),tint);
 part(new T.CircleGeometry(.37,36).rotateX(-Math.PI/2),0x202221);
 ring(.349,.37,.002,0x5a5046);ring(.327,.348,.004,0x74695a);
 part(new T.CircleGeometry(.314,36).rotateX(-Math.PI/2).translate(0,.003,0),0x404240);
 ring(.301,.314,.006,0x786e62);
 for(let i=-4;i<=4;i++){
   const x=i*.058;
   part(new T.BoxGeometry(.021,.006,2*Math.sqrt(.077-x*x)).translate(x,.006,0),0x676964);
 }
 for(const side of [-1,1])part(new T.BoxGeometry(.047,.003,.062).translate(side*.269,.005,0),0x191c1a);
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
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
 constructor(private group:T.Group){}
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
   const previous=this.drains;
   this.drains=[];
   const near:{site:Cover;owner:T.Group}[]=[],range=battery?44:72;
   for(const [owner,list] of this.owners)if(owner.visible)for(const site of list)if(distance(site)<range**2)near.push({site,owner});
   if(!near.length){if(this.mesh)this.mesh.visible=false;this.refreshPools();return;}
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
   const placed:Cover[]=[];
   near.sort((a,b)=>distance(a.site)-distance(b.site));
   for(const {site:p,owner} of near){
     if(placed.some(q=>(p.x-q.x)**2+(p.z-q.z)**2<4))continue;
     mesh.setMatrixAt(placed.length,this.matrix.makeRotationY(p.yaw).setPosition(p.x,ROAD_LEVEL+.002,p.z));
     const threshold=partialBlockage(p);
     if(threshold!==undefined){
       // RainPuddles updates its transforms only when a drain appears or
       // leaves. Retain identity and order when the camera passes a lid.
       const known=previous.find(d=>d.owner===owner && d.pool.x===p.x && d.pool.z===p.z && d.pool.yaw===p.yaw);
       this.drains.push(known??{owner,threshold,pool:{x:p.x,z:p.z,yaw:p.yaw,amount:0}});
     }
     placed.push(p);if(placed.length===(battery?10:24))break;
   }
   this.drains.sort((a,b)=>a.pool.x-b.pool.x||a.pool.z-b.pool.z);
   mesh.count=placed.length;mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
   this.refreshPools();
 }
 dispose(){
   this.owners.clear();this.drains.length=this.pools.length=0;
   for(const mesh of [this.mesh,this.leaves])if(mesh){
     mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();
     (mesh.material as T.Material).dispose();
   }
   this.mesh=this.leaves=undefined;
 }
}
