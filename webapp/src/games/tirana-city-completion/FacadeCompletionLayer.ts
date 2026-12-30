import {FacadeMatrices} from './FacadeMatrices';
import {FacadeContacts} from './FacadeContacts';
import {FacadeHardware} from './FacadeHardware';
import {indexPartyWalls,type PartyWalls} from '../tirana-neighbourhood/partyWalls.mjs';
import * as T from 'three';
import type {ShopOpening} from '../tirana-regional-detail/layout';
import {CivicExteriorLayer} from '../tirana-city-source/CivicExteriorLayer';
import {CIVIC_EXTERIORS} from '../tirana-city-source/CivicExteriorSites';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {HERO_IDS} from '../tirana-neighbourhood/assets.mjs';
import {AGED_HOUSING_IDS} from '../tirana-city-source/housingRegistry.mjs';
import {COMPLETED_BUILDING_IDS} from './buildingRegistry.mjs';
import {ApartmentTrim} from './ApartmentTrim';
import {UpperShades} from './UpperShades';
import {BalconyLife} from './balconyLife';
import {AddressPlaques} from './addressPlaques';
import {doorSeed,DoorTrim} from './doorTrim';
import {GroundBays,streetOpenings,type Ribbon} from './GroundBays';
import {Roofline} from './Roofline';
import {WindowSills} from './WindowSills';
import {rooflineLayout,type RoofEdge} from './rooflineLayout';
import {HomeWindows} from './homeWindows';
import {plainCivilianWall} from '../tirana-neighbourhood/plainCivilianWall.mjs';
import type {StreetGlassWeather} from '../tirana-neighbourhood/upperFacade';
import {facadeModules} from './facadeCore.mjs';
import {ENTRANCE_POINTS} from './entrancePoints.mjs';
import {bakedParts,bakedMaterial} from './bakedGeometry';
import {bounds,spatialIndex,nearestFacadeBuildings} from './placementCore.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../tirana-city-source/neighbourhoodProfiles.mjs';
/** Blender-made surrounds, sills, recessed glazing, balcony rails and AC units
 * on known-height source shells. Nearby buildings share every GPU resource. */
const KIT_URL='/assets/tirana-streets/completion/city-completion-kit.glb';
const MODELS=['window_bay','balcony_bay','air_conditioner','entrance_bay'] as const;
const capacity=(name:string)=>name==='window_bay'?900:180;

/** Work with the existing Blender export, preserving batched geometry as a
 * complete default if an Android asset pack or GLB transfer is unavailable. */
