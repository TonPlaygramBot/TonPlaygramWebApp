import {alignVehicle} from '../tirana-east/terrainTransforms';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {COLLECTION_DRIVER_URL, collectionVehicleFor, type CollectionVehicle} from './shared/vehicleCollection.mjs';
import {createNpcVehicleDriver} from './NpcVehicleDriver';
import {clearWeaponInstance, disposeWeaponResources} from './weaponModelResources';
import {prepareModelWheels,collectRollingWheels,rollWheels,type RollingWheel} from './rollingWheels';
import {prepareVehicleMaterials} from './vehicleMaterials';
import {loadCityAssetBytes} from './cityAssetBytes.mjs';
import {FleetSelection} from './shared/fleetSelection.mjs';
import {CivilianPlateRegistry} from './shared/civilianAppearance.mjs';
import {applyCivilianAppearance,type CivilianAppearance} from './CivilianVehicleAppearance';

export type CollectionCar = {
  id:string; collectionVehicle?:string; x:number; z:number; heading:number;
  driver?:string|null; npcDriver?:boolean; speed?:number;steering?:number;steerAngle?:number;
};
type Actor = {root:T.Group; driver?:T.Group; assetId:string; wheels:RollingWheel[];appearance:CivilianAppearance};
type Source = {root:T.Group; used:number};
type Options = {range?:number; maxVisible?:number;registrations?:CivilianPlateRegistry;careerStreaming?:boolean};

/** Demand loading and shared caches bound memory on phones. Every visible car
 * uses the approved full mesh/PBR maps, including battery mode: no LOD swaps,
 * geometry decimation or texture resizing. Isolated body paint and game-only plates are optional per actor. */
export class CollectionVehicleVisuals {
  readonly group = new T.Group();
  readonly errors = new Map<string,string>();
  private draco = new DRACOLoader().setDecoderPath('/assets/tirana-streets/imported/draco/').setWorkerLimit(1);
  private loader = new GLTFLoader().setDRACOLoader(this.draco);
  private sources = new Map<string,Source>();
  private actors = new Map<string,Actor>();
  private pending = new Map<string,AbortController>();
  private readonly desired = new Map<string,CollectionVehicle>();
  private readonly careerStreaming:boolean;
  private readonly ahead=new Map<string,CollectionVehicle>();
  private readonly occupied=new Set<string>();
  private readonly failedWarmups=new Set<string>();
  private readonly retryAt=new Map<string,number>();
  private human?:T.Group;
  private dead=false;
  private frame=0;
  private waiters: (()=>void)[]=[];
  whenIdle(){return this.pending.size?new Promise<void>(resolve=>this.waiters.push(resolve)):Promise.resolve();}
  private settleWaiters(){if(!this.pending.size)for(const resolve of this.waiters.splice(0))resolve();}

  private readonly range:number;
  private readonly maxVisible:number;
  private readonly selection:FleetSelection<CollectionCar>;
  private targetPosition=new T.Vector3();
  private readonly registrations:CivilianPlateRegistry;
  constructor(options:Options={}) {
    this.careerStreaming=options.careerStreaming===true;
    this.registrations=options.registrations??new CivilianPlateRegistry();
    this.range=options.range??260;this.maxVisible=options.maxVisible??12;
    this.selection=new FleetSelection({range:this.range,maxVisible:this.maxVisible,eligible:car=>!!collectionVehicleFor(car)});
    this.group.name='Tirana:original-ten-car-collection';
    this.group.userData.quality='Original GLB geometry and PBR maps; no LOD reduction';
  }
  owns(car:CollectionCar){const a=collectionVehicleFor(car);return !!a&&!this.errors.has(a.id);}
  has(id:string){return this.actors.has(id);}
  getRoot(id:string){return this.actors.get(id)?.root;}
  get loadedCount(){return this.actors.size;}
  retryFailed(){this.errors.clear();this.failedWarmups.clear();this.retryAt.clear();this.pump();}

