import * as T from 'three';
import {RoyaleParachuteVisuals} from '../battle-royale/RoyaleParachuteVisuals';
import {isRoyaleCanopy} from '../battle-royale/royaleParachutePose.mjs';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildingAccessSites, entranceLabel, stairTreads, siteVolumes, CAFE_REVOLUTION_SECONDS, type AccessSite } from '../shared/buildingAccess.mjs';
import type { RoyaleRoofRoute } from './royaleRoofStairs.mjs';
import type { StreetSimulation } from './StreetSimulation.mjs';
import {createResidentialBuildingForSite,setResidentialDoorOpen,releaseResidentialBuilding} from './residentialAssets';

/** Authored public interiors. All collision treads and room cutouts use the
 * same manifest as the headless simulation; geometry never commits gameplay. */
export class BuildingAccessVisuals {
 readonly group=new T.Group();
 private materials=new Map<number,T.MeshStandardMaterial>();
 private rotors:T.Group[]=[];
 private equipment=new Map<string,T.Group>();
 private foyers:{site:AccessSite;root:T.Group}[]=[];
 private cutMaterials:{mesh:T.Mesh;original:T.Material|T.Material[];copies:T.Material[]}[]=[];
 private cutMeshes=new WeakSet<T.Mesh>();
 private cabin=new T.Group();
 private canopy=new T.Group();
 private royaleCanopy?:RoyaleParachuteVisuals;
 private lastBind=-Infinity;
 private textures:T.Texture[]=[];
 private scene:T.Scene;
 private sim?:StreetSimulation;
 private disposed=false;
 private stairRoutes?:readonly RoyaleRoofRoute[];
 private stairGroups=new Map<RoyaleRoofRoute,T.Group>();
 private showRoofStairs(sim:StreetSimulation){
  const routes=sim.world.royaleRoofStairs.length ? sim.world.royaleRoofStairs : sim.world.residentialRoofStairs;
  // Footprints and capsule stairs always exist. Build render batches only near
  // the player. A wider eviction radius prevents churn at the visibility edge.
  for(const [route,group] of this.stairGroups){
   const p=route.start;
   if(routes===this.stairRoutes&&Math.hypot(p.x-sim.player.x,p.z-sim.player.z)<205)continue;
   group.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
   group.removeFromParent();
   this.stairGroups.delete(route);
  }
  this.stairRoutes=routes;
  let budget=2;
  for(const route of routes){
   const d=Math.hypot(route.start.x-sim.player.x,route.start.z-sim.player.z);
   const group=this.stairGroups.get(route);
   if(group){group.visible=d<165;continue;}
   if(d>=165||(budget<=0&&d>45))continue;
   this.stairGroups.set(route,this.buildRoofStair(route));
   budget--;
  }
 }
 private buildRoofStair(route:RoyaleRoofRoute){
  const group=new T.Group();group.name=route.id;this.group.add(group);
  const {box,add,flush}=this.batch(group);
  const top=route.treads.at(-1)!,last=route.treads.at(-2)!,first=route.treads[0];
  const beam=(a:T.Vector3,b:T.Vector3,size:number,colour:number)=>{
   const axis=new T.Vector3().subVectors(b,a),mid=a.clone().lerp(b,.5);
   const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.clone().normalize());
   add(colour,new T.BoxGeometry(size,axis.length(),size).applyQuaternion(q).translate(mid.x,mid.y,mid.z));
  };
  const rail=route.id.startsWith('tirana-home-stair:')?0x485959:0xd0aa51;
  for(const [i,t] of route.treads.entries()){
   const yaw=Math.atan2(-t.uz,t.ux);
   box(t===top?0x56646a:0x677175,t.x,t.y-t.h/2,t.z,t.w,t.h,t.d,yaw);
   if((route.sideRun&&t===top)||(i%5!==0&&t!==last&&t!==top))continue;
   for(const side of [-1,1])box(rail,t.x+t.ux*.97*side,t.y+.39,t.z+t.uz*.97*side,.065,.8,.065);
  }
  for(const side of [-1,1]){
   const edge=(t:typeof first,y:number)=>new T.Vector3(t.x+t.ux*.97*side,t.y+y,t.z+t.uz*.97*side);
   beam(edge(first,.77),edge(last,.77),.065,rail);
   beam(edge(first,-.14),edge(last,-.14),.105,0x56646a);
   // The top section is level. Leave an unobstructed turn on a side flight.
   if(!route.sideRun)beam(edge(last,.77),edge(top,.77),.065,rail);
  }
  flush();return group;
 }
 private residenceGroup=new T.Group();
 private residenceModels=new Map<string,{site:AccessSite;model:T.Group}>();
 private requestedResidences=new Set<string>();
 private pendingResidences=new Set<string>();
 private residenceFailures=new Map<string,string>();
 private hiddenResidenceShells=new Map<T.Object3D,{visible:boolean;buildingId:string}>();
 private residenceViewer={x:Infinity,z:Infinity};
 /** Asset failures remain visible to the runtime; the existing shell stays until
  * all original glTF meshes and textures have loaded successfully. */
 get assetErrors(){return [...this.residenceFailures.values()];}
 get loadedResidenceIds(){return [...this.residenceModels.keys()];}
 constructor(scene:T.Scene,sim?:StreetSimulation,readonly sites:AccessSite[]=sim?.access.sites||buildingAccessSites(),private readonly careerDetail=sim?.streetKitOnly??false){
  this.scene=scene;this.sim=sim;this.group.name='Tirana:playable-building-access';
  this.residenceGroup.name='Tirana:licensed-playable-residences';scene.add(this.residenceGroup);
  this.group.userData.accuracy='Public building identities; authored game interiors and equipment';
  for(const site of sites)this.buildSite(site);
  this.buildCabin();this.buildCanopy();this.group.add(this.cabin,this.canopy);scene.add(this.group);this.bindBuildingCutouts();
 }
 private async loadResidence(site:AccessSite){
  this.requestedResidences.add(site.buildingId);this.pendingResidences.add(site.buildingId);
  try{
   const model=await createResidentialBuildingForSite(site);
   if(this.disposed){releaseResidentialBuilding(model);return;}
   model.userData.buildingId=site.buildingId;model.userData.residentialReplacement=true;model.visible=false;
   this.residenceModels.set(site.buildingId,{site,model});this.residenceGroup.add(model);
   this.hideReplacedShells();this.bindBuildingCutouts();
  }catch(error){
   if(!this.disposed)this.residenceFailures.set(site.buildingId,`${site.name}: residential glTF could not load (${String(error)})`);
  }finally{this.pendingResidences.delete(site.buildingId);}
 }
 private hideReplacedShells(){
  // Shells are isolated before batching. Do not hide unrelated buildings or
  // collision-backed interior furniture when a residence finishes loading.
  this.scene.traverse(object=>{
   const id=String(object.userData.osmWay||object.userData.buildingId||'');
   if(!this.residenceModels.has(id))return;
   let ancestor:T.Object3D|null=object;
   while(ancestor){if(ancestor===this.group||ancestor===this.residenceGroup)return;ancestor=ancestor.parent;}
   if(!this.hiddenResidenceShells.has(object))this.hiddenResidenceShells.set(object,{visible:object.visible,buildingId:id});
   object.visible=this.residenceModels.get(id)!.model.visible?false:this.hiddenResidenceShells.get(object)!.visible;
  });
 }
 private updateResidenceVisibility(radius:number){
  // High quality is reserved for two nearby homes (one in battery mode).
  // The original mapped shells
  // remain the skyline LOD; a downloaded model does not make distant blocks vanish.
  const near=[...this.residenceModels.values()].map(entry=>({...entry,d:Math.hypot(entry.site.center.x-this.residenceViewer.x,entry.site.center.z-this.residenceViewer.z)}))
   .filter(entry=>entry.d<radius).sort((a,b)=>a.d-b.d).slice(0,radius<=120?1:2);
  const visible=new Set(near.map(entry=>entry.site.buildingId));
  for(const [id,entry]of this.residenceModels)entry.model.visible=visible.has(id);
  for(const [object,saved]of this.hiddenResidenceShells)object.visible=visible.has(saved.buildingId)?false:saved.visible;
 }
 private material(color:number){
  if(!this.materials.has(color))this.materials.set(color,new T.MeshStandardMaterial({color,roughness:color===0x91c3cb?.24:.72,metalness:color===0x30393c?.55:.08}));
  return this.materials.get(color)!;
 }
 private batch(parent:T.Group){
  const parts=new Map<number,T.BufferGeometry[]>();
  const add=(color:number,g:T.BufferGeometry)=>{if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}if(!parts.has(color))parts.set(color,[]);parts.get(color)!.push(g);};
  const box=(c:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0)=>add(c,new T.BoxGeometry(w,h,d).rotateY(yaw).translate(x,y,z));
  const flush=()=>{for(const [c,gs]of parts){const geo=mergeGeometries(gs,false);gs.forEach(g=>g.dispose());if(geo){const mesh=new T.Mesh(geo,this.material(c));mesh.castShadow=false;mesh.receiveShadow=true;parent.add(mesh);}}};
  return {add,box,flush};
 }
 private label(text:string,parent:T.Group,x:number,y:number,z:number,width=4,small=false,yaw?:number){
  const canvas=document.createElement('canvas');canvas.width=small?512:1024;canvas.height=small?96:192;
  const c=canvas.getContext('2d');if(!c)return;if(small)c.scale(.5,.5);c.fillStyle='#09201fe8';c.fillRect(0,0,1024,192);c.fillStyle='#58ddae';c.fillRect(0,0,1024,9);
  c.font='600 50px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#f4f4e8';c.fillText(text,512,100,990);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;this.textures.push(texture);
  if(yaw!==undefined){
   // A painted sign mounted on the lintel must not turn toward the eye.
   const board=new T.Mesh(new T.PlaneGeometry(width,width*192/1024),new T.MeshBasicMaterial({map:texture}));
   board.rotation.y=yaw;board.position.set(x,y,z);board.name=text;parent.add(board);return;
  }
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,depthTest:true}));sprite.position.set(x,y,z);sprite.scale.set(width,width*192/1024,1);parent.add(sprite);
 }
 private buildSite(site:AccessSite){
  const root=new T.Group();root.name=site.name+' · playable';root.userData.accessSite=site.id;this.group.add(root);
  const {box,add,flush}=this.batch(root),floor=site.interiorY,e=site.entrance;
  const shape=new T.Shape(site.lobby.map(p=>new T.Vector2(p[0],-p[1])));
  add(0xb5aea0,new T.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,floor+.015,0));
  // Interior walls face inward, supplying the room surface hidden by exterior
  // shell backfaces. Ground entry remains open into the authored vestibule.
  for(let i=0;i<site.lobby.length;i++){
   const a=site.lobby[i],b=site.lobby[(i+1)%site.lobby.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
   const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
   if(Math.hypot(x-e.x,z-e.z)<2.1)continue;
   box(0xd3ccbe,x,floor+1.6,z,length,3.1,.09,-Math.atan2(b[1]-a[1],b[0]-a[0]));
   box(0x5e675f,x,floor+.25,z,length,.3,.11,-Math.atan2(b[1]-a[1],b[0]-a[0]));
  }
  const treads=stairTreads(site);
  for(const t of treads)box(t.landing?0x929b92:0xb4b9ae,t.x,t.y-t.h/2,t.z,t.w,t.h,t.d);
  const foyer=site.kind==='public-foyer';
  const straight=site.travel==='straight-north'||site.travel==='straight-south';
  if(foyer){root.visible=false;this.foyers.push({site,root});}
  if(foyer&&site.stairs){
   // Each run shares the actual top heights of its tread geometry.
   const flights:Map<string,typeof treads>=new Map();
   for(const t of treads){if(t.landing)continue;const key=t.id.slice(0,t.id.lastIndexOf(':'));if(!flights.has(key))flights.set(key,[]);flights.get(key)!.push(t);}
   for(const run of flights.values()){
    const a=run[0],b=run.at(-1)!;
    const dy=b.y-a.y,dz=b.z-a.z;
    for(const side of straight?[-1,1]:[Math.sign(a.x-site.center.x)]){
     const x=a.x+side*(a.w/2-.045);
     const posts=straight?[a,run[Math.floor(run.length/3)],run[Math.floor(2*run.length/3)],b]:[a,run[Math.floor(run.length/2)],b];
     for(const t of posts)box(0x30393c,x,t.y+.47,t.z,.045,.94,.045);
     add(0x30393c,new T.BoxGeometry(.055,.055,Math.hypot(dy,dz)+.12)
      .rotateX(-Math.atan2(dy,Math.abs(dz))*Math.sign(dz)).translate(x,(a.y+b.y)/2+.951,(a.z+b.z)/2));
    }
   }
  }
  // Both stair runs remain visible; a slim centre rail helps read the turn.
  if(straight){
   const [[x0,z0],[x1],,[,z1]]=site.room,y=site.roofY,back=site.travel==='straight-north'?z1:z0;
   for(const x of [x0,x1]){
    for(const h of [.45,.93])box(0x30393c,x,y+h,(z0+z1)/2,.055,.055,z1-z0);
    for(let i=0;i<=6;i++)box(0x30393c,x,y+.47,z0+(z1-z0)*i/6,.049,.94,.049);
   }
   for(const h of [.45,.93])box(0x30393c,(x0+x1)/2,y+h,back,x1-x0,.055,.055);
   box(0x30393c,(x0+x1)/2,y+.47,back,.049,.94,.049);
  }
  if(site.stairs){
   if(!straight)box(0x30393c,site.center.x,site.ground+(site.roofY-site.ground)/2,site.center.z,.07,site.roofY-site.ground,3.5);
   const entry=treads[0];
   this.label('SHKALLË → TARRACA',root,straight?entry.x:site.center.x,floor+2.55,straight?entry.z:site.center.z+3.2,straight?2:3.7,foyer);
  }else if(!site.economyId&&!foyer){
   const x=site.center.x-site.half+1,z=site.lobbyPoint.z;
   box(0x30393c,x,floor+1.3,z-.85,2.1,2.6,.15);box(0x8b9a9d,x,floor+1.25,z-.75,1.85,2.45,.06);
   box(0x4fc898,x+1.25,floor+1.25,z-.65,.15,.4,.1);
   box(0x30393c,site.roof.x,site.roofY+1.25,site.roof.z-.9,2,2.5,.15);
   box(0x8b9a9d,site.roof.x,site.roofY+1.2,site.roof.z-.78,1.75,2.35,.06);
   this.label('↑ ASHENSOR · TARRACA',root,x,floor+2.95,z,4);
   this.label('↓ ASHENSOR',root,site.roof.x,site.roofY+2.85,site.roof.z,3.4);
  }
  // Door jamb and projecting canopy make the exact entry legible from street.
  const yaw=Math.atan2(e.nx,e.nz);
  for(const side of [-1,1])box(0x30393c,e.doorX+e.ux*1.35*side,floor+1.5,e.doorZ+e.uz*1.35*side,.12,3,.15,yaw);
  box(0x30393c,e.doorX+e.nx*.5,floor+3.08,e.doorZ+e.nz*.5,3.2,.14,1.4,yaw);
  if(foyer){
   // Inset sidelights and the open doorway frame never obstruct the walking lane.
   for(const side of [-1,1]){
    const x=e.doorX+e.ux*1.52*side,z=e.doorZ+e.uz*1.52*side;
    box(0x65736e,x,floor+1.53,z,.31,1.82,.07,yaw);
    box(0x91c3cb,x+e.nx*.04,floor+1.53,z+e.nz*.04,.21,1.66,.025,yaw);
    box(0x30393c,x+e.nx*.056,floor+1.23,z+e.nz*.056,.27,.035,.038,yaw);
    // Fixed-open game door leaves, tucked into the jambs behind the threshold.
    const doorX=e.doorX+e.ux*1.20*side-e.nx*.43,doorZ=e.doorZ+e.uz*1.20*side-e.nz*.43;
    const leafYaw=yaw+side*Math.PI*.46;
    box(0x596663,doorX,floor+1.18,doorZ,.71,2.32,.075,leafYaw);
    box(0x91c3cb,doorX,floor+1.59,doorZ,.52,.88,.093,leafYaw);
    box(0xc0a476,doorX+e.ux*.049*side,floor+1.04,doorZ-e.nz*.21,.081,.049,.11,leafYaw);
   }
   box(0x777b73,e.doorX,floor+.045,e.doorZ,2.24,.09,.64,yaw);
   this.label('DALJE',root,site.lobbyPoint.x,floor+2.18,site.lobbyPoint.z,1.2,true);
  }
  const title=entranceLabel(site,this.careerDetail);
  if(this.careerDetail && site.kind==='institution' && site.buildingId==='356918582'){
   // The playable vestibule cuts the display door out of the street shell.
   // Finish its actual outer edge. Keep the full 2.4 m opening clear.
   const edge=(c:number,u:number,y:number,out:number,w:number,h:number,d:number)=>
    box(c,e.x+e.ux*u+e.nx*out,floor+y,e.z+e.uz*u+e.nz*out,w,h,d,yaw);
   for(const side of [-1,1]){
    edge(0xd3ccbe,side*1.347,1.525,-.06,.28,3.05,.34);
    edge(0x5e675f,side*1.365,.187,-.033,.31,.374,.397);
    edge(0xd3ccbe,side*1.36,2.966,-.025,.318,.142,.46);
    // Fixed open leaves sit parallel to the passage, inside the jambs.
    edge(0x30393c,side*1.242,1.489,-.644,.06,2.978,1.16);
    edge(0x5e675f,side*1.21,1.882,-.644,.016,1.84,.97);
   }
   edge(0x30393c,0,3.314,-.02,3.15,.596,.35);
   edge(0xd3ccbe,0,3.644,-.059,3.331,.098,.58);
   this.label(title,root,e.x+e.nx*.16,floor+3.314,e.z+e.nz*.16,3.08,false,yaw);
  }else this.label(site.kind==='cafe'?'SKY CLUB 360° · ASHENSOR':title,root,e.x,floor+3.65,e.z,5.5,foyer);
  box(0x856a43,site.center.x+site.half-1.15,floor+.48,site.center.z,1.6,.14,2.2);
  box(0x30393c,site.center.x+site.half-1.15,floor+.24,site.center.z,.1,.48,1.8);
  if(site.economyId){
   const bank=site.kind==='bank';
   box(bank?0x243f38:0x473c2d,site.center.x,floor+.52,site.center.z-.85,bank?3.4:1.3,1.04,.65);
   box(0xb4ada0,site.center.x,floor+1.09,site.center.z-.85,bank?3.6:1.4,.1,.78);
   this.label(bank?'STREET CASH · TPG WALLET':'AMMO STORAGE',root,site.center.x,floor+2.2,site.center.z-.85,bank?4:3);
   this.label('DALJE →',root,site.lobbyPoint.x,floor+2.2,site.lobbyPoint.z,2);
  }
  flush();
  if(site.kind==='cafe')this.buildCafe(root,site);
  if(site.economyId||foyer)return;
  const kit=new T.Group();kit.position.set(site.equipment.x,site.equipment.y,site.equipment.z);root.add(kit);this.equipment.set(site.id,kit);
  const kitBatch=this.batch(kit);
  kitBatch.box(0x293f3b,0,.22,0,.64,.44,.38);kitBatch.box(0xe1b759,0,.25,.2,.17,.38,.03);
  for(const side of [-1,1])kitBatch.add(0x30393c,new T.CylinderGeometry(.09,.12,.3,10).rotateX(Math.PI/2).translate(side*.14,.59,0));
  kitBatch.flush();this.label('PARASHUTË · DYLBITË',root,site.equipment.x,site.equipment.y+1.55,site.equipment.z,3.5);
 }
 private buildCafe(root:T.Group,site:AccessSite){
  const cafe=new T.Group();cafe.position.set(site.center.x,site.roofY,site.center.z);root.add(cafe);
  const {add,box,flush}=this.batch(cafe),r=11.25;
  add(0x383d3b,new T.CylinderGeometry(9.2,9.2,.25,64).translate(0,-.125,0));
  add(0x30393c,new T.CylinderGeometry(11.5,11.3,.18,64).translate(0,3.75,0));
  for(let i=0;i<32;i++){
   const a=i*Math.PI/16,x=Math.cos(a)*11.14,z=Math.sin(a)*11.14;
   box(0x30393c,x,1.9,z,.075,3.8,.075);
   box(0x4b514c,Math.cos(a)*6,3.6,Math.sin(a)*6,11,.08,.13,-a);
  }
  // Clear perimeter panes give a panorama; they are authored scenery above a
  // waist rail so jumping off the game roof remains possible.
  const glazing=new T.Mesh(new T.CylinderGeometry(10.95,11.25,3.35,64,1,true,.18,Math.PI*2-.36),new T.MeshPhysicalMaterial({color:0xaad5dc,transparent:true,opacity:.13,roughness:.1,metalness:.1,side:T.DoubleSide,depthWrite:false}));glazing.position.y=1.85;cafe.add(glazing);
  add(0x30393c,new T.TorusGeometry(11.25,.055,6,64).rotateX(Math.PI/2).translate(0,.8,0));
  add(0x30393c,new T.CylinderGeometry(1.95,2,1.1,32).translate(3,.55,-.5));
  add(0x564b36,new T.CylinderGeometry(2.15,2.15,.14,32).translate(3,1.14,-.5));
  for(let i=0;i<7;i++){const a=i*Math.PI/4.5;const x=3+Math.cos(a)*2.65,z=-.5+Math.sin(a)*2.65;add(0xbc9650,new T.CylinderGeometry(.28,.3,.14,12).translate(x,.85,z));box(0x30393c,x,.4,z,.06,.8,.06);}
  const wc=site.restroom!,wx=wc.x-site.center.x,wz=wc.z-site.center.z;
  box(0xc6c2b5,wx,1.35,wz-1.4,3.1,2.7,.15);box(0xc6c2b5,wx-1.5,1.35,wz,.15,2.7,2.9);box(0xc6c2b5,wx+1.5,1.35,wz,.15,2.7,2.9);box(0xc6c2b5,wx-1,1.35,wz+1.4,1.1,2.7,.15);
  box(0xe0e1d9,wx-1.1,.8,wz-.8,.5,.15,.55);box(0x30393c,wx,.2,wz,1.2,.4,.42);
  this.label('WC',cafe,wx+.6,2.3,wz+1.5,.9);
  this.label('SKY CLUB 360°',cafe,3,2.75,-.5,4.1);flush();
  const dining=new T.Group();cafe.add(dining);this.rotors.push(dining);
  const seats=this.batch(dining);seats.add(0x57574c,new T.RingGeometry(9.2,r,64).rotateX(-Math.PI/2).translate(0,.005,0));
  for(let i=0;i<14;i++){
   const a=i*Math.PI/7,x=Math.cos(a)*10.1,z=Math.sin(a)*10.1;
   seats.box(0x262b2a,x,.79,z,.75,.065,.65,-a);seats.box(0x30393c,x,.4,z,.055,.8,.055);
   for(const side of [-1,1]){
    const cx=x+Math.sin(a)*side*.65,cz=z-Math.cos(a)*side*.65;
    seats.box(0x6f553b,cx,.45,cz,.48,.1,.46,-a);seats.box(0x6f553b,cx+Math.cos(a)*.22,.72,cz+Math.sin(a)*.22,.09,.55,.46,-a);
    seats.box(0x30393c,cx,.22,cz,.06,.44,.06);
   }
  }
  seats.flush();
 }
 private buildCabin(){
  const b=this.batch(this.cabin);b.box(0x465458,0,-.09,0,2.4,.18,2.4);b.box(0x465458,0,2.45,0,2.4,.13,2.4);
  for(const x of [-1.1,1.1])for(const z of [-1.1,1.1])b.box(0x90a8ad,x,1.2,z,.06,2.4,.06);
  b.box(0x7e9598,0,1.1,1.1,2.3,.055,.055);b.flush();this.cabin.visible=false;
 }
 private buildCanopy(){
  const dome=new T.Mesh(new T.SphereGeometry(3.3,20,8,0,Math.PI*2,0,Math.PI*.47),new T.MeshStandardMaterial({color:0xc17e35,roughness:.8,side:T.DoubleSide}));dome.scale.set(1,.42,.7);dome.position.y=4.2;this.canopy.add(dome);
  const b=this.batch(this.canopy);for(const side of [-1,1])for(const front of [-1,1]){const start=new T.Vector3(side*.35,1.2,front*.2),end=new T.Vector3(side*2.6,4.3,front*1.4);const length=start.distanceTo(end);const g=new T.CylinderGeometry(.009,.009,length,4);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize())).translate(...start.add(end).multiplyScalar(.5).toArray());b.add(0xd6d0b3,g);}b.flush();this.canopy.visible=false;
 }
 private bindBuildingCutouts(){
  const byId=new Map(this.sites.map(s=>[s.buildingId,s]));
  this.scene.traverse(object=>{
   if(!(object instanceof T.Mesh)||this.cutMeshes.has(object))return;
   let ancestor:T.Object3D|null=object,site:AccessSite|undefined;
   while(ancestor&&!site){if(ancestor===this.group||ancestor.name==='residential_entry_door')return;site=byId.get(String(ancestor.userData.osmWay||ancestor.userData.buildingId||''));ancestor=ancestor.parent;}
   if(!site)return;const selected=site;
   const volumes=siteVolumes(selected);
   const polygon=(p:number[][])=>p.map((a,i)=>{const b=p[(i+1)%p.length];return `((${(b[0]-a[0]).toFixed(5)})*(vAccessWorld.z-(${a[1].toFixed(5)}))-(${(b[1]-a[1]).toFixed(5)})*(vAccessWorld.x-(${a[0].toFixed(5)}))>=-0.001)`;}).join('&&');
   let discard=volumes.map(v=>`if(vAccessWorld.y>${v.minY.toFixed(4)}&&vAccessWorld.y<${v.h.toFixed(4)}&&(${polygon(v.p)}))discard;`).join('\n');
   if(selected.kind==='cafe')discard+=`\nif(vAccessWorld.y>${(selected.roofY-0.05).toFixed(4)})discard;`;
   const original=object.material,copies=(Array.isArray(original)?original:[original]).map(material=>{
    const copy=material.clone(),previous=material.onBeforeCompile;
    copy.onBeforeCompile=(shader:Parameters<T.Material['onBeforeCompile']>[0],renderer:T.WebGLRenderer)=>{previous.call(copy,shader,renderer);shader.vertexShader='varying vec3 vAccessWorld;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvAccessWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');shader.fragmentShader='varying vec3 vAccessWorld;\n'+shader.fragmentShader;shader.fragmentShader=shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+discard);};
    copy.customProgramCacheKey=()=>`building-access:${selected.id}:${material.customProgramCacheKey()}`;copy.needsUpdate=true;return copy;
   });
   object.material=Array.isArray(original)?copies:copies[0];this.cutMaterials.push({mesh:object,original,copies});this.cutMeshes.add(object);
  });
 }
 update(time:number,sim=this.sim,residenceRadius=320){
  for(const platform of this.rotors)platform.rotation.y=-time*2*Math.PI/CAFE_REVOLUTION_SECONDS;
  if(time-this.lastBind>3){this.lastBind=time;this.hideReplacedShells();this.bindBuildingCutouts();}
  if(!sim)return;
  this.showRoofStairs(sim);
  const foyerRadius=residenceRadius<=120?72:135;
  for(const {site,root} of this.foyers)
   root.visible=Math.hypot(site.center.x-sim.player.x,site.center.z-sim.player.z)<foyerRadius;
  this.residenceViewer.x=sim.player.x;this.residenceViewer.z=sim.player.z;
  this.updateResidenceVisibility(residenceRadius);
  if(this.pendingResidences.size<2){
   const next=this.sites.filter(site=>site.economyId&&site.kind!=='bank'&&!this.requestedResidences.has(site.buildingId))
    .map(site=>({site,distance:Math.hypot(site.entrance.x-sim.player.x,site.entrance.z-sim.player.z)}))
    .filter(entry=>entry.distance<700).sort((a,b)=>a.distance-b.distance)[0];
   if(next)void this.loadResidence(next.site);
  }
  for(const {site,model}of this.residenceModels.values()){
   const nearby=Math.hypot(site.entrance.x-sim.player.x,site.entrance.z-sim.player.z)<6;
   const inside=Math.abs(sim.body.y-site.interiorY)<3&&Math.hypot(site.center.x-sim.player.x,site.center.z-sim.player.z)<site.half*1.5;
   setResidentialDoorOpen(model,nearby||inside||sim.access.travel?.siteId===site.id);
  }
  this.cabin.visible=!!sim.access.travel;if(this.cabin.visible)this.cabin.position.set(sim.player.x,sim.body.y,sim.player.z);
  const parachute=sim.access.parachute as {open:boolean;steer?:number;brake?:number};
  if(sim.state.mode==='royale-local-3d'&&!this.royaleCanopy){
   this.royaleCanopy=new RoyaleParachuteVisuals(this.group);
   this.royaleCanopy.preload();
  }
  const showRoyale=isRoyaleCanopy(sim.state.mode,parachute.open);
  const modelReady=this.royaleCanopy?.update(showRoyale?{x:sim.player.x,y:sim.body.y,z:sim.player.z,yaw:sim.body.yaw,
    steer:parachute.steer,brake:parachute.brake}:undefined,time)??false;
  this.canopy.visible=parachute.open&&!modelReady;
  if(this.canopy.visible){this.canopy.position.set(sim.player.x,sim.body.y,sim.player.z);this.canopy.rotation.y=sim.body.yaw;}
  for(const [id,kit]of this.equipment){kit.children.forEach(o=>{if(o instanceof T.Mesh)o.scale.setScalar(sim.access.collected.has(id)?.65:1);});}
 }
 dispose(){
  this.disposed=true;
  this.royaleCanopy?.dispose();
  for(const {mesh,original,copies}of this.cutMaterials){mesh.material=original;copies.forEach(m=>m.dispose());}this.cutMaterials=[];
  for(const [object,saved]of this.hiddenResidenceShells)object.visible=saved.visible;this.hiddenResidenceShells.clear();
  for(const {model}of this.residenceModels.values())releaseResidentialBuilding(model);
  this.residenceModels.clear();this.residenceGroup.removeFromParent();
  this.stairGroups.clear();this.stairRoutes=undefined;
  const materials=new Set<T.Material>(this.materials.values());this.materials.clear();this.group.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}if(o instanceof T.Sprite)materials.add(o.material);});
  materials.forEach(m=>m.dispose());this.textures.forEach(t=>t.dispose());this.group.removeFromParent();
 }
}
