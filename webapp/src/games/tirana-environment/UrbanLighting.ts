import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {BUSINESS_SIGNS} from '../tirana-city-source/businessSignRegistry.mjs';
import * as T from 'three';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {LAMPS} from './urbanLampRegistry.mjs';
import {fixtureContact,type PavingSource} from '../tirana-neighbourhood/raisedPaving';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {localLampStrength,urbanLightLevel,URBAN_NIGHT_LAMPS as night} from './urbanLightingCore.mjs';

export function finishStreetLampLens(material:T.MeshStandardMaterial) {
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec2 vLampLensUV; varying float vLampLensFace;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvLampLensUV=uv; vLampLensFace=step(.5,-normal.y);');
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec2 vLampLensUV; varying float vLampLensFace;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 lampCell=vLampLensUV*vec2(6.,3.);
    vec2 lampPixel=fwidth(lampCell);
    float lampFootprint=max(lampPixel.x,lampPixel.y);
    float lampDetail=vLampLensFace*(1.-smoothstep(.12,.48,lampFootprint));
    float lampAA=clamp(lampFootprint*.55,.003,.24);
    float lampRadius=length(fract(lampCell)-.5);
    float lampOptic=1.-smoothstep(.38-lampAA,.38+lampAA,lampRadius);
    float lampCore=1.-smoothstep(.25-lampAA,.25+lampAA,lampRadius);
    vec3 lampTint=mix(vec3(.55,.64,.68),vec3(.92,.99,1.02),lampOptic);
    lampTint+=vec3(.11,.075,.035)*lampCore;
    diffuseColor.rgb*=mix(vec3(1.),lampTint,lampDetail);`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    totalEmissiveRadiance *= 1.+lampDetail*(.32*lampCore-.063);`);
 };
 material.customProgramCacheKey=()=>'tirana-streetlamp-lens-v1';
}