  private needsDriver() {
    if(!this.careerStreaming)return this.sources.size>0&&this.desired.size>0;
    // Only a loaded, in-range vehicle can use the optional passenger rig.
    for(const id of this.occupied)if(this.sources.has(id))return true;
    return false;
  }
  // Only a fresh, in-range selection can consume one timeout retry. Keep
  // the fallback mesh visible until that request has actually succeeded.
  private eligible(id:string,now:number) {
    return !this.pending.has(id) && (!this.errors.has(id) || (this.retryAt.get(id)??Infinity)<=now);
  }
  private pump(now=-1) {
    if(this.dead)return;
    if(this.pending.size<2&&!this.human&&this.eligible('driver',now)&&this.needsDriver()){
      void this.load('driver',COLLECTION_DRIVER_URL);
    }
    for(const asset of this.desired.values()){
      if(this.pending.size>=2)break;
      if(!this.sources.has(asset.id)&&this.eligible(asset.id,now))void this.load(asset.id,asset.url);
    }
    // Warm one extra model only after current demand has settled. Leave
    // the other slot free if the player changes vehicles or districts.
    if(this.pending.size)return;
    for(const asset of this.ahead.values()){
      if(this.sources.has(asset.id)||this.errors.has(asset.id)||this.failedWarmups.has(asset.id))continue;
      void this.load(asset.id,asset.url,true);
      break;
    }
  }
  private async load(id:string,url:string,warming=false) {
    const abort=new AbortController();this.pending.set(id,abort);
    // The shared byte queue starts the transfer deadline when a lane opens.
    // Counting queued time here would abort healthy loads before they start.
    this.retryAt.delete(id);
    let root:T.Group|undefined;
    try {
      const bytes=await loadCityAssetBytes(url,{signal:abort.signal});
      if(this.dead)return;
      root=(await this.loader.parseAsync(bytes,url.slice(0,url.lastIndexOf('/')+1))).scene;
      if(this.dead){disposeWeaponResources([root]);return;}
      if(id==='driver')this.human=root;
      else {
        prepareModelWheels(root,id);
        prepareVehicleMaterials(root,{collectionAssetId:id});
        this.sources.set(id,{root,used:this.frame});
      }
      this.errors.delete(id);
      root=undefined;
      this.trim();
    } catch(error) {
      if(root)disposeWeaponResources([root]);
      // A missed prediction gets one regular attempt on entry. Never
      // retry a failed speculative transfer on every animation frame.
      if(!this.dead){
        if(warming)this.failedWarmups.add(id);
        else {
          if(this.careerStreaming && !this.errors.has(id) && !this.failedWarmups.has(id) &&
             (error as {cityAssetTimeout?:boolean})?.cityAssetTimeout===true){
            this.retryAt.set(id,performance.now()+2000);
          }
          this.errors.set(id,String(error));
        }
      }
    } finally {
      this.pending.delete(id);
      // Let in-flight decoding settle before terminating its worker on disposal.
      if(this.dead&&this.pending.size===0)this.draco.dispose();
      else this.pump();
      this.settleWaiters();
    }
  }
  update(cars:readonly CollectionCar[], viewer:{x:number;z:number}, dt:number, playerCarId?:string|null, viewerSpeed=0) {
    if(this.dead)return;
    this.frame++;
    const distance=(c:CollectionCar)=>Math.hypot(c.x-viewer.x,c.z-viewer.z);
    const now=performance.now();
    const selected=this.selection.select(cars,viewer,playerCarId,now);
    const keep=new Set(selected.map(c=>c.id));
    for(const id of this.actors.keys())if(!keep.has(id))this.remove(id);
    this.desired.clear();
    this.occupied.clear();
    this.ahead.clear();
    let created=0,driversCreated=0;
    for(const car of selected){
      const asset=collectionVehicleFor(car)!;
      const metres=distance(car);
      if(metres>this.range&&car.id!==playerCarId){
        const old=this.actors.get(car.id);
        if(old)old.root.visible=false;
        if(!this.careerStreaming)this.desired.set(asset.id,asset);
        else{
          // Four seconds of travel for both vehicles, plus a walking
          // margin. FleetSelection still caps the outer ring at 140 m.
          const travelSpeed=Math.abs(viewerSpeed)+Math.abs(car.speed??0);
          const lead=Math.min(140,16+4*travelSpeed);
          // In a stationary cluster warm only the nearest extra model.
          // Moving traffic keeps its lead even while the viewer stands still.
          if(metres<=this.range+lead && (travelSpeed>0||!this.ahead.size) &&
             !this.desired.has(asset.id) && !this.failedWarmups.has(asset.id) && !this.errors.has(asset.id)){
            this.ahead.set(asset.id,asset);
          }
        }
        continue;
      }
      this.ahead.delete(asset.id);
      this.desired.set(asset.id,asset);
      const seated=(!this.careerStreaming||car.id!==playerCarId)&&car.npcDriver!==false&&
        (!car.driver||car.driver.startsWith('civic-driver:'));
      if(this.careerStreaming&&seated)this.occupied.add(asset.id);
      const source=this.sources.get(asset.id);
      let actor=this.actors.get(car.id);
      if(actor&&actor.assetId!==asset.id){this.remove(car.id);actor=undefined;}
      // A failed or slow occupant download must never hide the entire car.
      if(!source)continue;
      source.used=this.frame;
      if(!actor){
        // A shared source can satisfy a full traffic queue at once. Spread
        // skeleton cloning and GPU uploads over frames; prioritize the driver.
        if(created>=2&&car.id!==playerCarId)continue;created++;
        const root=new T.Group();root.name=car.id;
        root.userData={collectionVehicle:asset.id,sourceURL:asset.url,sha256:asset.sha256};
        root.add(clone(source.root));
        actor={root,assetId:asset.id,wheels:collectRollingWheels(root),appearance:applyCivilianAppearance(root,source.root,asset.id,car.id,'x',this.registrations)};this.actors.set(car.id,actor);this.group.add(root);
        root.position.set(car.x,groundHeight(car.x,car.z)+.03,car.z);root.rotation.y=car.heading+Math.PI/2;
      }
      actor.root.visible=true;
      actor.appearance.showPlates(metres<=45||car.id===playerCarId);
      const alpha=car.id===playerCarId?1:1-Math.exp(-Math.max(0,dt)*18);
      actor.root.position.lerp(this.targetPosition.set(car.x,groundHeight(car.x,car.z)+.03,car.z),alpha);
      actor.root.rotation.y+=Math.atan2(Math.sin(car.heading+Math.PI/2-actor.root.rotation.y),Math.cos(car.heading+Math.PI/2-actor.root.rotation.y))*alpha;
      alignVehicle(actor.root,car.heading+Math.PI/2);
      rollWheels(actor.wheels,car.speed??0,dt);
      for(const wheel of actor.wheels)if(wheel.steer)wheel.steer.rotation.y=-(car.steerAngle??(car.steering||0)*.32);
      // Waiting NPCs yield the seat when a player takes control. Player state is
      // authoritative; no NPC remains superimposed on a player or FPS camera.
      if(!actor.driver&&(seated||!this.careerStreaming)&&this.human&&!this.errors.has('driver-rig')&&driversCreated<2){
        try { actor.driver=createNpcVehicleDriver(this.human,asset,car.id);actor.root.add(actor.driver);driversCreated++; }
        catch(error){this.errors.set('driver-rig',String(error));}
      }
      // Scripted civic drivers reserve their seat just like a player, while
      // still needing the ordinary seated NPC mesh inside the convoy car.
      if(actor.driver)actor.driver.visible=seated;
    }
    this.trim();this.pump(now);
    this.group.userData.loadedCars=this.actors.size;
    this.group.userData.errors=Object.fromEntries(this.errors);
  }
  private remove(id:string){
    const actor=this.actors.get(id);if(!actor)return;
    actor.appearance.dispose();clearWeaponInstance(actor.root);actor.root.removeFromParent();this.actors.delete(id);
  }
  private trim(){
    const live=new Set([...this.actors.values()].map(a=>a.assetId));
    for(const [id,source] of [...this.sources].sort((a,b)=>a[1].used-b[1].used)){
      if(this.sources.size<=4)break;
      if(live.has(id)||this.desired.has(id)||this.ahead.has(id))continue;
      disposeWeaponResources([source.root]);this.sources.delete(id);
    }
  }
  dispose(){
    if(this.dead)return;this.dead=true;
    for(const a of this.pending.values())a.abort();
    for(const id of this.actors.keys())this.remove(id);
    disposeWeaponResources([...this.sources.values()].map(s=>s.root));this.sources.clear();
    if(this.human)disposeWeaponResources([this.human]);this.human=undefined;
    this.desired.clear();this.ahead.clear();this.occupied.clear();this.failedWarmups.clear();this.retryAt.clear();
    this.group.removeFromParent();for(const resolve of this.waiters.splice(0))resolve();
    if(!this.pending.size)this.draco.dispose();
  }
}
