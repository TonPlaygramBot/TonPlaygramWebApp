import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {BUSINESS_SIGNS} from '../tirana-city-source/businessSignRegistry.mjs';
import * as T from 'three';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {LAMPS} from './urbanLampRegistry.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {localLampStrength,URBAN_NIGHT_LAMPS as night} from './urbanLightingCore.mjs';
/** A fixed light pool bounds shader cost. Lamps and bulbs are instanced; only
 * nearby fixtures illuminate surfaces, with no per-lamp shadow maps. */
export class UrbanLighting {
 readonly group=new T.Group();
 private near=nearbyIndex(LAMPS);
 private shops=nearbyIndex([...STREET_LIFE.storefronts,...NEIGHBOURHOOD.storefronts,...BUSINESS_SIGNS]);
 private unit=new T.BoxGeometry(1,1,1);
 private steel=new T.MeshStandardMaterial({color:0x424b4f,metalness:.72,roughness:.42});
 private bulb=new T.MeshStandardMaterial({color:0xffecd2,emissive:0xffdeb2,emissiveIntensity:0,roughness:.3});
 private poles=new T.InstancedMesh(this.unit,this.steel,840);
 private bulbs=new T.InstancedMesh(this.unit,this.bulb,280);
 private lights=Array.from({length:8},()=>new T.PointLight(0xffdfb1,0,night.streetRange,2));
 private shopLights=Array.from({length:2},()=>new T.PointLight(0xffdda9,0,night.shopRange,2));
 private dummy=new T.Object3D();private last=-Infinity;private dead=false;
 constructor(blocked?: (x:number,z:number,pad:number)=>boolean){
  if(blocked)this.near=nearbyIndex(LAMPS.filter(p=>!blocked(p.x,p.z,.15)));
  this.group.name='Tirana:street-and-business-lighting';
  this.group.userData={lampCount:LAMPS.length,placement:'Authored on mapped roads',maxLocalLights:10};
  this.bulb.userData.environmentLight='street';this.bulb.userData.nightIntensity=3.2;
  this.poles.name='Street lamp poles and arms';this.bulbs.name='Street lamp luminaires';
  for(const m of [this.poles,this.bulbs]){m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(m);}
  this.poles.castShadow=true;this.poles.receiveShadow=true;
  for(const light of this.lights){light.userData.environmentLight='street';light.userData.nightIntensity=night.streetIntensity;this.group.add(light);}
  for(const light of this.shopLights){light.userData.environmentLight='business';light.userData.nightIntensity=night.shopIntensity;this.group.add(light);}
 }
 update(viewer:{x:number;z:number},seconds:number,battery=false){
  if(this.dead||seconds>=this.last&&seconds-this.last<.3)return;this.last=seconds;
  const selected=this.near(viewer,battery?200:480,battery?90:280);this.poles.count=0;this.bulbs.count=0;
  const box=(mesh:T.InstancedMesh,x:number,y:number,z:number,w:number,h:number,d:number,yaw:number)=>{
   this.dummy.position.set(x,y,z);this.dummy.scale.set(w,h,d);this.dummy.rotation.set(0,yaw,0);this.dummy.updateMatrix();mesh.setMatrixAt(mesh.count++,this.dummy.matrix);
  };
  for(const p of selected){
   const nx=Math.cos(p.yaw),nz=-Math.sin(p.yaw),base=groundHeight(p.x,p.z);
   box(this.poles,p.x,base+3.23,p.z,.13,6.4,.13,0);
   box(this.poles,p.x+nx*.7,base+6.36,p.z+nz*.7,1.5,.085,.085,p.yaw);
   box(this.poles,p.x+nx*1.35,base+6.30,p.z+nz*1.35,.62,.12,.28,p.yaw);
   box(this.bulbs,p.x+nx*1.35,base+6.23,p.z+nz*1.35,.51,.018,.22,p.yaw);
  }
  this.poles.instanceMatrix.needsUpdate=true;this.bulbs.instanceMatrix.needsUpdate=true;this.poles.castShadow=!battery;
  this.lights.forEach((light,i)=>{
   const p=selected[i],strength=p&&i<(battery?2:8)?localLampStrength(Math.hypot(p.x-viewer.x,p.z-viewer.z)):0;
   light.userData.lightAvailable=strength>0;light.userData.nightIntensity=night.streetIntensity*strength;
   if(!strength)light.intensity=0;
   if(p)light.position.set(p.x+Math.cos(p.yaw)*1.35,groundHeight(p.x,p.z)+6.05,p.z-Math.sin(p.yaw)*1.35);
  });
  const shops=this.shops(viewer,35,battery?1:2);
  this.shopLights.forEach((light,i)=>{const p=shops[i];light.userData.lightAvailable=!!p;if(!p)light.intensity=0;if(p)light.position.set(p.x+Math.sin(p.yaw)*.9,groundHeight(p.x,p.z)+2.3,p.z+Math.cos(p.yaw)*.9);});
 }
 dispose(){if(this.dead)return;this.dead=true;this.poles.dispose();this.bulbs.dispose();this.unit.dispose();this.steel.dispose();this.bulb.dispose();this.group.removeFromParent();this.group.clear();}
}
