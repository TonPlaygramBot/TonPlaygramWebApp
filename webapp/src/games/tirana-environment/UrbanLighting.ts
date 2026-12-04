import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {BUSINESS_SIGNS} from '../tirana-city-source/businessSignRegistry.mjs';
import * as T from 'three';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {LAMPS} from './urbanLampRegistry.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {localLampStrength,urbanLightLevel,URBAN_NIGHT_LAMPS as night} from './urbanLightingCore.mjs';
/** A fixed light pool bounds shader cost. Lamps and bulbs are instanced; only
 * nearby fixtures illuminate surfaces, with no per-lamp shadow maps. */
export class UrbanLighting {
 readonly group=new T.Group();
 private near=nearbyIndex(LAMPS);
 private shops=nearbyIndex([...STREET_LIFE.storefronts,...NEIGHBOURHOOD.storefronts,...BUSINESS_SIGNS]);
 private unit=new T.BoxGeometry(1,1,1);
 private tapered=new T.CylinderGeometry(.35,.5,1,8);
 private steel=new T.MeshStandardMaterial({color:0x424b4f,metalness:.72,roughness:.42});
 private bulb=new T.MeshStandardMaterial({color:0xffecd2,emissive:0xffdeb2,emissiveIntensity:0,roughness:.3});
 private shafts=new T.InstancedMesh(this.tapered,this.steel,280);
 private poles=new T.InstancedMesh(this.unit,this.steel,560);
 private bulbs=new T.InstancedMesh(this.unit,this.bulb,280);
 private crownSteel=new T.MeshStandardMaterial({color:0x9aa5a8,metalness:.68,roughness:.42});
 private crownShafts=new T.InstancedMesh(this.tapered,this.crownSteel,24);
 private crownArms=new T.InstancedMesh(this.unit,this.crownSteel,24*16);
 private crownHeads=new T.InstancedMesh(new T.SphereGeometry(.5,10,6),this.steel,24*8);
 private crownBulbs=new T.InstancedMesh(this.unit,this.bulb,24*8);
 private lights=Array.from({length:8},()=>new T.PointLight(0xffdfb1,0,night.streetRange,2));
 private shopLights=Array.from({length:2},()=>new T.PointLight(0xffdda9,0,night.shopRange,2));
 private dummy=new T.Object3D();private last=-Infinity;private dead=false;
 constructor(blocked?: (x:number,z:number,pad:number)=>boolean){
  if(blocked)this.near=nearbyIndex(LAMPS.filter(p=>!blocked(p.x,p.z,.15)));
  this.group.name='Tirana:street-and-business-lighting';
  this.group.userData={lampCount:LAMPS.length,placement:'Map nodes first; estimated road lighting retained where not mapped',maxLocalLights:10};
  this.bulb.userData.environmentLight='street';this.bulb.userData.nightIntensity=3.2;
  this.shafts.name='Tapered street lamp poles';this.poles.name='Street lamp arms and housings';this.bulbs.name='Street lamp luminaires';
  for(const m of [this.shafts,this.poles,this.bulbs,this.crownShafts,this.crownArms,this.crownHeads,this.crownBulbs]){m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(m);}
  this.shafts.castShadow=true;this.shafts.receiveShadow=true;this.poles.receiveShadow=true;
  for(const light of this.lights){light.userData.environmentLight='street';light.userData.nightIntensity=night.streetIntensity;this.group.add(light);}
  for(const light of this.shopLights){light.userData.environmentLight='business';light.userData.nightIntensity=night.shopIntensity;this.group.add(light);}
 }
 update(viewer:{x:number;z:number},seconds:number,battery=false,environment?:{night?:number;daylight?:number;hour?:number}){
  if(this.dead)return;
  if(seconds>=this.last&&seconds-this.last<.3){if(environment)this.applyLampLevel(environment);return;}
  this.last=seconds;
  const selected=this.near(viewer,battery?200:480,battery?90:280);this.shafts.count=0;this.poles.count=0;this.bulbs.count=0;
  this.crownShafts.count=0;this.crownArms.count=0;this.crownHeads.count=0;this.crownBulbs.count=0;
  const box=(mesh:T.InstancedMesh,x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,tilt=0)=>{
   this.dummy.position.set(x,y,z);this.dummy.scale.set(w,h,d);this.dummy.rotation.set(0,yaw,tilt,'YXZ');this.dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,this.dummy.matrix);
  };
  for(const p of selected){
   const nx=Math.cos(p.yaw),nz=-Math.sin(p.yaw),base=groundHeight(p.x,p.z);
   if(p.style==='lana-boulevard-crown'&&this.crownShafts.count<24){
    const h=p.height;
    box(this.crownShafts,p.x,base+h/2+.03,p.z,.25,h,.25,0);
    for(let i=0;i<8;i++){
      const yaw=p.yaw+i*Math.PI/4, x=Math.cos(yaw),z=-Math.sin(yaw);
      box(this.crownArms,p.x+x*.49,base+h+.17,p.z+z*.49,1.07,.066,.066,yaw,.28);
      box(this.crownArms,p.x+x*.83,base+h+.32,p.z+z*.83,.31,.04,.04,yaw,.12);
      box(this.crownHeads,p.x+x*1.13,base+h+.33,p.z+z*1.13,.48,.11,.26,yaw);
      box(this.crownBulbs,p.x+x*1.13,base+h+.273,p.z+z*1.13,.22,.014,.13,yaw);
    }
    continue;
   }
   const h=p.height||6.4;
   box(this.shafts,p.x,base+h/2+.03,p.z,.17,h,.17,0);
   box(this.poles,p.x+nx*.7,base+h-.04,p.z+nz*.7,1.5,.085,.085,p.yaw);
   box(this.poles,p.x+nx*1.35,base+h-.10,p.z+nz*1.35,.62,.12,.28,p.yaw);
   box(this.bulbs,p.x+nx*1.35,base+h-.17,p.z+nz*1.35,.51,.018,.22,p.yaw);
  }
  for(const mesh of [this.shafts,this.poles,this.bulbs,this.crownShafts,this.crownArms,this.crownHeads,this.crownBulbs])mesh.instanceMatrix.needsUpdate=true;this.shafts.castShadow=!battery;
  this.lights.forEach((light,i)=>{
   const p=selected[i],strength=p&&i<(battery?2:8)?localLampStrength(Math.hypot(p.x-viewer.x,p.z-viewer.z)):0;
   light.userData.lightAvailable=strength>0;light.userData.nightIntensity=night.streetIntensity*strength;
   if(!strength)light.intensity=0;
   if(p){
    const crown=p.style==='lana-boulevard-crown';
    const reach=crown?0:1.35;
    light.position.set(p.x+Math.cos(p.yaw)*reach,groundHeight(p.x,p.z)+(crown?p.height:(p.height||6.4)-.35),p.z-Math.sin(p.yaw)*reach);
   }
  });
  const shops=this.shops(viewer,35,battery?1:2);
  this.shopLights.forEach((light,i)=>{const p=shops[i];light.userData.lightAvailable=!!p;if(!p)light.intensity=0;if(p)light.position.set(p.x+Math.sin(p.yaw)*.9,groundHeight(p.x,p.z)+2.3,p.z+Math.cos(p.yaw)*.9);});
  if(environment)this.applyLampLevel(environment);
 }
 /** November owns these emitters. Do not wait for the generic scene scan. */
 private applyLampLevel(environment:{night?:number;daylight?:number;hour?:number}){
  const street=urbanLightLevel(environment,'street'),business=urbanLightLevel(environment,'business');
  this.bulb.emissiveIntensity=street*this.bulb.userData.nightIntensity;
  for(const light of this.lights)light.intensity=light.userData.lightAvailable===true?street*light.userData.nightIntensity:0;
  for(const light of this.shopLights)light.intensity=light.userData.lightAvailable===true?business*light.userData.nightIntensity:0;
 }
 dispose(){if(this.dead)return;this.dead=true;for(const mesh of [this.shafts,this.poles,this.bulbs,this.crownShafts,this.crownArms,this.crownHeads,this.crownBulbs])mesh.dispose();this.crownHeads.geometry.dispose();this.crownSteel.dispose();this.unit.dispose();this.tapered.dispose();this.steel.dispose();this.bulb.dispose();this.group.removeFromParent();this.group.clear();}
}
