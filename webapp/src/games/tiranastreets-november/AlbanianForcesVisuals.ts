import {finishCareerForceVehicle} from './forceVehicleFinish';
import {nameTabs} from './forceNameTabs';
import {HumanModelLoader} from './HumanModelLoader';
import {loadCityAssetBytes} from './cityAssetBytes.mjs';
import {prepareForceUniform} from './forceUniformMaterials';
import {attachFictionalBackCode,FictionalBackCodes} from './fictionalBackCode';
import {prepareHumanMaterials} from './street-career/humanMaterials.mjs';
import {applyForceLOD,loadForceLOD,type ForceLOD} from './forceLOD';
import {alignVehicle} from '../tirana-east/terrainTransforms';
import {forcePersonBudget,forcePoseInterval} from './shared/parliamentCordon.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {mountPatrolBody} from './patrolSuspension';
import {alignOfficerEyes,careerOfficerIdentity} from './careerOfficerIdentity';
import {PursuitStride} from './forcePursuit';
import {resetForcePose,poseForce} from './forcePose';
import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {clearWeaponInstance, disposeWeaponResources} from './weaponModelResources';
import {authoredRollingWheels,rollWheels,type RollingWheel} from './rollingWheels';
import {prepareVehicleMaterials} from './vehicleMaterials';
import {forceVehicleFor, forceCharacterFor, type ForceAsset} from './shared/albanianForces.mjs';
import type {Point, NPC, Car} from './shared/engine.mjs';

export type ForceCar = Pick<Car, 'id' | 'x' | 'z' | 'heading' | 'speed' | 'steering' | 'steerAngle' | 'model' | 'forceVehicle' | 'responding' | 'braking' | 'yawRate'>;
export type ForceNPC = Pick<NPC, 'id' | 'x' | 'z' | 'heading' | 'speed' | 'kind' | 'motion' | 'health' | 'forceCharacter' | 'anim'> & Partial<Pick<NPC,'role'|'weapon'|'aimPitch'|'hitUntil'|'lookYaw'>> & {cordon?:string; y?:number};
export type ForceFrame = {mode?:string; cars: ForceCar[]; traffic: ForceCar[]; units: ForceCar[]; npcs: ForceNPC[]};
type Candidate = {key: string; asset: ForceAsset; entity: ForceCar | ForceNPC; distance: number; flashing: boolean};
type Source = {gltf: GLTF; frame: T.Group; used: number; lod?:ForceLOD;releaseMaterials?:()=>void};
type Actor = {
  root: T.Group; asset: ForceAsset; wheels: RollingWheel[]; steering: T.Object3D[];
  lamps: {material: T.MeshStandardMaterial; base: number; brake:boolean}[];
  suspension?:ReturnType<typeof mountPatrolBody>;
  mixer?: T.AnimationMixer; idle?: T.AnimationAction; walk?: T.AnimationAction;
  moving?: boolean;
  height?:number;
  gaitSpeed?:number;
  stride?:PursuitStride;
  poseTime?:number;
  lod?:boolean;
  releaseBackCode?:()=>void;
  identity?:ReturnType<typeof careerOfficerIdentity>;
  riding?:boolean;
};

/** Prefetch final models outside their visible range. Generic role models are
 * used only after a recorded load failure, never while a final model is pending. */
export class AlbanianForcesVisuals {
  readonly group = new T.Group();
  readonly errors = new Map<string, string>();
  private loader = new HumanModelLoader();
  configure(renderer:T.WebGLRenderer){this.loader.configure(renderer);}
  private readonly backCodes = new FictionalBackCodes();
  private sources = new Map<string, Source>();
  private actors = new Map<string, Actor>();
  private pending = new Map<string, AbortController>();
  private retries = new Map<string, {attempt:number; after:number}>();
  private desired = new Map<string, ForceAsset>();
  private dead = false;
  private frame = 0;
  private elapsed = 0;
  private waiters: (()=>void)[]=[];
  whenIdle(){return this.pending.size?new Promise<void>(resolve=>this.waiters.push(resolve)):Promise.resolve();}
  private settleWaiters(){if(!this.pending.size)for(const resolve of this.waiters.splice(0))resolve();}

  constructor(private readonly careerDetail=false) { this.group.name = 'Tirana:Albanian-Forces'; }

