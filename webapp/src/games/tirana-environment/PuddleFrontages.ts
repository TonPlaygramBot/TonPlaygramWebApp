import { InstancedBufferAttribute, DynamicDrawUsage, type BufferGeometry, type WebGLProgramParametersWithUniforms } from 'three';
import { STREET_CELL, streetBuildingGrid } from '../tirana-city-source/footprintIndex.mjs';
import { WORLD } from '../tiranastreets/shared/world.mjs';
import { buildingGround } from '../tirana-east/terrainCore.mjs';

type Point = { x:number; z:number };
type Shell = { p:number[][]; h:number; special?:string; minHeight?:number; holes?:number[][][] };
const range = 48;
const maxProbes = 12;

/** A single bounded vertical reflector for each of the closest wet patches.
 * Selection is on the CPU when the road batch changes. The GPU intersects
 * every reflected ray separately so an edge moves with the eye and ripples.
 */
export class PuddleFrontages {
 private readonly wall:InstancedBufferAttribute;
 private readonly rise:InstancedBufferAttribute;
 private readonly originalWall=new Float32Array(maxProbes*4);
 private readonly originalRise=new Float32Array(maxProbes*4);

 constructor(geometry:BufferGeometry, capacity:number, private buildings:Shell[]=WORLD.buildings){
  this.wall=new InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(DynamicDrawUsage);
  this.rise=new InstancedBufferAttribute(new Float32Array(capacity*4),4).setUsage(DynamicDrawUsage);
  geometry.setAttribute('poolWall',this.wall);
  geometry.setAttribute('poolRise',this.rise);
 }

 update(viewer:Point, selected:readonly Point[], battery:boolean){
  // Both grates and road sites are already sorted nearest first. The rest
  // of the instances always sample the existing environment.
  const n=Math.min(maxProbes,this.wall.count);
  const limit=Math.min(battery?5:n,n,selected.length);
  for(let i=0;i<n;i++){
   this.wall.setXYZW(i,0,0,0,0);
   this.rise.setXYZW(i,0,0,0,0);
   if(i>=limit)continue;
   const p=selected[i],dx=p.x-viewer.x,dz=p.z-viewer.z;
   const d=Math.hypot(dx,dz);
   if(d>.2 && d<(battery?28:46))this.select(i,p,dx/d,dz/d,battery?28:46);
  }
  this.originalWall.set(this.wall.array.subarray(0,n*4));
  this.originalRise.set(this.rise.array.subarray(0,n*4));
  this.upload(n);
 }

 // Keep the existing nearest-first reflection assignments when the view
 // removes intermediate rows. A turn never reruns building intersection.
 pack(rows:Uint16Array,count:number){
  const n=Math.min(count,maxProbes);
  for(let i=0;i<n;i++){
   const j=rows[i]*4;
   if(j>=maxProbes*4){
    this.wall.setXYZW(i,0,0,0,0);
    this.rise.setXYZW(i,0,0,0,0);
   }else{
    const a=this.originalWall,b=this.originalRise;
    this.wall.setXYZW(i,a[j],a[j+1],a[j+2],a[j+3]);
    this.rise.setXYZW(i,b[j],b[j+1],b[j+2],b[j+3]);
   }
  }
  if(n)this.upload(n);
 }

 private upload(n:number){
  for(const a of [this.wall,this.rise]){
   a.clearUpdateRanges();
   a.addUpdateRange(0,n*4);
   a.needsUpdate=true;
  }
 }

 private select(i:number,p:Point,dx:number,dz:number,fade:number){
  const lookup=streetBuildingGrid(this.buildings);
  const x=p.x+dx*range, z=p.z+dz*range;
  const endX=Math.floor(Math.max(x,p.x)/STREET_CELL),endZ=Math.floor(Math.max(z,p.z)/STREET_CELL);
  let nearest=range,startX=0,startZ=0,sx=0,sz=0,shell:Shell|undefined;
  // At most four cells. Repeated footprints across cell edges are harmless.
  for(let a=Math.floor(Math.min(x,p.x)/STREET_CELL);a<=endX;a++){
   for(let b=Math.floor(Math.min(z,p.z)/STREET_CELL);b<=endZ;b++){
    for(const building of lookup(a*STREET_CELL,b*STREET_CELL)){
     if(building.special || (building.minHeight??0)>0 || !Number.isFinite(building.h) || building.h<1)continue;
     let inside=false, hit=nearest, ax=0,az=0,ex=0,ez=0;
     for(let h=-1;h<(building.holes?.length??0);h++){
      const ring=h<0?building.p:building.holes![h];
      if(ring.length<3)continue;
      for(let k=0,j=ring.length-1;k<ring.length;j=k++){
       const left=ring[j],right=ring[k];
       const u=left[0]-p.x,v=left[1]-p.z;
       const du=right[0]-left[0],dv=right[1]-left[1];
       if((left[1]>p.z)!==(right[1]>p.z) && u>du*v/dv)inside=!inside;
       const cross=dx*dv-dz*du;
       if(Math.abs(cross)<1e-6)continue;
       const distance=(u*dv-v*du)/cross;
       if(distance<=.1 || distance>=hit)continue;
       const along=(u*dz-v*dx)/cross;
       if(along<0 || along>1)continue;
       hit=distance;ax=left[0];az=left[1];ex=du;ez=dv;
      }
     }
     if(!inside && hit<nearest){
      nearest=hit;shell=building;
      startX=ax;startZ=az;sx=ex;sz=ez;
     }
    }
   }
  }
  if(!shell)return;
  const length=Math.hypot(sx,sz),base=buildingGround(shell);
  if(!Number.isFinite(base)||!(length>.001))return;
  this.wall.setXYZW(i,startX,startZ,sx/length,sz/length);
  this.rise.setXYZW(i,length,base,base+shell.h,fade);
 }
}

export function bindPuddleFrontages(shader:WebGLProgramParametersWithUniforms){
 const varyings='varying vec4 vPoolWall; varying vec4 vPoolRise;\n';
 shader.vertexShader=varyings+'attribute vec4 poolWall; attribute vec4 poolRise;\n'+shader.vertexShader.replace(
  '#include <begin_vertex>','#include <begin_vertex>\nvPoolWall=poolWall;vPoolRise=poolRise;');
 shader.fragmentShader=varyings+`
 float poolCross(vec2 u,vec2 v){return u.x*v.y-u.y*v.x;}
 vec3 reflectPuddleFrontage(vec3 p,vec3 ray,vec3 sky){
  if(vPoolRise.x<=0. || ray.y<=0.)return sky;
  vec2 tangent=vPoolWall.zw;
  float divisor=poolCross(ray.xz,tangent);
  if(abs(divisor)<.001)return sky;
  vec2 toWall=vPoolWall.xy-p.xz;
  float travel=poolCross(toWall,tangent)/divisor;
  if(travel<=0. || travel>=48.)return sky;
  float u=poolCross(toWall,ray.xz)/divisor;
  float y=p.y+ray.y*travel;
  float margin=min(min(u,vPoolRise.x-u),min(y-vPoolRise.y,vPoolRise.z-y));
  float blur=.045+.009*travel;
  float coverage=smoothstep(-blur,blur,margin)*(1.-smoothstep(38.,48.,travel));
  coverage*=1.-smoothstep(.64*vPoolRise.w,vPoolRise.w,length(cameraPosition.xz-p.xz));
  // Unverified wall finishes stay neutral. Only incident light changes.
  vec3 shadow=mix(sky,vec3(dot(sky,vec3(.213,.715,.072))),.28)*.24;
  return mix(sky,shadow,coverage);
 }
 `+shader.fragmentShader;
}
