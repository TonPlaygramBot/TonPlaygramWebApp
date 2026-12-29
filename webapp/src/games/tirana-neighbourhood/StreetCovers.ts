import * as T from 'three';
import type {Road} from '../tirana-environment/roadSurfaceCore.mjs';
import {ROAD_LEVEL} from './sidewalkLevels';

type Cover={x:number;z:number;yaw:number};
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

// One lazy draw shared by all loaded districts. Store coordinates with
// their owner so a cancelled or evicted district cannot leave floating lids.
export class StreetCovers{
 private owners=new Map<T.Group,Cover[]>();
 private mesh?:T.InstancedMesh;
 private x=Infinity;private z=Infinity;private battery?:boolean;
 private matrix=new T.Matrix4();
 constructor(private group:T.Group){}
 add(owner:T.Group,covers:Cover[]){
   if(!covers.length)return;
   this.owners.set(owner,covers);this.x=Infinity;
 }
 remove(owner:T.Group){if(this.owners.delete(owner))this.x=Infinity;}
 update(viewer:{x:number;z:number},battery:boolean){
   if(this.battery===battery&&(viewer.x-this.x)**2+(viewer.z-this.z)**2<16)return;
   this.x=viewer.x;this.z=viewer.z;this.battery=battery;
   const distance=(p:Cover)=>(this.x-p.x)**2+(this.z-p.z)**2;
   const near:Cover[]=[],range=battery?44:72;
   for(const [owner,list] of this.owners)if(owner.visible)for(const site of list)if(distance(site)<range**2)near.push(site);
   if(!near.length){if(this.mesh)this.mesh.visible=false;return;}
   if(!this.mesh){
     const material=new T.MeshStandardMaterial({metalness:.49,roughness:.66,vertexColors:true});
     this.mesh=new T.InstancedMesh(castIron(),material,24);
     this.mesh.name='Career · cast iron street kit';
     this.mesh.receiveShadow=true;this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
     this.group.add(this.mesh);
   }
   const mesh=this.mesh;
   const placed:Cover[]=[];
   near.sort((a,b)=>distance(a)-distance(b));
   for(const p of near){
     if(placed.some(q=>(p.x-q.x)**2+(p.z-q.z)**2<4))continue;
     mesh.setMatrixAt(placed.length,this.matrix.makeRotationY(p.yaw).setPosition(p.x,ROAD_LEVEL+.002,p.z));
     placed.push(p);if(placed.length===(battery?10:24))break;
   }
   mesh.count=placed.length;mesh.visible=true;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();
 }
 dispose(){
   this.owners.clear();
   if(!this.mesh)return;
   this.mesh.removeFromParent();this.mesh.dispose();this.mesh.geometry.dispose();
   (this.mesh.material as T.Material).dispose();this.mesh=undefined;
 }
}