  ownsVehicle(car: ForceCar) {const a=forceVehicleFor(car);return !!a&&!this.errors.has(a.id);}
  ownsPerson(npc: ForceNPC) {const a=forceCharacterFor(npc);return !!a&&!this.errors.has(a.id);}
  has(key: string) { return this.actors.has(key); }
  getRoot(key: string) { return this.actors.get(key)?.root; }

  private pump() {
    if (this.dead) return;
    for (const asset of this.desired.values()) {
      if (this.pending.size >= 2) break;
      if (this.sources.has(asset.id) || this.pending.has(asset.id) || (this.retries.get(asset.id)?.after??0)>this.elapsed) continue;
      const abort = new AbortController();
      this.pending.set(asset.id, abort);
      void this.load(asset, abort);
    }
  }
  private async load(asset: ForceAsset, abort: AbortController) {
    // Original uniform GLBs are 6–7 MB; allow a normal mobile download to finish.
    const timer = setTimeout(() => abort.abort(), 45000);
    let gltf: GLTF | undefined;
    let lod:ForceLOD|undefined;
    try {
      const bytes = await loadCityAssetBytes(asset.url, {signal: abort.signal,reload:this.retries.has(asset.id)});
      if (this.dead) return;
      gltf = await this.loader.parseAsync(bytes, '/assets/tirana-streets/albanian-forces/glb/');
      if (this.dead) { disposeWeaponResources([gltf.scene]); return; }
      prepareForceUniform(gltf.scene,asset.id,this.careerDetail);
      if(this.careerDetail&&asset.id.endsWith('_officer')&&asset.id!=='renea_officer')alignOfficerEyes(gltf.scene);
      try{lod=await loadForceLOD(gltf,asset.id,bytes,abort.signal);this.errors.delete(asset.id+'/lod');}
      catch(error){if(!this.dead)this.errors.set(asset.id+'/lod',String(error));}
      if(this.dead){disposeWeaponResources([gltf.scene]);lod?.forEach(g=>g.dispose());gltf=undefined;lod=undefined;return;}
      const frame = prepareForceModel(gltf.scene, asset, this.careerDetail);
      const releaseMaterials=asset.category==='person'?prepareHumanMaterials(frame):undefined;
      this.sources.set(asset.id, {gltf, frame, used: this.frame,lod,releaseMaterials});
      this.errors.delete(asset.id);this.retries.delete(asset.id);
      gltf = undefined;lod=undefined;
      this.trim();
    } catch (error) {
      if (gltf) disposeWeaponResources([gltf.scene]);lod?.forEach(g=>g.dispose());
      if (!this.dead) {
        this.errors.set(asset.id, String(error));
        const attempt=(this.retries.get(asset.id)?.attempt??0)+1;
        this.retries.set(asset.id,{attempt,after:this.elapsed+Math.min(30,2**attempt)});
        console.warn('Albanian Forces model unavailable; existing unit retained:', asset.id, error);
      }
    } finally {
      clearTimeout(timer);
      this.pending.delete(asset.id);
      this.pump();this.settleWaiters();
    }
  }

  private create(key: string, asset: ForceAsset, source: Source, role?: string): Actor {
    const root = clone(source.frame) as T.Group;
    const actor: Actor = {root, asset, wheels: asset.category==='vehicle'?authoredRollingWheels(root,asset.wheelRadius):[], steering: [], lamps: []};
    root.name = key;
    root.traverse(o => {
      if (o.name.startsWith('Steer_')) actor.steering.push(o);
      if (o instanceof T.Mesh) {
        // Only emergency and brake lenses need private materials for flashing.
        const privateLamp = (m: T.Material) => {
          const brake=m.name.startsWith('Red rear lens');
          if (!(m instanceof T.MeshStandardMaterial) || (!brake&&!m.name.startsWith('Blue emergency'))) return m;
          const material = m.clone();
          actor.lamps.push({material, base: m.emissiveIntensity,brake});
          return material;
        };
        o.material = Array.isArray(o.material) ? o.material.map(privateLamp) : privateLamp(o.material);
      }
    });
    const spine=role==='operacionale' ? root.getObjectByName('spine02') : undefined;
    if (spine && asset.id==='fnsh_officer') {
      // Reuse the local vest and the same sewn tabs as the march crew.
      const tabs=nameTabs('OPERACIONALE');
      root.children[0].children[0].children[0].add(tabs);
      spine.attach(tabs);
      actor.releaseBackCode=()=>{tabs.removeFromParent();disposeWeaponResources([tabs]);};
    } else if (asset.id === 'fnsh_officer') {
      actor.releaseBackCode = attachFictionalBackCode(root,this.backCodes.codeFor(key));
    }
    if (asset.category === 'person') {
      actor.mixer = new T.AnimationMixer(root);
      const idle = source.gltf.animations.find(c => c.name === 'Idle');
      const walk = source.gltf.animations.find(c => c.name === 'Walk');
      if (idle) actor.idle = actor.mixer.clipAction(idle);
      if (walk) actor.walk = actor.mixer.clipAction(walk);
      actor.idle?.play();
      if(this.careerDetail&&asset.id.endsWith('_officer')){
        actor.identity=careerOfficerIdentity(root,asset.id!=='renea_officer');
      }
    }
    this.group.add(root);
    this.actors.set(key, actor);
    return actor;
  }