export class FacadeCompletionLayer {
 readonly group=new T.Group();
 private civic:CivicExteriorLayer;
 private hardware=new FacadeHardware();
 private contacts=new FacadeContacts(this.group);
 private roofline:Roofline;
 private sills=new WindowSills(this.group);
 private roofCache=new WeakMap<ReturnType<typeof facadeModules>,RoofEdge[]>();
 private street:GroundBays;
 private streetCache=new WeakMap<ReturnType<typeof facadeModules>,ReturnType<typeof streetOpenings>>();
 private shades=new UpperShades(this.group);
 private apartmentTrim=new ApartmentTrim(this.group);
 private balconies=new BalconyLife(this.group);
 private windows:HomeWindows;
 private ordinaryWindowWeather=new WeakSet<ReturnType<typeof facadeModules>[number]>();
 private trim=new DoorTrim(this.group);
 private plaques=new AddressPlaques(this.group);
 private paints=new WeakMap<ReturnType<typeof facadeModules>[number],number>();
 private partyWalls:PartyWalls;
 private near:ReturnType<typeof spatialIndex>;
 private cache=new Map<string,ReturnType<typeof facadeModules>>();
 // Static batches depend on the streaming focus. Only contact shadows
 // depend on the independent camera position (free look, bob or zoom).
 private layout?:{x:number;z:number;battery:boolean;buildings:readonly object[]};
 private contactBays:ReturnType<typeof facadeModules>=[];
 private eye={x:NaN,y:undefined as number|undefined,z:NaN};
 private batches=new Map<string,FacadeMatrices>();private materials=new Map<string,T.Material>();
 private kitRoot:T.Group|null=null;
 private kitRequested=false;
 private dummy=new T.Object3D();private last=-Infinity;private dead=false;
 constructor(buildings:any[]=NEIGHBOURHOOD.buildings,activeBuildings?:readonly any[],private raceRibbon?:Ribbon,private readonly overlapsShop?:ShopOpening,streetGlassWeather?:StreetGlassWeather,fittedHouses?:ReadonlySet<string>,private readonly careerDetail=false){
  this.roofline=new Roofline(this.group,careerDetail);
  this.street=new GroundBays(this.group,careerDetail);
  this.windows=new HomeWindows(this.group,streetGlassWeather);
  // World overlays can replace a fallback height without replacing its source
  // polygon. Read those resolved heights, but do not mount new feature IDs.
  this.civic=new CivicExteriorLayer(this.group,activeBuildings??buildings,raceRibbon);
  const resolved=new Map<string,{h:number;reviewedWall?:number}>();
  for(const b of activeBuildings??[])if(b.originalHeight!=null&&b.originalHeight!==b.h)resolved.set(String(b.id),b);
  const eligible=buildings.filter(b=>!HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)&&!AGED_HOUSING_IDS.has(b.id)&&
    !NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]&&b.reviewedWall==null&&resolved.get(String(b.id))?.reviewedWall==null)
   .map(b=>resolved.has(String(b.id))?{...b,h:resolved.get(String(b.id))!.h}:b);
  this.partyWalls=indexPartyWalls(eligible);
  // Retain every party wall above, including houses that hide neighbouring
  // windows. The house kit already owns its aligned frames and doorway.
  // An explicit entrance survey still takes precedence over either grid.
  const candidates=fittedHouses?eligible.filter(b=>!fittedHouses.has(String(b.id))||ENTRANCE_POINTS[b.id]):eligible;
  this.near=spatialIndex(candidates,(b:any)=>bounds(b.p));this.group.name='Tirana:Blender-near-facade-completion';
  const identity=new T.Matrix4();
  for(const name of MODELS){
   this.batches.set(name,new FacadeMatrices(bakedParts(name).map(p=>{
    if(!this.materials.has(p.material))this.materials.set(p.material,bakedMaterial(p.material));
    const mesh=new T.InstancedMesh(p.geometry,this.materials.get(p.material)!,capacity(name));
    this.hardware.bind(mesh,name,p.material,identity);
    if(name==='window_bay'&&p.material==='glass')this.windows.bind(mesh);
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(mesh);return mesh;
   })));
  }
  this.group.userData={eligibleBuildings:eligible.length,accuracy:'Source footprints and existing shell heights, including explicit visual height estimates; authored Blender facade modules',source:'baked fallback'};
 }
 setNightWindows(){this.windows.setNightWindows();}
 private releaseKit(root:T.Group){
  const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();
  root.traverse(node=>{if(node instanceof T.Mesh){geometries.add(node.geometry);for(const m of Array.isArray(node.material)?node.material:[node.material])materials.add(m);}});
  for(const m of materials)for(const v of Object.values(m))if(v instanceof T.Texture)textures.add(v);
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
 }
 private requestKit(){
  if(this.kitRequested)return;
  this.kitRequested=true;
  void new GLTFLoader().loadAsync(KIT_URL).then(({scene})=>{
   if(this.dead){this.releaseKit(scene);return;}
   scene.updateMatrixWorld(true);
   const parts=new Map(MODELS.map(n=>[n,[] as T.Mesh[]]));
   scene.traverse(node=>{
    if(!(node instanceof T.Mesh))return;
    const model=MODELS.find(n=>node.name.startsWith(n+'__'));
    if(model)parts.get(model)!.push(node);
   });
   // Swap the entire loaded kit, never half a facade or a different geometry budget.
   if(MODELS.some(n=>!parts.get(n)!.length||parts.get(n)!.length!==this.batches.get(n)!.parts.length||
     parts.get(n)!.some(m=>!m.geometry.getAttribute('position')?.count||m.matrixWorld.elements.some(v=>!Number.isFinite(v))))){
    this.releaseKit(scene);throw Error('Incomplete facade kit; keeping baked geometry');
   }
   this.batches.forEach(batch=>batch.parts.forEach(m=>{m.removeFromParent();m.dispose();m.geometry.dispose();}));
   this.materials.forEach(m=>m.dispose());this.materials.clear();
   this.hardware.reset();
   this.kitRoot=scene;
   for(const name of MODELS){
    const kitParts=parts.get(name)!;
    this.batches.set(name,new FacadeMatrices(kitParts.map(node=>{
     const mesh=new T.InstancedMesh(node.geometry,node.material,capacity(name));
     if(node.name==='window_bay__glass')this.windows.bind(mesh);
     mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=false;
     mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(mesh);
     this.hardware.bind(mesh,name,node.name.slice(name.length+2),node.matrixWorld);
     return mesh;
    }),kitParts.map(node=>node.matrixWorld.clone())));
   }
   this.group.userData.source='Blender glTF kit';
   this.layout=undefined;
   this.last=-Infinity;
  }).catch(error=>{if(!this.dead)this.group.userData.assetError=String(error);});
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false,camera?:T.Vector3,hasWall?:(id:string)=>boolean){
  if(this.dead||!viewer)return;
  this.balconies.clock(seconds,battery);
  if(seconds>=this.last&&seconds-this.last<.3)return;this.last=seconds;
  const buildings=nearestFacadeBuildings(this.near(viewer.x,viewer.z,battery?75:130),viewer,battery?80:140,battery?12:32)
    .filter((b:any)=>!hasWall||hasWall(String(b.id)));
  // Check real wall residency on every scheduled refresh. A wall can
  // stream in or disappear while the player waits in exactly one place.
  const eye:{x:number;y?:number;z:number}=camera??viewer;
  const layout=this.layout;
  if(layout && layout.x===viewer.x && layout.z===viewer.z && layout.battery===battery &&
     buildings.length===layout.buildings.length && buildings.every((b,i)=>b===layout.buildings[i])){
    if(!battery && (eye.x!==this.eye.x||eye.y!==this.eye.y||eye.z!==this.eye.z)){
      for(const p of this.contactBays)this.contacts.include(p,eye);
      this.contacts.flush();
      this.eye.x=eye.x;this.eye.y=eye.y;this.eye.z=eye.z;
    }
    // Pending image decodes must still reach the uniforms while parked.
    this.roofline.refreshFinish(battery);
    this.street.refreshFinish(battery);
    this.hardware.update(battery);
    return;
  }
  let contactCount=0;
  this.civic.update(viewer,battery);
  if(buildings.length)this.requestKit();
  const roofEdges:RoofEdge[]=[];
  const modules=[],openings:ReturnType<typeof streetOpenings>=[];
  for(const b of buildings){
    let bays=this.cache.get(b.id);
    if(!bays){
      const publicShell=CIVIC_EXTERIORS.has(String(b.id));
      bays=facadeModules(b,{allowEstimatedHeight:true,publicShell,onWall:this.contacts.mount,overlapsShop:this.overlapsShop,partyWalls:this.partyWalls});
      this.cache.set(b.id,bays);
      // Mirror the ordinary apartment ownership gate; never retint a named,
      // reviewed, civic, retail or otherwise specifically owned facade.
      if(!publicShell&&['apartments','residential'].includes(b.tags?.building)&&
        !Object.keys(b.tags||{}).some(k=>k.startsWith('addr:')||
          ['amenity','emergency','police','security','military','government','healthcare','historic','operator','brand','access'].includes(k))&&
        b.reviewedElevation==null&&!b.reviewedCentralRelation&&plainCivilianWall(b))
        for(const bay of bays)if(bay.flat&&bay.model==='window_bay')this.ordinaryWindowWeather.add(bay);
      this.apartmentTrim.register(b,bays,this.shades.register);
      const door=bays.find(p=>p.model==='entrance_bay');
      if(publicShell){
        // The generic kit uses a local datum. Match the streamed school shell.
        const base=buildingGround(b);
        for(const bay of bays)bay.y+=base;
      }else{
        this.roofCache.set(bays,rooflineLayout(b,door,this.raceRibbon,this.partyWalls,this.careerDetail?this.overlapsShop:undefined));
        this.streetCache.set(bays,streetOpenings(b,door,this.raceRibbon,this.overlapsShop,this.partyWalls));
      }
      if(door&&!publicShell){
        const seed=doorSeed(b,door);
        if(seed!=null){this.paints.set(door,seed);this.plaques.register(b,door);}
      }
    }
    for(const bay of bays){
      if(bay.model!=='window_bay'||!this.civic.replacesWindow(b.id,bay))modules.push(bay);
    }
    roofEdges.push(...(this.roofCache.get(bays)??[]));
    openings.push(...(this.streetCache.get(bays)??[]));
  }
  this.roofline.update(roofEdges,viewer,battery);
  this.sills.update(roofEdges,viewer,battery);
  this.street.update(openings,viewer,battery);
  this.trim.reset();this.plaques.reset();this.apartmentTrim.reset();this.shades.reset();
  // Nearest bays win regardless of footprint traversal and tall-building order.
  const distanceSq=(p:{x:number;z:number})=>(p.x-viewer.x)**2+(p.z-viewer.z)**2;
  modules.sort((a,b)=>distanceSq(a)-distanceSq(b));
  for(const p of modules){const batch=this.batches.get(p.model)!;if(!batch.parts.length)continue;
   const capacity=Math.min(batch.parts[0].instanceMatrix.count,battery?(p.model==='window_bay'?320:50):Infinity);if(batch.count>=capacity)continue;
   if(!battery){
     this.contacts.include(p,eye);
     if(this.careerDetail)this.contactBays[contactCount++]=p;
   }
   if(p.model==='window_bay')this.windows.include(batch.count,p,viewer,battery,this.ordinaryWindowWeather.has(p));
   if(p.model==='balcony_bay')this.balconies.include(p,viewer,battery);
   this.dummy.position.set(p.x,p.y,p.z);this.dummy.rotation.set(0,p.yaw,0);this.dummy.scale.set(p.scaleX??1,p.scaleY??1,1);this.dummy.updateMatrix();
   if(p.model==='window_bay'||p.model==='balcony_bay')this.apartmentTrim.include(p,this.dummy.matrix,viewer,battery);
   if(p.model==='window_bay')this.shades.include(p,this.dummy.matrix,viewer,battery);
   if(p.model==='entrance_bay'){
     this.trim.include(this.paints.get(p),this.dummy.matrix,viewer,battery);
     this.plaques.include(p,this.dummy.matrix,viewer,battery);
   }
   batch.add(p,this.dummy.matrix);
  }
  this.batches.forEach(batch=>batch.flush());
  this.contacts.flush();
  this.hardware.update(battery);
  this.balconies.flush(seconds,battery);
  this.windows.flush();
  this.trim.flush();this.plaques.flush();this.apartmentTrim.flush();this.shades.flush();
  const keep=new Set(buildings.map((b:any)=>b.id));for(const id of this.cache.keys())if(this.cache.size>64&&!keep.has(id))this.cache.delete(id);
  this.group.userData.visibleBuildings=buildings.length;
  if(this.careerDetail){
    this.contactBays.length=contactCount;
    this.layout={x:viewer.x,z:viewer.z,battery,buildings};
    this.eye.x=eye.x;this.eye.y=eye.y;this.eye.z=eye.z;
  }
 }
 retire(){this.dead=true;this.layout=undefined;this.contactBays.length=0;}
 dispose(){if(this.dead&&this.batches.size===0)return;this.retire();this.contacts.dispose();this.hardware.dispose();this.civic.dispose();this.roofline.dispose();this.sills.dispose();this.street.dispose();this.balconies.dispose();this.apartmentTrim.dispose();this.shades.dispose();this.windows.dispose();this.trim.dispose();this.plaques.dispose();this.group.removeFromParent();this.batches.forEach(batch=>batch.parts.forEach(m=>{m.dispose();if(!this.kitRoot)m.geometry.dispose();}));if(this.kitRoot)this.releaseKit(this.kitRoot);this.kitRoot=null;this.materials.forEach(m=>m.dispose());this.batches.clear();this.cache.clear();this.group.clear();}
}
