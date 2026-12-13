import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {selectStreetKioskPilot,mappedKiosks} from './streetKioskPilotPlacement.mjs';
import {kioskPilotArt,compactKioskArt} from './streetKioskPilotArt.mjs';

export class StreetKioskPilotLayer {
 readonly group=new T.Group();
 private dead=false;
 private geometry?:T.BoxGeometry;
 private meshes:T.InstancedMesh[]=[];
 private readonly site:ReturnType<typeof selectStreetKioskPilot>;
 constructor(world:Parameters<typeof selectStreetKioskPilot>[0],places:Parameters<typeof selectStreetKioskPilot>[1],exclude?:(x:number,z:number,pad:number)=>boolean,variant:'nena-tereza'|'myslym-shyri'='nena-tereza'){
  this.site=selectStreetKioskPilot(world,places,exclude,variant);
  this.group.name=variant==='myslym-shyri'?'Tirana: Myslym Shyri kiosk':'Tirana: Sheshi Nënë Tereza kiosk pilot';
  this.group.visible=false;
  if(!this.site)return;
  const {x,z,yaw,cabinet,id,accuracy}=this.site;
  this.group.userData={id,accuracy};
  this.geometry=new T.BoxGeometry(1,1,1);
  const d=new T.Object3D(),tint=new T.Color(),c=Math.cos(yaw),s=Math.sin(yaw),art=kioskPilotArt(variant);
  const y=groundHeight(x,z)+.075,cy=groundHeight(cabinet.x,cabinet.z)+.075;
  for(const key of ['solid','glass','light']){
   const parts=art.filter(p=>p.layer===key);
   if(!parts.length)continue;
   const material=key==='glass'
    ?new T.MeshPhysicalMaterial({roughness:.29,metalness:.02,transparent:true,opacity:.15,depthWrite:false})
    :new T.MeshStandardMaterial({roughness:key==='light'?.48:.72,metalness:.10,emissive:key==='light'?0xb7e9ed:0,emissiveIntensity:key==='light'?.43:0});
   const mesh=new T.InstancedMesh(this.geometry,material,parts.length);
   mesh.name=key;
   mesh.renderOrder=key==='glass'?2:0;
   mesh.receiveShadow=key==='solid';
   parts.forEach((p,i)=>{
    const origin=p.part==='cooler'?cabinet:{x,z};
    d.position.set(origin.x+c*p.x+s*p.z,(p.part==='cooler'?cy:y)+p.y,origin.z-s*p.x+c*p.z);
    d.rotation.set(p.rx,yaw,0,'YXZ');
    d.scale.set(p.w,p.h,p.d);d.updateMatrix();
    mesh.setMatrixAt(i,d.matrix);mesh.setColorAt(i,tint.setHex(p.color));
   });
   mesh.computeBoundingSphere();
   this.meshes.push(mesh);this.group.add(mesh);
  }
 }
 update(viewer?:{x:number;z:number},battery=false){
  if(this.dead||!this.site||!viewer){this.group.visible=false;return;}
  const radius=battery?60:125;
  this.group.visible=(this.site.x-viewer.x)**2+(this.site.z-viewer.z)**2<=radius*radius;
 }
 dispose(){
  if(this.dead)return;this.dead=true;
  for(const mesh of this.meshes){mesh.dispose();(mesh.material as T.Material).dispose();}
  this.geometry?.dispose();this.meshes=[];this.group.clear().removeFromParent();
 }
}

type Booth={id:string;x:number;z:number;yaw:number};
const MAX_VISIBLE=4,MAX_PARTS=128;

/** One shared pool for all additional shop nodes. Stay allocation-free
 * between visibility changes and defer GPU allocation until first use. */
export class StreetKiosks {
 readonly group=new T.Group();
 private sites:Booth[];
 private active:Booth[]=[];
 private geometry?:T.BoxGeometry;
 private batches=new Map<string,T.InstancedMesh>();
 private dead=false;
 private x=Infinity;
 private z=Infinity;
 private battery=false;

 constructor(places:Parameters<typeof mappedKiosks>[0],exclude?:(x:number,z:number,pad:number)=>boolean){
  this.sites=mappedKiosks(places,exclude);
  this.group.name='Tirana · mapped street kiosks';
  this.group.visible=false;
 }

 update(viewer?:{x:number;z:number},battery=false){
  if(this.dead||!viewer){this.group.visible=false;this.x=Infinity;return;}
  if(this.battery===battery&&(this.x-viewer.x)**2+(this.z-viewer.z)**2<16)return;
  this.x=viewer.x;this.z=viewer.z;this.battery=battery;
  const distance=(site:Booth)=>(site.x-this.x)**2+(site.z-this.z)**2;
  const radius=battery?52:110;
  const near=this.sites.filter(site=>distance(site)<radius*radius)
   .sort((a,b)=>distance(a)-distance(b)).slice(0,MAX_VISIBLE);
  this.group.visible=!!near.length;
  if(near.length===this.active.length&&near.every((v,i)=>v===this.active[i]))return;
  this.active=near;
  if(!near.length)return;
  if(!this.geometry){
   this.geometry=new T.BoxGeometry();
   const add=(name:string,material:T.Material,capacity:number)=>{
    const mesh=new T.InstancedMesh(this.geometry!,material,capacity);
    mesh.name=name;mesh.receiveShadow=name==='solid';
    mesh.renderOrder=name==='glass'?2:0;
    this.group.add(mesh);this.batches.set(name,mesh);
   };
   add('solid',new T.MeshStandardMaterial({roughness:.7,metalness:.16}),MAX_VISIBLE*MAX_PARTS);
   add('glass',new T.MeshStandardMaterial({roughness:.19,transparent:true,opacity:.19,depthWrite:false}),MAX_VISIBLE);
   add('light',new T.MeshStandardMaterial({emissive:0xffe4bb,emissiveIntensity:.62}),MAX_VISIBLE);
  }
  this.batches.forEach(mesh=>mesh.count=0);
  const d=new T.Object3D(),tint=new T.Color();
  for(const site of near){
   const {x,z,yaw}=site,c=Math.cos(yaw),s=Math.sin(yaw),base=groundHeight(x,z)+.075;
   for(const part of compactKioskArt(site.id)){
    const mesh=this.batches.get(part.layer)!;
    d.position.set(x+c*part.x+s*part.z,base+part.y,z-s*part.x+c*part.z);
    d.rotation.set(part.rx,yaw,0,'YXZ');
    d.scale.set(part.w,part.h,part.d);d.updateMatrix();
    mesh.setMatrixAt(mesh.count,d.matrix);mesh.setColorAt(mesh.count++,tint.setHex(part.color));
   }
  }
  this.batches.forEach(mesh=>{
   mesh.instanceMatrix.needsUpdate=true;
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
   mesh.computeBoundingSphere();
  });
 }

 dispose(){
  if(this.dead)return;
  this.dead=true;
  this.batches.forEach(mesh=>{mesh.dispose();(mesh.material as T.Material).dispose();});
  this.batches.clear();this.geometry?.dispose();this.active=[];this.sites=[];
  this.group.clear().removeFromParent();
 }
}