  update(state: ForceFrame, viewer: Point, time: number, dt: number, battery = false) {
    if (this.dead) return;
    this.frame++;
    const resumed=!Number.isFinite(dt)||dt>.25;
    this.elapsed+=Number.isFinite(dt)?Math.max(0,Math.min(dt,.25)):0;
    dt=Number.isFinite(dt)?Math.max(0,Math.min(dt,.1)):0;
    const distance = (e: Point) => Math.hypot(e.x - viewer.x, e.z - viewer.z);
    const vehicles: Candidate[] = [];
    for (const car of [...state.cars, ...state.traffic, ...state.units]) {
      const asset = forceVehicleFor(car), d = distance(car);
      if (asset && d < (battery ? 180 : 350)) vehicles.push({
        key: car.id, asset, entity: car, distance: d,
        flashing: !!car.responding,
      });
    }
    const people: Candidate[] = [];
    for (const npc of state.npcs) {
      const asset = forceCharacterFor(npc), d = distance(npc);
      if (asset && (npc.motion !== 'drive' || npc.anim === 'ride') && d < (battery ? 100 : 220)) people.push({
        key: `npc-${npc.id}`, asset, entity: npc, distance: d, flashing: false,
      });
    }
    const nearest = (a: Candidate, b: Candidate) => a.distance - b.distance || a.key.localeCompare(b.key);
    const cap = battery ? 5 : 12;
    const cordonLODReady=people.filter(c=>(c.entity as ForceNPC).cordon).every(c=>this.sources.get(c.asset.id)?.lod);
    const selected = [...vehicles.sort(nearest).slice(0, cap), ...people.sort(nearest).slice(0, forcePersonBudget(people,battery,cordonLODReady))];
    const keep = new Set(selected.map(c => c.key));
    for (const key of this.actors.keys()) if (!keep.has(key)) this.remove(key);
    // Queue the closest original uniforms before the larger vehicle files.
    this.desired = new Map([...selected,...people.filter(c=>(c.entity as ForceNPC).cordon&&c.distance<95)].sort((a,b)=>Number(b.asset.category==='person')-Number(a.asset.category==='person')||nearest(a,b)).map(c => [c.asset.id, c.asset]));
    let detailedCordon=0;
    for (const c of selected) {
      if(c.distance>(c.asset.category==='person'?(battery?85:180):(battery?140:260))){const old=this.actors.get(c.key);if(old)old.root.visible=false;continue;}
      const source = this.sources.get(c.asset.id);
      if (!source) continue;
      source.used = this.frame;
      let actor = this.actors.get(c.key);
      if (actor && actor.asset.id !== c.asset.id) { this.remove(c.key); actor = undefined; }
      actor ||= this.create(c.key, c.asset, source, (c.entity as ForceNPC).role);
      if((c.entity as ForceNPC).cordon&&source.lod){
        // Four nearby hero uniforms at most; battery uses the same rig at LOD.
        // Hysteresis avoids changing topology repeatedly at the distance edge.
        const detailed=!battery&&c.distance<(actor.lod?14:20)&&detailedCordon<4;
        if(detailed)detailedCordon++;
        if(actor.lod!==!detailed){
          actor.identity?.clear();
          applyForceLOD(actor.root,source.lod,!detailed);
          actor.lod=!detailed;
          actor.riding=undefined;
        }
      }
      actor.root.visible=true;
      const e = c.entity, person = c.asset.category === 'person';
      const first = !actor.root.userData.placed;
      const oldX=actor.root.position.x,oldZ=actor.root.position.z;
      const relocated=first||resumed||Math.hypot(e.x-oldX,e.z-oldZ)>8;
      const alpha = relocated ? 1 : 1-Math.exp(-dt*(person?12:18));
      const ground=person && Number.isFinite((e as ForceNPC).y) ? (e as ForceNPC).y! : groundHeight(e.x,e.z);
      actor.root.position.x+=(e.x-actor.root.position.x)*alpha;
      actor.root.position.z+=(e.z-actor.root.position.z)*alpha;
      actor.root.position.y=ground+(person?.06:.03);
      const prevYaw=actor.root.rotation.y;
      actor.root.rotation.y += Math.atan2(Math.sin(e.heading + Math.PI - actor.root.rotation.y), Math.cos(e.heading + Math.PI - actor.root.rotation.y)) * (first ? 1 : 1-Math.exp(-Math.max(0,dt)*14));
      if(!person)alignVehicle(actor.root,e.heading+Math.PI);
      actor.root.userData.placed = true;
      if (person) {
        const npc = e as ForceNPC, riding = npc.motion === 'drive';
        if(actor.identity&&actor.riding!==riding){
          actor.identity.assign(c.key);
          if(riding)actor.root.scale.setScalar(1); // retain original seat / grip calibration
          actor.riding=riding;
        }
        const measured=relocated||dt<=0?0:Math.min(7,Math.hypot(actor.root.position.x-oldX,actor.root.position.z-oldZ)/dt);
        actor.gaitSpeed=relocated?0:(actor.gaitSpeed||0)+(measured-(actor.gaitSpeed||0))*(1-Math.exp(-dt*12));
        const moving=actor.gaitSpeed>(actor.moving?.08:.18)&&npc.health>0&&!riding;
        const height=riding?.38:npc.anim==='cover'?-.32:npc.anim==='assist'?-.21:.06;
        actor.height=(actor.height??height)+(height-(actor.height??height))*(1-Math.exp(-dt*(npc.anim==='assist'?8:12)));
        // Only close, moving Career officers need the pursuit layer. A
        // relocation or a vehicle handoff must not preserve a previous stride.
        if(relocated||riding||npc.health<=0)actor.stride=undefined;
        const pursuit=state.mode==='solo'&&moving&&c.distance<(battery?24:46)
          &&(npc.anim==='run'||npc.anim==='walk'||!npc.anim);
        if(pursuit&&actor.gaitSpeed>1.9)actor.stride??=new PursuitStride();
        if(actor.stride){
          actor.stride.update(pursuit?actor.gaitSpeed:0,dt,dt>0?(actor.root.rotation.y-prevYaw)/dt:0);
        }
        actor.root.position.y=ground+actor.height-(actor.stride?.drop??0);
        actor.root.rotation.x = npc.health <= 0 ? -Math.PI / 2 : 0;
        if (actor.moving !== moving) {
          (moving ? actor.walk : actor.idle)?.reset().fadeIn(.18).play();
          (moving ? actor.idle : actor.walk)?.fadeOut(.18);
          actor.moving = moving;
        }
        actor.poseTime=(actor.poseTime||0)+dt;
        // Nearby combat stays at render rate; distant original uniforms retain
        // their rigs with 20/10 Hz skeletal sampling and smooth root movement.
        if(first||actor.poseTime>=forcePoseInterval(c.distance,npc.anim||'idle',moving,npc.cordon)){
          const poseDt=actor.poseTime;actor.poseTime=0;resetForcePose(actor.root);
          // Speed changes stride cadence, never the real-time fade clock.
          // Slow movement and sprinting therefore blend over the same .18 s.
          actor.walk?.setEffectiveTimeScale(moving?Math.min(2.8,Math.max(.15,actor.gaitSpeed/1.4)):1);
          actor.idle?.setEffectiveTimeScale(1);
          if(npc.health>0)actor.mixer?.update(poseDt);
          poseForce(actor.root,npc.anim||(moving?'walk':'idle'),npc.health>0,poseDt,npc.aimPitch||0,npc.anim==='assist'||npc.anim==='check-in'?undefined:npc.weapon??undefined,
            time,npc.hitUntil,npc.lookYaw,actor.stride);
        }
      } else {
        const car = e as ForceCar;
        if(state.mode==='solo'&&actor.wheels.length===4){
          if(car.responding&&!actor.suspension)actor.suspension=mountPatrolBody(actor.root,c.asset.wheelRadius);
          actor.suspension?.advance(car.speed,car.yawRate??0,!!car.braking,dt,relocated);
        }
        rollWheels(actor.wheels,car.speed,dt);
        for (const steer of actor.steering) steer.rotation.y = -(car.steerAngle??car.steering*.32);
        actor.lamps.forEach((lamp, i) => {
          const lit=lamp.brake ? !!car.braking : c.flashing && Math.sin(time * 18 + i * Math.PI)>0;
          lamp.material.emissiveIntensity=lit?4:lamp.base;
        });
      }
    }
    this.trim();
    this.pump();
  }

