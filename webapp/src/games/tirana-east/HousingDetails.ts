import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {CellWorkQueue} from '../tirana-neighbourhood/cellWorkQueue.mjs';
import {studentEntrance,residenceNumber,studentPlinth} from './studentResidences';
import {houseFace,houseGrid,housingProfile,mappedHouseRoof} from './housingCore.mjs';
import {RURAL_HOUSE_IDS} from './ruralData.mjs';
import {buildingGround} from './terrainCore.mjs';
import type {StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import {houseMaterial,markHousePart} from './houseFinish';
import {setRacingWindowLight} from '../tirana-environment/windowLighting';
import {modelGeometry,ROOFS} from './blenderModels';
import {ECONOMY_RESIDENCE_IDS} from '../tiranastreets/street-career/cityEconomyDefinitions.mjs';
// The axis-aligned house and residence kits have separate rear faces for the
// panes, frames, sill and shutters, 0–8 cm off the plaster. Seat those faces
// 1 cm inside and leave their hidden triangles out of the streamed batch.
// The cache contains only CPU templates. Every placed mesh owns its copy.
const mountedParts=new Map<string,{p:number[];n:number[];c:number[]}>();
function mountedHousePart(id:string){
 let part=mountedParts.get(id);
 if(!part){
  part={p:[],n:[],c:[]};
  const source=modelGeometry(id);
  const recess=id==='campus-entry'?.08001:.06001;
  const modern=id==='campus-modern-bay';
  const p=source.getAttribute('position'),n=source.getAttribute('normal'),c=source.getAttribute('color');
  for(let i=0;i<p.count;i+=3){
   if(n.getZ(i)<-.999&&p.getZ(i)<=recess)continue;
   for(let j=i;j<i+3;j++){
    let y=p.getY(j),z=p.getZ(j);
    // Modern residence balusters used to float ahead of the sill and
    // stop 12.5 mm below the top rail. Keep the rail inside both piers.
    if(modern&&z>.65){
     z-=.095;
     if(Math.abs(y+.44)<.0001)y=-.415;
    }
    part.p.push(p.getX(j),y,z>=0&&z<=recess?-.01:z);
    part.n.push(n.getX(j),n.getY(j),n.getZ(j));
    part.c.push(c.getX(j),c.getY(j),c.getZ(j));
   }
  }
  source.dispose();
  mountedParts.set(id,part);
 }
 return new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(part.p,3))
  .setAttribute('normal',new T.Float32BufferAttribute(part.n,3))
  .setAttribute('color',new T.Float32BufferAttribute(part.c,3));
}
export function housingGeometry(b:any,streamed=false){
 const profile=housingProfile(b);if(!profile)return new T.BufferGeometry();
 const parts:T.BufferGeometry[]=[],base=buildingGround(b);
 const grid=houseGrid(b,profile);
 const place=(id:string,x:number,y:number,z:number,yaw=0,scale=1,scaleY=1)=>{
  const mounted=grid&&(id===profile.bay||id==='house-door')||id.startsWith('campus-');
  const g=mounted?mountedHousePart(id):modelGeometry(id);
  if(streamed&&mounted)markHousePart(g,id,Math.round(x*13+y*17+z*7));
  g.scale(scale,scaleY,1).rotateY(yaw).translate(x,y+base,z);parts.push(g);
 };
 // Standalone previews still own the complete kit. In gameplay the
 // district batch already carries matching pitched roofs at every LOD.
 const roof=ROOFS[b.id];
 if(roof&&!(streamed&&mappedHouseRoof(b)))place('roof-'+b.id,roof.x,0,roof.z);
 const edges=facadeEdges(b.p),front=edges.filter(e=>e.length>4).sort((a,b)=>b.length-a.length)[0];
 const campus=profile.kind==='campus';
 const entry=campus?studentEntrance(b.id,edges):undefined;
 const doorway=entry??front;
 for(const edge of edges){
  const face=grid&&houseFace(grid,edge.length,edge===front);
  const cols=face?.columns??Math.floor(edge.length/profile.spacing);if(!cols)continue;
  const levels=grid?.levels??Math.max(1,Math.round(b.levels||b.h/3.2)),floor=b.h/levels;
  // Godina 16 has a grey ground storey beneath pale upper walls.
  if(String(b.id)==='174188545')parts.push(studentPlinth(edge,floor).translate(0,base,0));
  for(let j=0;j<levels;j++)for(let i=0;i<cols;i++){
   // The modern fin spans a full 3.2 m floor. Its former 1.90 m
   // mounting height projected 30 cm above the roof on both residences.
   const centre=campus&&profile.modern?floor/2:grid?.centre??profile.windowHeight;
   const u=(i+.5)*edge.length/cols,y=j*floor+centre;
   if(!grid&&y+1.3>b.h)continue;
   if(j===0){
    if(!campus&&i===(face?.entry??Math.floor(cols/2))&&edge===front)continue;
    // An entrance can split a wall into two edges. Leave space on both
    // of them, also when an even number of bays straddles the canopy.
    if(campus&&doorway&&Math.hypot(edge.a[0]+edge.ux*u-doorway.x,
       edge.a[1]+edge.uz*u-doorway.z)<1.75+(profile.modern?1.52:.9))continue;
   }
   const bay=profile.colourful?['campus-yellow-bay','campus-red-bay','campus-green-bay'][(i+j)%3]:profile.bay;
   const offset=grid||campus?0:.04;
   place(bay,edge.a[0]+edge.ux*u+edge.nx*offset,y,edge.a[1]+edge.uz*u+edge.nz*offset,edge.yaw,face?.scaleX,grid?.scaleY);
   if(RURAL_HOUSE_IDS.has(String(b.id))&&edge===front&&j===1&&i%2===0&&edge.length/cols>3.2)
    place('villa-balcony',edge.a[0]+edge.ux*u,j*floor,edge.a[1]+edge.uz*u,Math.atan2(edge.nx,edge.nz));
  }
 }
 if(doorway){
  const {x,z,yaw}=doorway;
  place(campus?'campus-entry':'house-door',x,0,z,yaw,1,grid?.doorScale);
  const sign=entry&&residenceNumber(b.name??'');
  if(sign)parts.push(sign.rotateY(yaw).translate(x,base,z));
 }
 if(streamed)for(const part of parts)if(!part.hasAttribute('cityBay'))markHousePart(part);
 const merged=parts.length?mergeGeometries(parts,false):new T.BufferGeometry();parts.forEach(g=>g.dispose());return merged||new T.BufferGeometry();
}
/** One batch per nearby 240 m cell; distant massing uses the building shells. */
export class HousingDetails {
 // The shell paints this grid before the cell finishes streaming. Keep
 // ownership stable across LOD changes and omit excluded economy homes.
 readonly fittedHouses=new Set<string>();
 readonly group=new T.Group();
 private readonly plain=new T.MeshStandardMaterial({vertexColors:true,roughness:.78});
 private readonly detailed:T.MeshStandardMaterial;
 setNightWindows(){setRacingWindowLight(this.detailed);}
 private get finish(){return this.battery?this.plain:this.detailed;}
 private cells=new Map<string,{x:number;z:number;buildings:any[];mesh?:T.Mesh}>();private jobs=new CellWorkQueue();private viewer={x:Infinity,z:Infinity};private battery?:boolean;private dead=false;
 constructor(buildings:any[]=WORLD.buildings,weather?:StreetGlassWeather){
  this.detailed=houseMaterial(weather);
  buildings=buildings.filter(b=>!ECONOMY_RESIDENCE_IDS.has(String(b.id)));
  this.group.name='Tirana:Blender-private-houses-and-Studenti';
  for(const b of buildings){
    const profile=housingProfile(b);
    if(!profile)continue;
    // Campus wings own their glass and entry too, including the surveyed
    // entrances at split vertices. Suppress the duplicate generic door.
    if(profile.kind==='campus'||houseGrid(b,profile))this.fittedHouses.add(String(b.id));
    const x=b.p.reduce((s:number,p:number[])=>s+p[0]/b.p.length,0),z=b.p.reduce((s:number,p:number[])=>s+p[1]/b.p.length,0),key=`${Math.floor(x/240)}:${Math.floor(z/240)}`;if(!this.cells.has(key))this.cells.set(key,{x,z,buildings:[]});this.cells.get(key)!.buildings.push(b);}
 }
 private *build(cell:{buildings:any[];mesh?:T.Mesh}){
  const parts:T.BufferGeometry[]=[];
  try{
   for(const b of cell.buildings){
    const part=housingGeometry(b,true);
    if(part.hasAttribute('position'))parts.push(part);
    else part.dispose();
    yield;
   }
   const geo=parts.length?mergeGeometries(parts,false):null;
   if(geo){
    // The player can switch quality while this job is in flight.
    cell.mesh=new T.Mesh(geo,this.finish);
    cell.mesh.castShadow=true;
    cell.mesh.receiveShadow=true;
    this.group.add(cell.mesh);
   }
  }finally{
   parts.forEach(g=>g.dispose());
  }
 }
 update(viewer?:{x:number;z:number},battery=false){
  if(!viewer||this.dead)return;
  const changed=this.battery!==battery;
  if(changed||Math.hypot(viewer.x-this.viewer.x,viewer.z-this.viewer.z)>30){
   this.viewer={...viewer};
   this.battery=battery;
   const distance=(c:{x:number;z:number})=>Math.hypot(c.x-viewer.x,c.z-viewer.z);
   const selected=[...this.cells.values()].filter(c=>distance(c)<(battery?280:550))
     .sort((a,b)=>distance(a)-distance(b));
   const visible=new Set(selected);
   this.jobs.sync(selected.filter(c=>!c.mesh).map(c=>({key:`${c.x}:${c.z}`,create:()=>this.build(c)})));
   for(const c of this.cells.values()){
    if(!c.mesh)continue;
    if(distance(c)>1000){
     c.mesh.geometry.dispose();
     c.mesh.removeFromParent();
     c.mesh=undefined;
    }else{
     if(changed)c.mesh.material=this.finish;
     c.mesh.visible=visible.has(c);
    }
   }
  }
  this.jobs.run(battery?1:2,60);
 }
 retire(){this.dead=true;this.jobs.dispose();}
 dispose(){
  this.retire();
  for(const c of this.cells.values())c.mesh?.geometry.dispose();
  this.cells.clear();
  this.fittedHouses.clear();
  this.plain.dispose();
  this.detailed.dispose();
  this.group.clear();
  this.group.removeFromParent();
 }
}