// Two reusable close-up kits. All parts share a single metal material.
// Head coordinates are relative to the existing pole top and bulb centre.
function lampMetalwork(base:boolean) {
 const positions:number[]=[],normals:number[]=[],colours:number[]=[],uvs:number[]=[],indices:number[]=[];
 function add(g:T.BufferGeometry,tint:number){
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv'),c=new T.Color(tint);
  g.computeBoundingBox();
  const size=g.boundingBox!.getSize(new T.Vector3()),center=g.boundingBox!.getCenter(new T.Vector3());
  const scale=.4+Math.max(size.x,size.y,size.z)/.55;
  const start=positions.length/3;
  for(let i=0;i<p.count;i++){
   positions.push(p.getX(i),p.getY(i),p.getZ(i));
   normals.push(n.getX(i),n.getY(i),n.getZ(i));
   uvs.push(uv.getX(i)*scale+center.x,uv.getY(i)*scale+center.y);
   const light=.9+n.getY(i)*.1;
   colours.push(c.r*light,c.g*light,c.b*light);
  }
  if(g.index)for(let i=0;i<g.index.count;i++)indices.push(start+g.index.getX(i));
  else for(let i=0;i<p.count;i++)indices.push(start+i);
  g.dispose();
 }
 const graphite=0x39484e,zinc=0x95a2a4,edge=0xcad3cf;
 function box(x:number,y:number,z:number,w:number,h:number,d:number,colour:number){
  add(new T.BoxGeometry(w,h,d).translate(x,y,z),colour);
 }
 function ring(y:number,top:number,bottom:number,h:number,colour:number){
  add(new T.CylinderGeometry(top,bottom,h,12).translate(0,y,0),colour);
 }
 if(base){
  ring(.18,.145,.153,.32,graphite);
  ring(.37,.125,.146,.06,zinc);
  ring(.54,.104,.125,.28,graphite);
  ring(.687,.103,.106,.021,edge);
  ring(.73,.09,.102,.064,graphite);
  ring(.328,.147,.151,.022,edge);
  for(const side of [-1,1]){
   box(0,.493,.114*side,.102,.18,.022,0x536065);
   for(const y of [.428,.554])box(0,y,.128*side,.026,.012,.01,zinc);
  }
 }else{
  // A swept cantilever meets the head above the existing rectangular lens.
  const tube=(path:number[][],r:number,tint:number)=>{
   const curve=new T.CatmullRomCurve3(path.map(([x,y])=>new T.Vector3(x,y,0)));
   add(new T.TubeGeometry(curve,8,r,6,false),tint);
  };
  ring(-.117,.076,.078,.272,zinc);
  ring(-.245,.083,.083,.038,graphite);
  ring(.025,.048,.082,.058,graphite);
  tube([[.01,-.08],[.159,.043],[.4,.081],[.762,.043],[1.125,-.057]],.04,graphite);
  tube([[.01,-.205],[.238,-.094],[.57,-.003],[.813,.018]],.019,zinc);
  add(new T.CylinderGeometry(.065,.06,.17,8).rotateZ(Math.PI/2).translate(1.06,-.063,0),zinc);
  box(1.35,-.081,0,.652,.102,.303,graphite);
  box(1.35,-.137,0,.623,.032,.286,zinc);
  box(1.35,-.156,0,.582,.016,.26,edge);
  for(let i=0;i<5;i++)box(1.195+i*.074,-.022,0,.033,.019,.241,zinc);
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
 geometry.setIndex(indices);
 return geometry;
}

import {finishStreetLampPaint} from './streetLampPaintScan';
import {AerialStreetLights} from './AerialStreetLights';

type Lamp=(typeof LAMPS)[number];
const crownCapacity=Math.min(24,LAMPS.filter(p=>p.style==='lana-boulevard-crown').length);

/** Fixtures are static. Keep their GPU slots when the viewer changes the
 * nearest-first ordering. Only newcomers and rows displaced by a shrinking
 * draw count need new transforms. A lamp can own several pieces per mesh. */
class LampBatch {
 readonly selected=new Set<Lamp>();
 private slots:(Lamp|undefined)[]=[];
 constructor(private parts:[T.InstancedMesh,number][]){}
 commit(draw:(lamp:Lamp,slot:number)=>void){
  const count=this.selected.size;
  this.slots.length=count;
  for(let i=0;i<count;i++){
   const lamp=this.slots[i];
   if(lamp&&!this.selected.delete(lamp))this.slots[i]=undefined;
  }
  let first=count,slot=0;
  for(const lamp of this.selected){
   while(this.slots[slot])slot++;
   this.slots[slot]=lamp;
   if(slot<first)first=slot;
   draw(lamp,slot++);
  }
  this.selected.clear();
  for(const [mesh,stride] of this.parts){
   mesh.count=count*stride;
   mesh.visible=count>0;
   if(first===count)continue;
   // Several simulation ticks can run before Three uploads the buffer.
   // Retain earlier writes in a single bounded range until that draw.
   const attr=mesh.instanceMatrix,step=stride*attr.itemSize;
   let start=first*step,end=slot*step;
   for(const range of attr.updateRanges){
    start=Math.min(start,range.start);
    end=Math.max(end,range.start+range.count);
   }
   attr.clearUpdateRanges();
   attr.addUpdateRange(start,Math.min(end,count*step)-start);
   attr.needsUpdate=true;
  }
 }
 clear(){this.slots.length=0;this.selected.clear();}
}

/** A fixed light pool bounds shader cost. Lamps and bulbs are instanced; only
 * nearby fixtures illuminate surfaces, with no per-lamp shadow maps. */
export class UrbanLighting {
 readonly group=new T.Group();
 private near:ReturnType<typeof nearbyIndex<Lamp>>;
 private shops=nearbyIndex([...STREET_LIFE.storefronts,...NEIGHBOURHOOD.storefronts,...BUSINESS_SIGNS]);
 private unit=new T.BoxGeometry(1,1,1);
 private tapered=new T.CylinderGeometry(.35,.5,1,8);
 private steel=new T.MeshStandardMaterial({color:0x424b4f,metalness:.72,roughness:.42});
 private bulb=new T.MeshStandardMaterial({color:0xffecd2,emissive:0xffdeb2,emissiveIntensity:0,roughness:.3});
 private shafts=new T.InstancedMesh(this.tapered,this.steel,280);
 private poles=new T.InstancedMesh(this.unit,this.steel,560);
 private bulbs=new T.InstancedMesh(this.unit,this.bulb,280);
 private trimMetal=new T.MeshStandardMaterial({vertexColors:true,metalness:.5,roughness:.47});
 private trimScan=finishStreetLampPaint(this.trimMetal);
 private collars=new T.InstancedMesh(lampMetalwork(true),this.trimMetal,32);
 private curvedArms=new T.InstancedMesh(lampMetalwork(false),this.trimMetal,32);
 private crownSteel=new T.MeshStandardMaterial({color:0x9aa5a8,metalness:.68,roughness:.42});
 private crownShafts=new T.InstancedMesh(this.tapered,this.crownSteel,crownCapacity);
 private crownArms=new T.InstancedMesh(this.unit,this.crownSteel,crownCapacity*16);
 private crownHeads=new T.InstancedMesh(new T.SphereGeometry(.5,10,6),this.steel,crownCapacity*8);
 private crownBulbs=new T.InstancedMesh(this.unit,this.bulb,crownCapacity*8);
 private stems=new LampBatch([[this.shafts,1],[this.bulbs,1]]);
 private bases=new LampBatch([[this.collars,1]]);
 paving?:PavingSource;
 private mounted:Lamp[]=[];
 private lastMount=-Infinity;
 private closeArms=new LampBatch([[this.curvedArms,1]]);
 private farArms=new LampBatch([[this.poles,2]]);
 private crowns=new LampBatch([[this.crownShafts,1],[this.crownArms,16],[this.crownHeads,8],[this.crownBulbs,8]]);
 private lights=Array.from({length:8},()=>new T.PointLight(0xffdfb1,0,night.streetRange,2));
 private shopLights=Array.from({length:2},()=>new T.PointLight(0xffdda9,0,night.shopRange,2));
 // Both city renderers can visit the bounded pool without traversing the city.
 readonly localLights: readonly T.PointLight[]=[...this.lights,...this.shopLights];
 private dummy=new T.Object3D();private last=-Infinity;private dead=false;
 private lastX=Infinity;private lastZ=Infinity;private lastBattery?:boolean;
 private emitters:Lamp[]=[];
 private streetFixtures?:readonly Lamp[];
 private heights=new Map<Lamp,number>();
 private aerial?:AerialStreetLights;
 constructor(blocked?: (x:number,z:number,pad:number)=>boolean){
  this.near=nearbyIndex(blocked?LAMPS.filter(p=>!blocked(p.x,p.z,.15)):LAMPS);
  this.group.name='Tirana:street-and-business-lighting';
  this.group.userData={lampCount:LAMPS.length,placement:'Map nodes first; estimated road lighting retained where not mapped',maxLocalLights:10};
  finishStreetLampLens(this.bulb);
  this.bulb.userData.environmentLight='street';this.bulb.userData.nightIntensity=3.2;
  this.collars.name='Lamp pedestals';this.curvedArms.name='Curved LED street arms';
  this.collars.receiveShadow=true;this.curvedArms.receiveShadow=true;
  this.shafts.name='Tapered street lamp poles';this.poles.name='Street lamp arms and housings';this.bulbs.name='Street lamp luminaires';
  for(const m of [this.collars,this.curvedArms,this.shafts,this.poles,this.bulbs,this.crownShafts,this.crownArms,this.crownHeads,this.crownBulbs]){m.count=0;m.visible=false;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(m);}
  this.shafts.castShadow=true;this.shafts.receiveShadow=true;this.poles.receiveShadow=true;
  for(const light of this.lights){light.userData.environmentLight='street';light.userData.nightIntensity=night.streetIntensity;this.group.add(light);}
  for(const light of this.shopLights){light.userData.environmentLight='business';light.userData.nightIntensity=night.shopIntensity;this.group.add(light);}
 }
 enableAerialLampView(asphalt?:T.MeshStandardMaterial,careerDetail=false){
  if(this.aerial||this.dead)return;
  if(careerDetail)this.streetFixtures=[];
  this.aerial=new AerialStreetLights(this.near,groundHeight,asphalt);
  this.group.add(this.aerial.points);
 }
 updateAerialLampView(camera:T.PerspectiveCamera,seconds:number,battery:boolean,environment:{night?:number;daylight?:number;hour?:number},pixelRatio:number){
  this.aerial?.update(camera,seconds,battery,urbanLightLevel(environment,'street'),pixelRatio,this.streetFixtures);
 }
 private base(p:Lamp){
  const known=this.heights.get(p);
  if(known!==undefined)return known;
  // Keep terrain sampling shared by the base, arm, shaft and emitter, bounded
  // to two full views even when driving across the entire city.
  if(this.heights.size>=2*this.shafts.instanceMatrix.count)this.heights.clear();
  const y=groundHeight(p.x,p.z);
  this.heights.set(p,y);
  return y;
 }
 private streamFixtures(selected:Lamp[],viewer:{x:number;z:number},battery:boolean){
  const detail=battery?48:90,limit=battery?12:32;
  for(const p of selected){
   const near=this.bases.selected.size<limit&&(p.x-viewer.x)**2+(p.z-viewer.z)**2<detail*detail;
   if(near)this.bases.selected.add(p);
   if(p.style==='lana-boulevard-crown'&&this.crowns.selected.size<crownCapacity){
    this.crowns.selected.add(p);
   }else{
    this.stems.selected.add(p);
    (near?this.closeArms:this.farArms).selected.add(p);
   }
  }
  const box=(mesh:T.InstancedMesh,slot:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw:number,tilt=0)=>{
   this.dummy.position.set(x,y,z);this.dummy.scale.set(w,h,d);this.dummy.rotation.set(0,yaw,tilt,'YXZ');
   this.dummy.updateMatrix();mesh.setMatrixAt(slot,this.dummy.matrix);
  };
  this.mounted.length=this.bases.selected.size;
  this.bases.commit((p,i)=>{
   this.mounted[i]=p;
   const width=p.style==='lana-boulevard-crown'?1.44:1;
   box(this.collars,i,p.x,this.base(p),p.z,width,1,width,p.yaw);
  });
  this.stems.commit((p,i)=>{
   const h=p.height||6.4,base=this.base(p);
   box(this.shafts,i,p.x,base+h/2+.03,p.z,.17,h,.17,0);
   box(this.bulbs,i,p.x+Math.cos(p.yaw)*1.35,base+h-.17,p.z-Math.sin(p.yaw)*1.35,.51,.018,.22,p.yaw);
  });
  this.closeArms.commit((p,i)=>{
   box(this.curvedArms,i,p.x,this.base(p)+(p.height||6.4),p.z,1,1,1,p.yaw);
  });
  this.farArms.commit((p,i)=>{
   const nx=Math.cos(p.yaw),nz=-Math.sin(p.yaw),top=this.base(p)+(p.height||6.4);
   box(this.poles,i*2,p.x+nx*.7,top-.04,p.z+nz*.7,1.5,.085,.085,p.yaw);
   box(this.poles,i*2+1,p.x+nx*1.35,top-.10,p.z+nz*1.35,.62,.12,.28,p.yaw);
  });
  this.crowns.commit((p,slot)=>{
   const base=this.base(p),h=p.height;
   box(this.crownShafts,slot,p.x,base+h/2+.03,p.z,.25,h,.25,0);
   for(let i=0;i<8;i++){
    const yaw=p.yaw+i*Math.PI/4,x=Math.cos(yaw),z=-Math.sin(yaw),index=slot*8+i;
    box(this.crownArms,index*2,p.x+x*.49,base+h+.17,p.z+z*.49,1.07,.066,.066,yaw,.28);
    box(this.crownArms,index*2+1,p.x+x*.83,base+h+.32,p.z+z*.83,.31,.04,.04,yaw,.12);
    box(this.crownHeads,index,p.x+x*1.13,base+h+.33,p.z+z*1.13,.48,.11,.26,yaw);
    box(this.crownBulbs,index,p.x+x*1.13,base+h+.273,p.z+z*1.13,.22,.014,.13,yaw);
   }
  });
  this.shafts.castShadow=!battery;
 }
 // The shaft already continues into the ground. Slide the metal sleeve
 // only, keeping the bulb, emitter and far LOD at their designed height.
 // A pavement tile may arrive while the camera is still.
 private seatPedestals(seconds:number,streamed:boolean){
  if(!this.paving||(!streamed&&seconds>=this.lastMount&&seconds-this.lastMount<.3))return;
  this.lastMount=seconds;
  const attr=this.collars.instanceMatrix;
  let changed=false;
  for(let i=0;i<this.mounted.length;i++){
   const p=this.mounted[i],ground=this.base(p);
   const walk=fixtureContact(this.paving,p.x,p.z,ground+.1);
   // The pedestal foot begins 20 mm above its model origin.
   const y=Math.fround(walk===undefined?ground:walk-.02);
   const slot=i*16+13;
   if(attr.array[slot]===y)continue;
   attr.array[slot]=y;
   changed=true;
  }
  if(changed){
   attr.clearUpdateRanges();
   attr.addUpdateRange(0,this.mounted.length*16);
   attr.needsUpdate=true;
  }
 }
 update(viewer:{x:number;z:number},seconds:number,battery=false,environment?:{night?:number;daylight?:number;hour?:number}){
  if(this.dead||!Number.isFinite(viewer.x)||!Number.isFinite(viewer.z))return;
  const moved2=(viewer.x-this.lastX)**2+(viewer.z-this.lastZ)**2;
  // Refresh immediately after a camera cut, restart or quality change.
  const streamed=battery!==this.lastBattery||seconds<this.last||moved2>=9*9||moved2>0&&seconds-this.last>=.3;
  if(streamed){
   this.last=seconds;this.lastX=viewer.x;this.lastZ=viewer.z;this.lastBattery=battery;
   const selected=this.near(viewer,battery?200:480,battery?90:280);
   if(this.streetFixtures)this.streetFixtures=selected;
   this.streamFixtures(selected,viewer,battery);
   this.lights.forEach((light,i)=>{
    const p=selected[i];
    if(p&&this.emitters[i]!==p){
     const crown=p.style==='lana-boulevard-crown',reach=crown?0:1.35;
     light.position.set(p.x+Math.cos(p.yaw)*reach,this.base(p)+(crown?p.height:(p.height||6.4)-.35),p.z-Math.sin(p.yaw)*reach);
    }
   });
   this.emitters=selected.slice(0,this.lights.length);
   const shops=this.shops(viewer,35,battery?1:2);
   this.shopLights.forEach((light,i)=>{const p=shops[i];light.userData.lightAvailable=!!p;if(!p)light.intensity=0;if(p)light.position.set(p.x+Math.sin(p.yaw)*.9,groundHeight(p.x,p.z)+2.3,p.z+Math.cos(p.yaw)*.9);});
  }
  this.seatPedestals(seconds,streamed);
  // The small light pool follows the viewer between geometry refreshes.
  for(let i=0;i<this.lights.length;i++){
   const light=this.lights[i],p=this.emitters[i];
   const strength=p&&i<(battery?2:8)?localLampStrength(Math.hypot(p.x-viewer.x,p.z-viewer.z)):0;
   light.userData.lightAvailable=strength>0;light.userData.nightIntensity=night.streetIntensity*strength;
   if(!strength)light.intensity=0;
  }
  if(environment)this.applyLampLevel(environment);
 }
 /** November owns these emitters. Do not wait for the generic scene scan. */
 private applyLampLevel(environment:{night?:number;daylight?:number;hour?:number}){
  const street=urbanLightLevel(environment,'street'),business=urbanLightLevel(environment,'business');
  this.bulb.emissiveIntensity=street*this.bulb.userData.nightIntensity;
  for(const light of this.lights)light.intensity=light.userData.lightAvailable===true?street*light.userData.nightIntensity:0;
  for(const light of this.shopLights)light.intensity=light.userData.lightAvailable===true?business*light.userData.nightIntensity:0;
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;
  this.aerial?.dispose();this.aerial=undefined;this.streetFixtures=undefined;
  this.heights.clear();this.emitters.length=0;this.mounted.length=0;this.paving=undefined;
  for(const batch of [this.stems,this.bases,this.closeArms,this.farArms,this.crowns])batch.clear();
  for(const mesh of [this.collars,this.curvedArms,this.shafts,this.poles,this.bulbs,this.crownShafts,this.crownArms,this.crownHeads,this.crownBulbs])mesh.dispose();
  this.curvedArms.geometry.dispose();this.collars.geometry.dispose();this.trimScan.dispose();this.trimMetal.dispose();this.crownHeads.geometry.dispose();this.crownSteel.dispose();
  this.unit.dispose();this.tapered.dispose();this.steel.dispose();this.bulb.dispose();this.group.removeFromParent();this.group.clear();
 }
}
