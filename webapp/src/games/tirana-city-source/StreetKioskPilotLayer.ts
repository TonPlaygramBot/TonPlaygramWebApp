import * as T from 'three';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {selectStreetKioskPilot} from './streetKioskPilotPlacement.mjs';
import {kioskPilotArt} from './streetKioskPilotArt.mjs';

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