  retryFailed() {
    for(const key of this.errors.keys())if(key.endsWith('/lod')){
      const id=key.slice(0,-4),source=this.sources.get(id);if(!source)continue;
      for(const [actorId,actor]of this.actors)if(actor.asset.id===id)this.remove(actorId);
      source.releaseMaterials?.();disposeWeaponResources([source.frame]);source.lod?.forEach(g=>g.dispose());this.sources.delete(id);
    }
    this.errors.clear();this.retries.clear();this.pump();
  }
  private remove(key: string) {
    const actor = this.actors.get(key);
    if (!actor) return;
    actor.mixer?.stopAllAction();
    actor.mixer?.uncacheRoot(actor.root);
    const skeletons=new Set<T.Skeleton>();actor.root.traverse(o=>{if(o instanceof T.SkinnedMesh)skeletons.add(o.skeleton);});
    skeletons.forEach(s=>s.dispose());
    actor.lamps.forEach(lamp => lamp.material.dispose());
    actor.releaseBackCode?.();
    clearWeaponInstance(actor.root);
    actor.root.removeFromParent();
    this.actors.delete(key);
  }
  private trim() {
    const live = new Set([...this.actors.values()].map(a => a.asset.id));
    for (const [id, source] of [...this.sources].sort((a, b) => a[1].used - b[1].used)) {
      if (this.sources.size <= 8) break;
      if (live.has(id) || this.desired.has(id)) continue;
      source.releaseMaterials?.();disposeWeaponResources([source.frame]);source.lod?.forEach(g=>g.dispose());
      this.sources.delete(id);
    }
  }
  dispose() {
    if (this.dead) return;
    this.dead = true;
    for (const abort of this.pending.values()) abort.abort();
    for (const key of this.actors.keys()) this.remove(key);
    for (const source of this.sources.values()){source.releaseMaterials?.();disposeWeaponResources([source.frame]);source.lod?.forEach(g=>g.dispose());}
    this.sources.clear(); this.desired.clear(); this.errors.clear();this.retries.clear();
    for(const resolve of this.waiters.splice(0))resolve();
    this.backCodes.dispose();
    this.loader.dispose();this.group.removeFromParent();
  }
}

/** Preserve metres, PBR maps, rig tracks, and wheel pivots from the pack. */
export function prepareForceModel(scene: T.Group, asset: ForceAsset, careerDetail=false): T.Group {
  if(asset.category==='vehicle')prepareVehicleMaterials(scene);
  if(careerDetail&&asset.category==='vehicle')finishCareerForceVehicle(scene,asset.id);
  const facing = new T.Group();
  facing.add(scene);
  // Pack vehicles face +X. Existing game actor models face +Z before heading.
  if (asset.category === 'vehicle') facing.rotation.y = -Math.PI / 2;
  facing.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(facing), size = bounds.getSize(new T.Vector3());
  if (!Number.isFinite(size.y) || size.y < .01) throw Error('Invalid force model bounds');
  const center = bounds.getCenter(new T.Vector3());
  const offset = new T.Group();
  offset.position.set(-center.x, -bounds.min.y, -center.z);
  offset.add(facing);
  const frame = new T.Group(); frame.add(offset);
  frame.traverse(o => { if (o instanceof T.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  return frame;
}
