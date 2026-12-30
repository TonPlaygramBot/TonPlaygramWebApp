import { maskHead } from './firstPersonShadow';
export { maskHead };
import {lanaCraftMotion,LANA_CRAFT_DRAFT} from '../lanaWatercraftLayout.mjs';
import {LANA_SKI_Y,type LanaCraft} from './lanaJetSki.mjs';
import {pocketWeapon,isPocketWeapon} from '../PocketWeapons';
import { weaponPose, weaponAnchors, weaponHandFrame } from './weaponPose.mjs';
import {advanceRoyaleAuthoredGait,sampleRoyaleAuthoredFoot,type RoyaleAuthoredGait} from './royaleAuthoredGait.mjs';
import {applyRoyaleAuthoredMotion,applyRoyaleTraversalAccent,applyRoyaleAthleticAccent,royaleCrouchPhase} from './royaleAuthoredMotion.mjs';
import {RoyaleLandingCue,RoyaleAthleticCue} from './royaleLandingCue.mjs';
import {advanceRoyaleHeldStride,royaleHeldMotion} from './royaleHeldMotion.mjs';
import {sampleRoyalePickup} from './royalePickupMotion.mjs';
import { cosmeticSocket, seatCosmeticProp, supportHandRelease } from './heldItemPresentation.mjs';
import * as T from 'three';
import { AvatarCarry, legacyDisplayModel, shadeAvatarArtwork } from './AvatarCarry';
import { ForegroundFrame } from './ForegroundFrame';
import {royaleParachuteGrip} from '../battle-royale/royaleParachutePose.mjs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Actor } from '../cityBaseRenderer';
import type { Player, Car } from '../shared/engine.mjs';
import type { BodyState } from './StreetSimulation.mjs';
import { avatarArtwork, finishArtwork, finishSlot } from './avatarArtwork';
import { weaponModelUrl } from '../livingVisuals';
import {calibrateWeaponModel, hideAuthoredWeaponHands} from '../weaponCalibration';
import { WEAPON_BY_ID } from '../shared/weapons.mjs';
import {
  prepareWeaponScene,
  releaseBatchedSourceGeometry,
  disposeWeaponResources
} from '../weaponModelResources';
import { direction3 } from './spatialCore.mjs';
import { carPoint, vehicleAnchors, steeringWheelContacts, steeringWheelAngle, STEERING_WHEEL_AXIS } from './vehicleCore.mjs';
import {driverUp,driverDirection} from '../shared/driverView.mjs';
import {alignCareerPalm,calibrateCareerPalms,poseTuriHeldHand,blendTuriFreeHand,solveHumanoidGrip,humanoidPalmPoint,poseHumanoidFist,calibrateHumanoidFist,turiFistWeight,mapTuriHandAnatomy,correctTuriWalkFingers} from './humanoidHands.mjs';
import {canonicalHumanoidBone, humanoidBones, solveHumanoidLimb, HumanoidLegPose} from './humanoidRig.mjs';
import {groundMotion,groundCadence,stridePhase,turiGroundCadence,type GroundMotion} from './groundMotion.mjs';
import {TuriMotionFade} from './turiMotionFade';
import {TuriLookImpact,usesTuriLookImpact} from './turiLookImpact.mjs';
import {TuriMomentum} from './turiMomentum';
import {TuriLowPose} from './turiLowPose';
import {TuriStance} from './turiStance';
import {TuriWristPose} from './turiWristPose';
import {TuriArmTransition} from './turiArmTransition';
import {TuriVaultPresentation} from './turiVaultPresentation.mjs';
import {easeTuriWristTarget,poseTuriMelee,sampleTuriPunch} from './turiMeleePresentation.mjs';
import type {TuriJumpPresentation} from './turiJumpPresentation.mjs';
const v = new T.Vector3(),
  q = new T.Quaternion();
const armPose = solveHumanoidLimb;
type Palm = {right:number;height:number;forward:number};
export type MarchPose = {
  guard:boolean; fall:number; health:number;
  travel?:{travelX:number;travelZ:number};
  retreat?:{yaw:number;speed:number};
  escort?:{yaw:number;speed:number;impact:number;duck:number;rise:number;door?:{x:number;z:number}};
  hands?:{right:Palm;left?:Palm;open:boolean};
};

export class FirstPersonBody {
  private readonly carry = new AvatarCarry();
  private readonly foreground = new ForegroundFrame();
  private frameDisplay(camera:T.PerspectiveCamera) {
    const model=this.mounted;
    if (!this.firstPerson || !this.heldViewId || !this.weapon.visible || !this.actor || !model) {
      this.foreground.clear();
      return;
    }
    this.foreground.update(camera,this.actor.group,this.weapon,model,this.heldAim,this.carry.release);
  }
  private custodyDown = 0;
  readonly weapon = new T.Group();
  readonly errors: string[] = [];
  private drops = new Map<string, T.Group>();
  private actor?: Actor;
  private bones = new Map<string, T.Bone>();
  private rests = new Map<T.Bone, T.Quaternion>();
  private readonly clipPose = new Map<T.Bone,T.Quaternion>();
  private readonly heldStride = new T.Vector3();
  private readonly careerHandGait:RoyaleAuthoredGait={kind:'walk',phase:0,mix:1,weight:0};
  private readonly contactPalm = new T.Vector3();
  private readonly contactScratch = new T.Vector3();
  private readonly supportInward = new T.Vector3();
  private readonly shoulderLine = new T.Vector3();
  private readonly carryPalm = new T.Vector3();
  private legPose?: HumanoidLegPose;
  private turiLookImpact?: TuriLookImpact;
  private momentum?: TuriMomentum;
  private lowPose?: TuriLowPose;
  private turiWrists?: TuriWristPose;
  private turiArms?: TuriArmTransition;
  private stance?: TuriStance;
  private turiVault?: TuriVaultPresentation;
  private hasLocomotion = false;
  private release?: () => void;
  private aborts = new Set<AbortController>();
  private failed = new Set<string>();
  private retryAt = new Map<string,number>();
  private attempts = new Map<string,number>();
  private models = new Map<string, T.Group>();
  private readonly sharedArt = new Map<string,T.Group>();
  private loading = new Set<string>();
  private requests = new Map<string, Promise<void>>();
  private dead = false;
  private mounted?: T.Group;
  private readonly displayModels = new Map<string,T.Group>();
  private firstPerson = true;
  private gait = 0;
  private motion = '';
  private running = false;
  private neutralRunEpisode = false;
  private moving = false;
  private groundPose?: GroundMotion;
  private activeMotion?: T.AnimationAction;
  private readonly turiMotionFade = new TuriMotionFade();
  private motionActions: T.AnimationAction[] = [];
  private freeArmClips = new Set<T.AnimationAction>();
  private airBlend = 0;
  private ascentBlend = 0;
  private turiJump?: TuriJumpPresentation;
  private turiJumpLoading = false;
  private turiJumpFeet = new Map<string,T.Vector3>();
  private readonly riderFeet = new Map<string,T.Quaternion>();
  private legTarget = new T.Quaternion();
  private legEuler = new T.Euler();
  private previousYaw?: number;
  private heldViewId?:string;
  private heldAim=0;
  private royaleLanding=new RoyaleLandingCue();
  private royaleAthletic=new RoyaleAthleticCue();
  private royaleGait?:RoyaleAuthoredGait;
  private royaleFootOffset=new T.Vector3();
  private royaleFootTarget=new T.Vector3();
  private muzzle = new T.Mesh(
    new T.ConeGeometry(0.035, 0.12, 6),
    new T.MeshBasicMaterial({ color: 0xffe5a6, transparent:true, depthWrite:false, blending:T.AdditiveBlending })
  );
  constructor(private scene: T.Scene) {
    this.weapon.name = 'first-person-held-weapon';
    scene.add(this.weapon);
    this.muzzle.rotation.x = Math.PI / 2;
    this.muzzle.position.z = 0.48;
    this.muzzle.visible = false;
    this.weapon.add(this.muzzle);
  }
  setEyeView(firstPerson: boolean, camera:T.PerspectiveCamera) {
    if(this.actor)this.bind(this.actor,firstPerson);
    this.frameDisplay(camera);
  }
  // The player's pose is resolved before the follow camera. A short
  // incoming-round cut can show the whole player for several consecutive
  // frames while the selected view (and pose) stays first person.
  private syncEyeMask(actor: Actor, firstPerson: boolean) {
    actor.personalAvatarMount?.setFirstPerson(firstPerson);
    if (firstPerson === !!this.release) return;
    this.release?.();
    this.release = firstPerson ? maskHead(actor.group) : undefined;
  }
  private bind(actor: Actor, firstPerson: boolean, deferEyeMask = false) {
    if (!firstPerson || this.actor!==actor) this.foreground.clear();
    if (this.actor === actor) {
      if (this.firstPerson !== firstPerson) {
        this.turiArms?.reset();
        this.turiWrists?.reset();
        this.firstPerson = firstPerson;
      }
      if (!deferEyeMask) this.syncEyeMask(actor, firstPerson);
      return;
    }
    this.release?.();
    this.release = undefined;
    this.actor = actor;
    this.carry.reset();
    this.heldViewId=undefined;
    this.royaleLanding.reset();
    this.royaleAthletic.reset();
    this.royaleGait=undefined;
    this.turiJump=undefined;
    this.turiJumpLoading=false;
    const canonical=actor.model === 'local-player' && usesTuriLookImpact(actor.group);
    // Share Turi's measured cadence, stance, jump, fall and recovery with
    // fitted Career rigs. Finger indices and wrist offsets belong to Turi.
    const useTuriRig=canonical || (actor.model==='local-player' && !!actor.group.userData.careerCharacter);
    const rigBones=humanoidBones(actor.group);
    this.bones = canonical ? mapTuriHandAnatomy(rigBones) : rigBones;
    if(useTuriRig && !canonical)calibrateCareerPalms(actor.group,this.bones);
    this.lowPose = useTuriRig ? new TuriLowPose(actor.group,this.bones) : undefined;
    this.momentum = useTuriRig ? new TuriMomentum(this.bones) : undefined;
    this.clipPose.clear();
    // Cache the raw mixer output before applying any presentation layers.
    if(useTuriRig) for(const bone of this.bones.values())
      this.clipPose.set(bone,bone.quaternion.clone());
    this.rests.clear();
    actor.group.traverse((o) => {
      if (o instanceof T.Bone) {
        this.rests.set(o, o.quaternion.clone());
      }
    });
    this.legPose = new HumanoidLegPose(actor.group, this.bones);
    this.turiLookImpact = useTuriRig
      ? new TuriLookImpact(actor.group, this.bones) : undefined;
    this.turiWrists=canonical ? new TuriWristPose(this.bones) : undefined;
    this.turiArms=useTuriRig ? new TuriArmTransition(this.bones) : undefined;
    this.stance=useTuriRig ? new TuriStance(actor.group,this.bones) : undefined;
    this.turiVault=useTuriRig ? new TuriVaultPresentation(actor.group,this.bones) : undefined;
    this.turiJumpFeet=new Map();
    this.riderFeet.clear();
    if(this.turiLookImpact)for(const side of ['left','right'] as const){
      calibrateHumanoidFist(this.bones,side);
      const foot=this.bones.get(side+'foot');
      if(foot)this.riderFeet.set(side,actor.group.getWorldQuaternion(new T.Quaternion()).invert().multiply(foot.getWorldQuaternion(q)));
      if(foot)this.turiJumpFeet.set(side,actor.group.worldToLocal(foot.getWorldPosition(new T.Vector3())));
    }
    this.hasLocomotion = Object.values(actor.clips || {Walk:actor.walk, Run:actor.run})
      .some(action => action && /walk|run|sprint/i.test(action.getClip().name));
    this.firstPerson = firstPerson;
    if (!deferEyeMask) this.syncEyeMask(actor, firstPerson);
    this.motion = '';
    this.activeMotion = undefined;
    this.running = false;
    this.neutralRunEpisode = false;
    this.moving = false;
    this.groundPose = undefined;
    this.heldStride.set(0,0,0);
    this.previousYaw = undefined;
    this.airBlend = this.ascentBlend = 0;
    // Remove horizontal root translation from private clips; physics owns all movement.
    for (const [key, action] of Object.entries(actor.clips || {Idle:actor.idle, Walk:actor.walk, Run:actor.run})) {
      if (!action) continue;
      const clip = action.getClip().clone();
      action.stop();
      const replacement = actor.mixer?.clipAction(clip);
      if (actor.clips && replacement) actor.clips[key] = replacement;
      if (key === 'Idle') actor.idle = replacement;
      if (key === 'Walk') actor.walk = replacement;
      if (key === 'Run') actor.run = replacement;
      for (const track of clip.tracks)
        if (/(?:hips|root).position/i.test(track.name)) {
          for (let i = 0; i < track.values.length; i += 3) {
            track.values[i] = track.values[0];
            track.values[i + 2] = track.values[2];
          }
        }
    }
    this.motionActions = [...new Set(Object.values(actor.clips || {Idle:actor.idle, Walk:actor.walk, Run:actor.run}))]
      .filter((action): action is T.AnimationAction => !!action);
    this.freeArmClips.clear();
    for (const action of this.motionActions) {
      const joints = new Set(action.getClip().tracks.flatMap(track => {
        if (!track.name.endsWith('.quaternion')) return [];
        return [canonicalHumanoidBone(track.name.slice(0, -'.quaternion'.length))];
      }));
      if (joints.has('leftarm') && joints.has('rightarm')) this.freeArmClips.add(action);
    }
  }
  // Some Career skeletons have their hips up to 20 cm ahead of or behind
  // their shoulders. Pivot the rider on the seat until both palms can reach,
  // without lengthening a limb or changing a vehicle or camera socket.
  private seatRider(root:T.Group,seat:T.Vector3,left:T.Vector3,right:T.Vector3,minPitch:number,steering=false) {
    const hips=this.bones.get('hips');
    if(!hips)return;
    const local=(bone:T.Bone,out:T.Vector3)=>root.worldToLocal(bone.getWorldPosition(out));
    const pivot=local(hips,this.carryPalm);
    // Some fitted thighs attach more than 30 cm behind the hips. Leaning
    // the pelvis to turn the wheel would pull both feet out of the footwell.
    // Move the pivot and its world target together, keeping the seat fixed.
    const torso=steering ? this.bones.get('spine')??hips : hips;
    if(torso!==hips){
      const spine=local(torso,this.shoulderLine);
      seat.add(v.subVectors(spine,pivot).applyQuaternion(root.quaternion));
      pivot.copy(spine);
    }
    let lean=minPitch;
    for(const side of ['left','right'] as const){
      const arm=this.bones.get(side+'arm'),forearm=this.bones.get(side+'forearm'),hand=this.bones.get(side+'hand');
      if(!arm || !forearm || !hand)continue;
      const upper=local(arm,this.shoulderLine),elbow=local(forearm,this.contactPalm),wrist=local(hand,this.contactScratch);
      const palm=root.worldToLocal(humanoidPalmPoint(this.bones,side,this.supportInward));
      const length=upper.distanceTo(elbow)+elbow.distanceTo(wrist)+wrist.distanceTo(palm)-.012;
      // The shoulder traces a circle in the rider's vertical plane. Keep
      // enough slack to bend the elbow as the lower hand follows the rim.
      const start=upper.sub(pivot);
      const goal=elbow.copy(side==='left'?left:right).sub(seat).applyQuaternion(q.copy(root.quaternion).invert());
      const a=Math.hypot(start.y,start.z),b=Math.hypot(goal.y,goal.z);
      if(a*b<1e-5)continue;
      const cosine=(a*a+b*b+(goal.x-start.x)**2-length*length)/(2*a*b);
      const angle=Math.atan2(goal.z,goal.y)-Math.atan2(start.z,start.y);
      lean=Math.max(lean,angle-Math.acos(T.MathUtils.clamp(cosine,-1,1)));
    }
    // The shorter spine-to-shoulder lever needs more rotation at full lock.
    lean=Math.min(lean,torso===hips?1:1.35);
    root.position.copy(seat).sub(pivot.applyQuaternion(root.quaternion));
    const pitch=(part:T.Bone|undefined,angle:number)=>{
      if(!part?.parent)return;
      const axis=v.set(1,0,0).applyQuaternion(root.quaternion).applyQuaternion(part.parent.getWorldQuaternion(q).invert()).normalize();
      part.quaternion.premultiply(q.setFromAxisAngle(axis,angle));
    };
    pitch(torso,lean);
    pitch(this.bones.get('neck'),-lean*.86);
  }
  private loadWeapon(id: string, model: string, priority=false) {
    if(isPocketWeapon(id)){if(!this.models.has(id))this.models.set(id,pocketWeapon(id));return Promise.resolve();}
    const existing = this.requests.get(id);
    if (existing) return existing;
    const operation = this.fetchWeapon(id, model,priority);
    // Rejected optional work is not an in-flight request. A selection made in
    // this same frame must be able to use the reserved transfer slot.
    if (!this.loading.has(id)) return operation;
    const request = operation.finally(() => {
      if (this.requests.get(id) === request) this.requests.delete(id);
    });
    this.requests.set(id, request);
    return request;
  }
  private async fetchWeapon(id: string, model: string, priority=false) {
    if (
      this.loading.has(id) ||
      this.models.has(id) ||
      (this.failed.has(id) && Date.now() < (this.retryAt.get(id) || Infinity)) ||
      // Keep one transfer slot available for the weapon the player selects.
      this.loading.size >= (priority?2:1) ||
      this.dead
    )
      return;
    this.loading.add(id);this.failed.delete(id);
    let source: T.Group | undefined, prepared: T.Group | undefined;
    const abort = new AbortController();
    this.aborts.add(abort);
    const timer = setTimeout(() => abort.abort(), 45000);
    try {
      // These aliases used an unplayed scene animation with an isolated
      // floating mesh. Reuse the intact starter art for this avatar loader.
      // The inventory, world asset registry and save ids stay unchanged.
      const artwork = id==='fpsGunAttack' || id==='shotgunBlastAttack' ? 'polyShotgun01Attack' : model;
      const preferred = avatarArtwork(artwork);
      const variant = this.attempts.has(id) ? artwork : preferred;
      const url = new URL(weaponModelUrl(variant), window.location.href);
      const key = url.pathname+'|'+weaponAnchors(id).length;
      const reusable=this.sharedArt.get(key);
      if(reusable) {
        const local=reusable.clone(true);
        finishSlot(local,id);
        this.foreground.measure(local);
        this.models.set(id,local);
        return;
      }
      const response = await fetch(url, { signal: abort.signal,cache:this.attempts.has(id)?'reload':'default' });
      if (!response.ok) throw Error('HTTP ' + response.status);
      const bytes = await response.arrayBuffer();
      clearTimeout(timer); // CPU/GPU decoding is not a failed network transfer.
      if (bytes.byteLength > 20 * 1024 * 1024)
        throw Error('Weapon exceeds 20 MB budget');
      const g = await new GLTFLoader().parseAsync(
        bytes,
        new URL('.', url).href
      );
      source = g.scene;
      if (this.dead) {
        disposeWeaponResources([source]);
        return;
      }
      hideAuthoredWeaponHands(source, url.href);
      prepared = prepareWeaponScene(source);
      shadeAvatarArtwork(prepared,url.pathname);
      finishArtwork(prepared,url.pathname);
      const wrapper = calibrateWeaponModel(prepared, url.href, weaponAnchors(id).length);
      if (url.pathname.endsWith('/living/shotgun.glb')) wrapper.userData.longPortraitArt = true;
      wrapper.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.castShadow = false;
          o.frustumCulled = false;
        }
      });
      if (source !== prepared) releaseBatchedSourceGeometry(source);
      // Old catalogue proxies share two meshes sized for world props.
      // Keep the original for pickups and third person.
      const display = WEAPON_BY_ID.get(id)?.category==='launcher'
        ? legacyDisplayModel(wrapper,url.pathname) : undefined;
      if (display) this.displayModels.set(id,display);
      this.foreground.measure(display ?? wrapper);
      this.models.set(id, wrapper);
      // The hidden original skin is never rendered or animated. The
      // local rig supplies the hands. Cache an unmounted, neutral clone.
      if (/\/(?:shotgun|smith|makarovAttack|vityazAttack|adaptiveCombatRifleAttack)\.glb$/.test(url.pathname)) {
        if (!this.sharedArt.has(key)) this.sharedArt.set(key,wrapper.clone(true));
        finishSlot(wrapper,id);
      }
      this.retryAt.delete(id);this.attempts.delete(id);
      for(let i=this.errors.length-1;i>=0;i--)if(this.errors[i].startsWith(`Held weapon ${id}:`))this.errors.splice(i,1);
    } catch (e) {
      disposeWeaponResources(
        [source, prepared].filter((r): r is T.Group => !!r)
      );
      if (!this.dead) {
        console.warn('[tirana:load]', {stage:'held-weapon',id,status:'failed'}, e);
        this.failed.add(id);
        const attempt=(this.attempts.get(id)||0)+1;this.attempts.set(id,attempt);
        this.retryAt.set(id,Date.now()+Math.min(30000,1000*2**Math.min(attempt,5)));
        if(!this.errors.some(message=>message.startsWith(`Held weapon ${id}:`)))this.errors.push(`Held weapon ${id}: ${String(e)}`);
      }
    } finally {
      clearTimeout(timer);
      this.aborts.delete(abort);
      this.loading.delete(id);
    }
  }
  async prepare(id: string) {
    const config = WEAPON_BY_ID.get(id);
    if (!config || config.category==='equipment') return;
    while (!this.dead && !this.loading.has(id) && this.loading.size >= 2)
      await Promise.race(this.requests.values());
    await this.loadWeapon(id, config.model,true);
  }
  cloneWeapon(id: string) { return this.models.get(id)?.clone(true); }
  update(
    actor: Actor,
    p: Player,
    b: BodyState,
    time: number,
    dt: number,
    car?: Car,
    firstPerson = true,
    craft?:LanaCraft,
    glide?:{steer?:number;brake?:number},
    royale=false,
    pickupAt?:number,
    replayImpactAge?:number,
    march?:MarchPose,
    deferEyeMask = false
  ) {
    this.bind(actor, firstPerson, deferEyeMask);
    // Resuming a backgrounded tab should not fast-forward a stride or a blend.
    // This is presentation only; the simulation retains its own fixed clock.
    dt = T.MathUtils.clamp(Number.isFinite(dt) ? dt : 0, 0, .1);
    const root = actor.group;
    root.visible = p.health > 0;
    root.position.set(p.x, b.y, p.z);
    const unarmed=!p.weapon||p.weapon==='punch';
    const gesture=!!this.stance&&unarmed&&(b.action?.kind==='punch'||b.action?.kind==='kick');
    const facingGuard=!!this.stance&&unarmed&&(b.guard||gesture);
    const measuredGround=unarmed&&b.grounded&&!car&&(b.interaction==='free'||p.arrest?.phase==='escort')&&(!b.action||gesture);
    this.groundPose=groundMotion(this.groundPose,{speed:p.speed,travelX:b.travelX,travelZ:b.travelZ,free:measuredGround,dt});
    const travelYaw=!march&&!firstPerson&&!facingGuard&&this.groundPose.moving
      ? Math.atan2(-b.travelX,-b.travelZ) : b.yaw;
    const targetYaw = travelYaw + Math.PI;
    const yaw = march || firstPerson || this.previousYaw === undefined ? targetYaw :
      this.previousYaw + Math.atan2(Math.sin(targetYaw-this.previousYaw), Math.cos(targetYaw-this.previousYaw))*(1-Math.exp(-dt*20));
    root.rotation.set(0, yaw, 0);
    this.previousYaw = yaw;
    root.scale.setScalar(1);
    if (march?.escort && !firstPerson) root.rotateX(-.09-.17*march.escort.impact-.26*march.escort.duck);
    const down=p.arrest?.phase==='down'||p.arrest?.phase==='backup',seated=p.arrest?.phase==='transport';
    this.custodyDown+=(Number(down)-this.custodyDown)*(1-Math.exp(-dt*10));
    if(this.custodyDown>.001){
      root.rotateX(-.28*this.custodyDown);
    }
    const speed = unarmed ? this.groundPose.speed :
      T.MathUtils.clamp(Number.isFinite(p.speed) ? Math.abs(p.speed) : 0, 0, 12);
    this.moving = unarmed ? this.groundPose.moving :
      speed > (this.moving ? .08 : .18) && !car && b.grounded;
    this.running = unarmed ? this.groundPose.running :
      this.moving && speed > (this.running ? 2.7 : 3.25);
    const moving = this.moving,
      motion = moving ? (this.running ? (p.weapon && p.weapon!=='punch' ? 'Run_Shoot' : 'Run') : 'Walk') : p.weapon && p.weapon!=='punch' ? (b.aim ? 'Idle_Gun_Pointing' : 'Idle_Gun') : 'Idle';
    const next = actor.clips?.[motion] || (moving ? (this.running ? actor.run || actor.walk : actor.walk || actor.run) : actor.idle);
    const previous = this.activeMotion;
    // The shipped model uses the same base clips while carrying items.
    // Only a genuinely different authored clip needs its own fade path.
    if (this.turiLookImpact && next && (next===actor.idle || next===actor.walk || next===actor.run) &&
        (!previous || previous===actor.idle || previous===actor.walk || previous===actor.run)) {
      this.activeMotion=this.turiMotionFade.advance(this.motionActions,previous,next,dt);
    } else {
      this.turiMotionFade.finish(this.motionActions,previous);
      if (next !== previous) {
        const preserveStride = moving && /walk|run|sprint/i.test(previous?.getClip().name || '');
        const phase = preserveStride && previous ? stridePhase(previous.time,previous.getClip().duration) : 0;
        for (const action of this.motionActions)
          if (action !== next) action?.fadeOut(.18);
        if (next) {
          next.reset();
          next.time = phase * next.getClip().duration;
          next.fadeIn(.18).play();
        }
        this.activeMotion = next;
      }
    }
    this.motion = motion;
    // Scale the walk/run clip, not the mixer's clock: fading must take the same
    // real time at a slow walk as at a sprint. Keep unkeyed IK joints fresh.
    // Three skips writing unchanged samples even while time advances.
    // Hija's idle holds the fingertips curled for the whole clip. Restore
    // that sample, so a held key never falls back to the flat bind pose.
    for (const [bone, rest] of this.rests) bone.quaternion.copy(this.clipPose.get(bone) ?? rest);
    // The skeleton faces the camera/weapon while movement may be sideways or
    // backward. Redirect the lower-body stride in the actor's local frame.
    const travelSpeed=Math.hypot(b.travelX,b.travelZ);
    const strideX=moving&&travelSpeed>.08?(Math.cos(yaw)*b.travelX-Math.sin(yaw)*b.travelZ)/travelSpeed:0;
    const strideZ=moving&&travelSpeed>.08?(Math.sin(yaw)*b.travelX+Math.cos(yaw)*b.travelZ)/travelSpeed:1;
    // Preserve the entire Run episode, including any intervening Walk fade
    // during deceleration. It becomes a new walking episode only after Idle
    // has fully settled. This state never changes the Run cadence or physics.
    if (this.running || (next && next===actor.run)) this.neutralRunEpisode=true;
    if (!moving && next===actor.idle && actor.idle?.enabled && actor.idle.isScheduled() &&
        actor.idle.getEffectiveWeight()>=1-1e-8 &&
        ![actor.walk,actor.run].some(a=>a?.enabled&&a.isScheduled()&&a.getEffectiveWeight()>1e-8))
      this.neutralRunEpisode=false;
    // On a purely walking, ordinary hands-free stop, fade the outgoing
    // canonical Walk stride at measured low cadence rather than full speed.
    // The existing real-time fade, motion weights and other clips are unchanged.
    const neutralIdleFade=!!this.turiLookImpact&&!this.neutralRunEpisode&&!royale&&unarmed&&measuredGround&&!moving&&next===actor.idle&&this.activeMotion===next&&
      b.interaction==='free'&&!b.action&&!b.guard&&!b.aim&&!b.crouched&&!b.resting&&
      !car&&!craft&&!glide&&!p.aircraftId&&!p.carId&&!p.arrest&&p.health>0;
    const skid=!royale && !march && !car && !craft && !glide && !b.action && !b.aim && !b.guard &&
      b.grounded && !b.crouched && !b.resting && b.interaction==='free' && p.health>0 &&
      (!p.arrest || p.arrest.phase==='pursuit') && replayImpactAge===undefined ? b.lawnSkid ?? 0 : 0;
    for (const action of this.motionActions) {
      if (!action) continue;
      const clip = action.getClip(), name = clip.name;
      const locomotion = /walk|run|sprint/i.test(name);
      const runningClip=/run|sprint/i.test(name);
      // Reuse the existing Turi rig identity check. Keep other skins, armed
      // poses, and non-walking interactions on their original cadence path.
      const authoredCadence=this.turiLookImpact&&measuredGround&&b.interaction==='free'?
        turiGroundCadence(speed,name,clip.duration):undefined;
      const outgoingCadence=neutralIdleFade&&action===actor.walk&&!runningClip&&locomotion&&action!==next&&action.enabled&&
        action.isScheduled()&&action.getEffectiveWeight()>0 ? authoredCadence : undefined;
      // Spend a fraction of the stride in a skid, keeping the foot down
      // longer as the capsule slides. Mixer fades stay on the normal clock.
      action.setEffectiveTimeScale(moving && locomotion ? (1-.33*skid)*(unarmed ?
        authoredCadence ?? groundCadence(speed,runningClip) :
        T.MathUtils.clamp(speed / (runningClip ? 5.4 : 1.45), .15, 2.3)) : outgoingCadence ?? 1);
    }
    actor.mixer?.update(dt);
    for(const [bone,pose] of this.clipPose)pose.copy(bone.quaternion);
    const walkWeight=this.turiArms && actor.walk?.enabled && actor.walk.isScheduled()
      ? actor.walk.getEffectiveWeight() : 0;
    if(walkWeight>0 && this.turiWrists)correctTuriWalkFingers(this.bones,walkWeight);
    if(firstPerson && !car && !craft && !glide && !seated && !down && b.grounded && b.interaction==='free')
      this.turiLookImpact?.posture?.steadyTorso(actor.idle?.getEffectiveWeight()??0);
    // Imported player skins may ship only a static pose: use their own bind
    // proportions to animate feet without assuming Mixamo local joint axes.
    if (!this.hasLocomotion) this.legPose?.update(b.gait, moving ? speed : 0,strideX,strideZ);
    else if(moving) this.legPose?.redirect(strideX,strideZ);
    // Procedural additive fallbacks for clips absent from this audited rig.
    const set = (name: string, x: number, y = 0, z = 0) => {
      const bone = this.bones.get(name);
      if (bone)
        bone.quaternion
          .copy(this.rests.get(bone)!)
          .multiply(q.setFromEuler(new T.Euler(x, y, z)));
    };
    const crouch = b.crouched;
    const onGround = !car && !seated && !down && !craft && !glide && !p.aircraftId &&
      b.grounded && b.interaction === 'free' && p.health > 0;
    const eyeBlend = T.MathUtils.clamp((1.62-b.eye)/.68,0,1);
    const crouchBlend = this.lowPose?.lower(crouch,dt,eyeBlend,onGround && !firstPerson) ?? eyeBlend;
    const plant = onGround && this.custodyDown <= .001 ? this.lowPose : undefined;
    const hips = this.bones.get('hips');
    if (hips) {
      const shift = car || seated ? -.52 : -.52*Math.max(crouchBlend,this.custodyDown*.83);
      root.position.y += shift;
    }
    if (plant && crouchBlend > .001) {
      // Follow the live clip fade in both directions, including when a
      // stationary crouch is interrupted by the first walking stride.
      const idleWeight=!firstPerson && unarmed && !b.action && !b.guard && !b.aim &&
        !p.arrest && replayImpactAge===undefined && actor.idle?.enabled ? actor.idle.getEffectiveWeight() : 0;
      plant.plant(crouchBlend,b.gait,royale ? 0 : travelSpeed,strideX,strideZ,b.y,idleWeight);
    } else if (crouchBlend > .001 || this.custodyDown > .001 || car || seated) {
      const blend=car||seated?1:Math.max(crouchBlend,this.custodyDown*.83);
      set('leftupleg', (car ? -1.35 : -1.3)*blend);
      set('rightupleg', (car ? -1.35 : -1.3)*blend);
      set('leftleg', (car ? 1.65 : 2.0)*blend);
      set('rightleg', (car ? 1.65 : 2.0)*blend);
      if (crouch && moving) {
        const wave = Math.sin(b.gait) * 0.25;
        set('leftupleg', (-1.3 + wave * 0.4)*blend);
        set('rightupleg', (-1.3 - wave * 0.4)*blend);
      }
    }
    // This is only a visual blend; the fixed-step body still owns takeoff,
    // trajectory and landing. Ease into the tuck and out to the sampled stride.
    // Original CC0 foot paths blend over the current stance. The measured
    // collision displacement, not speed requested by input, drives cadence.
    this.royaleGait=advanceRoyaleAuthoredGait(this.royaleGait,travelSpeed,crouch,travelSpeed>8.25,dt,
      royale&&!!this.turiLookImpact&&!car&&!craft&&!glide&&!seated&&!down&&b.grounded&&
      b.interaction==='free'&&(!b.action || (unarmed && (b.action.kind==='kick' || b.action.kind==='punch')))&&p.health>0);
    if(this.royaleGait)for(const side of ['left','right'] as const){
      const rest=this.turiJumpFeet.get(side),bone=this.bones.get(side+'foot');
      if(!rest||!bone)continue;
      const offset=sampleRoyaleAuthoredFoot(this.royaleGait,side,strideX,strideZ,this.royaleFootOffset);
      const target=this.royaleFootTarget.copy(rest).add(offset);
      target.x=rest.x>0?Math.max(.04,target.x):Math.min(-.04,target.x);
      target.y+=.52*crouchBlend;
      if(plant && crouchBlend>0)target.z=T.MathUtils.lerp(target.z,.215+T.MathUtils.clamp(offset.z,-.105,.105),crouchBlend);
      offset.copy(bone.getWorldPosition(offset));
      this.royaleFootTarget.copy(root.localToWorld(target));
      offset.lerp(this.royaleFootTarget,this.royaleGait.weight*(crouch?.82:.66));
      solveHumanoidLimb(root,this.bones,side,offset,true);
    }
    const airborne = !craft && !car && !seated && !down && !b.grounded;
    this.airBlend = T.MathUtils.damp(this.airBlend, Number(airborne), airborne ? 28 : 14, dt);
    this.ascentBlend = T.MathUtils.damp(this.ascentBlend, Number(airborne && b.vy > 0), 16, dt);
    if (!car && !seated && !down && this.airBlend > .002) {
      const blendLeg = (name: string, angle: number) => {
        const bone = this.bones.get(name);
        if (!bone) return;
        this.legTarget.copy(this.rests.get(bone)!).multiply(
          q.setFromEuler(this.legEuler.set(angle, 0, 0)));
        bone.quaternion.slerp(this.legTarget, this.airBlend);
      };
      blendLeg('leftupleg', -.12 - .16 * this.ascentBlend);
      blendLeg('rightupleg', .11 + .08 * this.ascentBlend);
      blendLeg('leftleg', .29 + .28 * this.ascentBlend);
      blendLeg('rightleg', .24 + .21 * this.ascentBlend);
    }
    // The optional authored samples never postpone city startup or replace the
    // texture/rig. Career keeps the procedural fallback in first person.
    const useAuthoredJump=!!this.turiLookImpact&&(!firstPerson||royale)&&!glide&&!car&&!p.aircraftId&&!down&&!seated&&
      p.health>0&&b.interaction==='free'&&!b.crouched&&!b.action;
    if(useAuthoredJump&&!this.turiJumpLoading){
      this.turiJumpLoading=true;
      const bones=this.bones,feet=this.turiJumpFeet;
      void import('./turiJumpPresentation.mjs').then(({TuriJumpPresentation})=>{
        if(!this.dead&&this.actor===actor)this.turiJump=new TuriJumpPresentation(actor.group,bones,feet);
      }).catch(()=>{/* The existing procedural jump remains available. */});
    }
    // Carry and aimed strafing use the same skinned feet as ordinary walking.
    // The visible sole correction is separate from the unarmed landing dip.
    const strideFloor=plant && !firstPerson && !b.guard && (!unarmed || !b.aim) && !b.resting &&
      crouchBlend<.001 && !p.arrest && replayImpactAge===undefined ? b.y : undefined;
    const idleContact=strideFloor!==undefined && !moving && actor.idle?.enabled &&
      actor.idle.isScheduled() ? actor.idle.getEffectiveWeight() : 0;
    this.turiJump?.update(useAuthoredJump,b.grounded,b.vy,dt,travelSpeed,strideFloor,idleContact,walkWeight>0,!unarmed);
    const traversal=royale&&!!this.turiLookImpact&&!car&&!craft&&!down&&!seated&&p.health>0&&(!!glide||b.interaction==='free')&&!b.action;
    const landing=this.royaleLanding.sample({enabled:traversal,time,dt,grounded:b.grounded,gliding:!!glide,landUntil:b.landUntil});
    const athletic=this.royaleAthletic.sample({enabled:traversal,time,grounded:b.grounded,
      gliding:!!glide,vy:b.vy,travelSpeed});
    if(athletic){
      applyRoyaleAthleticAccent(root,this.bones,'takeoff',athletic.takeoff,athletic.takeoffWeight);
      applyRoyaleAthleticAccent(root,this.bones,'air',athletic.air,athletic.airWeight);
    }
    if(landing)applyRoyaleTraversalAccent(root,this.bones,'land',landing.phase,landing.weight);
    else if(traversal&&crouch&&b.grounded&&travelSpeed<.22)
      applyRoyaleTraversalAccent(root,this.bones,'crouch',royaleCrouchPhase(time),crouchBlend);

    const rider=!royale && !!this.turiLookImpact && !!(craft||car);
    if(rider) {
      // Support the upper body on the controls instead of inheriting the
      // looking-around twist and arm swing from the current walking clip.
      for(const part of ['hips','spine','spine1','spine2','neck','leftshoulder','rightshoulder']){
        const bone=this.bones.get(part);
        if(bone)bone.quaternion.copy(this.rests.get(bone)!);
      }
    }
    if(glide){
      const ease=T.MathUtils.clamp(this.airBlend,.35,1);
      set('leftupleg',-.38*ease,0,.09);
      set('rightupleg',-.38*ease,0,-.09);
      set('leftleg',.58*ease);
      set('rightleg',.58*ease);
      set('spine',-.085);
    }
    const a = b.action,
      phase = a ? T.MathUtils.clamp((time - a.start) / a.duration, 0, 1) : 0,
      swing = Math.sin(Math.PI * phase);

    const forward = direction3(b.yaw, b.pitch),
      right = new T.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw)),
      eye = new T.Vector3(p.x, b.y + b.eye, p.z);
    if (!plant && crouchBlend > .001 && !car) {
      for (const side of ['left', 'right'] as const) {
        set(side + 'upleg', 0);
        set(side + 'leg', 0);
        const stride = moving
            ? Math.sin(b.gait + (side === 'left' ? 0 : Math.PI)) * 0.16
            : 0,
          point = new T.Vector3(p.x, b.y + 0.13, p.z)
            .addScaledVector(right, side === 'left' ? -0.14 : 0.14)
            .addScaledVector(
              travelSpeed>.08?new T.Vector3(b.travelX/travelSpeed,0,b.travelZ/travelSpeed):new T.Vector3(-Math.sin(b.yaw),0,-Math.cos(b.yaw)),
              stride
            );
        armPose(root, this.bones, side, point, true);
      }
    }
    this.stance?.update(!!plant && unarmed && !firstPerson && !b.resting && (!a||gesture) &&
      (!p.arrest||p.arrest.phase==='pursuit') && replayImpactAge===undefined,
      facingGuard,travelSpeed,crouchBlend,time,dt);
    const meleeWeight=this.turiLookImpact && unarmed && !car && !craft && !glide && !p.aircraftId &&
      b.grounded && !b.crouched && b.interaction==='free' && p.health>0 &&
      (a?.kind==='kick' || a?.kind==='punch') && typeof a.active==='number'
      ? poseTuriMelee(root,this.bones,a.kind,phase,a.active/a.duration,a.kind==='kick' ? a.hand!==0 : !!a.hand,dt,
          firstPerson ? undefined : this.turiLookImpact.posture)
      : null;
    if (a?.kind === 'kick' && meleeWeight===null) {
      set('rightupleg', 0);
      set('rightleg', 0);
      set('rightfoot', 0);
      const target = new T.Vector3(p.x, b.y + 0.16 + 0.66 * swing, p.z)
        .addScaledVector(right, 0.14)
        .addScaledVector(
          new T.Vector3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)),
          0.12 + 0.67 * swing
        );
      armPose(root, this.bones, 'right', target, true);
    }
    const local = (x: number, y: number, z: number) =>
      eye
        .clone()
        .addScaledVector(right, x)
        .addScaledVector(v.set(forward.x, forward.y, forward.z), z)
        .add(new T.Vector3(0, y, 0));
    const pose = weaponPose(p, b);
    const reload = a?.kind === 'reload',
      wall = T.MathUtils.clamp((0.8 - b.wall) / 0.6, 0, 1),
      armed = !!p.weapon && p.weapon !== 'punch';
    let left = local(-0.22, -0.28, 0.31),
      r = local(0.22, -0.28, 0.31);
    const config = WEAPON_BY_ID.get(p.weapon);
    const pocketThrow = isPocketWeapon(p.weapon) && config?.category === 'throwable';
    const meleeProp = armed && config?.category === 'melee';
    const fitHands = armed && !!config && config.category !== 'drone' && config.category !== 'explosive' && config.category !== 'equipment';
    const viewBlend=firstPerson&&!car&&!craft&&!glide&&armed&&['sidearm','rifle','shotgun','smg','marksman','launcher'].includes(config?.category??'')
      ? royaleHeldMotion(p.weapon,this.heldAim,b.aim,reload?phase:undefined,dt,this.heldViewId!==p.weapon)
      : undefined;
    this.heldViewId=viewBlend?p.weapon:undefined;
    this.heldAim=viewBlend?.aim??0;
    const compact=config?.category==='sidearm';
    const display=firstPerson ? this.displayModels.get(p.weapon) : undefined;
    const carry=viewBlend ? this.carry.sample(p.weapon,reload?phase:undefined,compact,dt,this.models.has(p.weapon)) : undefined;
    if (carry) {
      carry.up.crossVectors(right,v.set(forward.x,forward.y,forward.z));
      carry.contacts(pose.anchors.rightGrip,pose.anchors.leftSupport,compact);
      if(display) {
        carry.palm.set(-.025,-.023,0);
        carry.other.set(.037,-.038,.075);
      }
    } else this.carry.reset();
    const releaseSupport = carry?.release ?? (reload ? supportHandRelease(phase) : 0);
    if(viewBlend&&config?.category==='sidearm'&&b.interaction==='free'&&p.health>0){
      applyRoyaleAuthoredMotion(root,this.bones,{time,aim:viewBlend.aim,
        reloadPhase:reload?phase:undefined,weight:moving&&!reload?.24:1});
    }
    if (armed) {
      const offset = b.aim ? 0 : 0.15,
        low =
          -(b.aim ? pose.anchors.sight.y : 0.16) -
          wall * 0.27 -
          (reload ? swing * 0.18 : 0);
      r = local(offset, low, 0.34 - wall * 0.2);
      left = local(offset - 0.08, low + 0.02, 0.52 - wall * 0.2);
      if (reload) left = local(-0.19, -0.45, 0.25);
    } else if (b.guard) {
      left = local(-0.13, -0.08, 0.3);
      r = local(0.13, -0.08, 0.3);
      if(!firstPerson && onGround)this.stance?.hands(left,r,b.eye,time);
    } else if (a?.kind === 'kick' && meleeWeight!==null) {
      left.lerp(local(a.hand===0 ? -.285 : -.19,-.14,.29),meleeWeight);
      r.lerp(local(a.hand===0 ? .19 : .285,-.14,.29),meleeWeight);
    } else if (a?.kind === 'punch') {
      // Turi's existing visible hand motion eases in and settles back in both
      // camera views. The action's actual state and timing remain untouched.
      const accent = this.turiLookImpact ? T.MathUtils.smoothstep(swing, 0, 1) : swing;
      const rise = this.turiLookImpact ? Math.sin(phase * Math.PI * 2) * .026 : 0;
      const reach = 0.32 + 0.39 * accent;
      if (a.hand) r = local(0.06, -0.17 + rise, reach);
      else left = local(-0.06, -0.17 + rise, reach);
      const punch=typeof a.active==='number'&&this.turiLookImpact&&!car&&!craft&&b.grounded&&!b.crouched&&b.interaction==='free'
        ? sampleTuriPunch(phase, a.active/a.duration, !!a.hand) : null;
      if(punch) {
        left.lerp(local(...punch.left),punch.weight);
        r.lerp(local(...punch.right),punch.weight);
        if(meleeWeight!==null){
          easeTuriWristTarget(this.bones,'left',left);
          easeTuriWristTarget(this.bones,'right',r);
        }
      }
    } else if(p.weapon==='punch') {
      left=local(-.18,-.18,.3);r=local(.18,-.18,.3);
    } else if(!a&&!p.arrest&&b.pushUntil!==undefined&&time<b.pushUntil) {
      left=local(-.24,-.22,.54);r=local(.24,-.22,.54);
    } else if(p.arrest?.phase==='spray'&&!a) {
      // Brief eye-cover gesture, leaving punch and kick clips in charge.
      const flinch=Math.max(0,1-(time-p.arrest.at)/.65);
      left=local(-.19,-.29+.19*flinch,.32-.10*flinch);r=local(.20,-.29,.31);
    } else if(p.arrest&&p.arrest.phase!=='pursuit') {
      const cuffs=p.arrest.phase==='down' ? T.MathUtils.smoothstep(time-p.arrest.at,.12,1.12) : 1;
      const gap=.12-.066*cuffs, lift=.075*cuffs, reach=.29+.045*cuffs;
      left=local(-gap,-.25+lift,reach);r=local(gap,-.25+lift,reach);
    }
    if (a?.kind === 'entering' || a?.kind === 'interacting') {
      r = local(0.13, -0.22, 0.3 + 0.35 * swing);
    }
    if (car) {
      const anchors=vehicleAnchors(car),seat=carPoint(car,{...anchors.seat,z:anchors.seat.z-.035});
      const up=driverUp(car),forward=driverDirection(car);
      root.position.set(seat.x,seat.y,seat.z);root.up.set(up.x,up.y,up.z);
      root.lookAt(seat.x+forward.x,seat.y+forward.y,seat.z+forward.z);
      // Seat the actual pelvis, then solve the authored leg lengths into the
      // footwell. Local Euler bends differ across the supplied player rigs.
      const contact=steeringWheelContacts(car);
      left.set(contact.left.x,contact.left.y,contact.left.z);
      r.set(contact.right.x,contact.right.y,contact.right.z);
      const fittedDriver=rider && !!root.userData.careerCharacter;
      if(rider)this.seatRider(root,new T.Vector3(seat.x,seat.y,seat.z),left,r,.08,fittedDriver);
      else if(hips){root.updateWorldMatrix(true,true);root.position.sub(hips.getWorldPosition(new T.Vector3()).sub(new T.Vector3(seat.x,seat.y,seat.z)));}
      for(const side of ['left','right'] as const){
        set(side+'upleg',0);set(side+'leg',0);set(side+'foot',0);
      }
      const leftPedal=this.contactPalm.copy(carPoint(car,anchors.leftPedal));
      const rightPedal=this.contactScratch.copy(carPoint(car,anchors.rightPedal));
      if(fittedDriver && this.lowPose){
        set('lefttoebase',0);set('righttoebase',0);
        this.lowPose.drive(leftPedal,rightPedal);
      }else{
        armPose(root,this.bones,'left',leftPedal,true);
        armPose(root,this.bones,'right',rightPedal,true);
      }
    } else root.up.set(0,1,0);
    const weaponRotation = new T.Quaternion().setFromEuler(new T.Euler(
      -pose.pitch + (carry?.tilt ?? (reload?swing*.6:0)) + (meleeProp ? (a?.kind === 'punch' ? -.75 * swing : .2) : 0),
      b.yaw + Math.PI, carry?.turn ?? (reload?swing*.25:0), 'YXZ'));
    const propOrigin=pose.origin;
    if(viewBlend&&viewBlend.aim!==Number(b.aim)){
      const other=weaponPose(p,{...b,aim:!b.aim}).origin;
      const w=b.aim?1-viewBlend.aim:viewBlend.aim;
      propOrigin.x=T.MathUtils.lerp(propOrigin.x,other.x,w);
      propOrigin.y=T.MathUtils.lerp(propOrigin.y,other.y,w);
      propOrigin.z=T.MathUtils.lerp(propOrigin.z,other.z,w);
    }
    const weaponOrigin = new T.Vector3(propOrigin.x, propOrigin.y - (reload&&!carry ? swing*.18 : 0), propOrigin.z)
      .addScaledVector(v.set(forward.x,forward.y,forward.z),-b.recoil);
    // Turi's third-person resting pose needs room in front of his vest.
    // Keep the cosmetic model across the torso with the face uncovered.
    // The camera-facing pose and all game coordinates remain independent.
    const torsoCarry=this.turiArms && !firstPerson && !b.aim && fitHands && !meleeProp && !pocketThrow &&
      !car && !craft && !glide && !p.aircraftId && b.grounded && p.health>0;
    if(torsoCarry){
      const near=this.bones.get('rightarm'),far=this.bones.get('leftarm');
      if(near && far){
        const line=near.getWorldPosition(this.shoulderLine);
        const center=far.getWorldPosition(weaponOrigin);
        line.sub(center);
        center.addScaledVector(line,.5);
        line.y=0;
        line.normalize();
        center.addScaledVector(line,.055).addScaledVector(v.set(line.z,0,-line.x),.37);
        center.y-=.18+(reload?swing*.13:0);
        const facing=Math.atan2(-line.z,line.x)+Math.PI;
        weaponRotation.setFromEuler(new T.Euler(.32+(reload?swing*.36:0),facing+1.03,reload?swing*.25:0,'YXZ'));
      }
    }
    if (display) weaponOrigin.addScaledVector(v.set(forward.x,forward.y,forward.z),.11);
    if (carry) weaponOrigin.addScaledVector(right,carry.sway).addScaledVector(carry.up,carry.lift-.24*carry.entry);
    // The Career feet already follow the mixer's walk/run clock. Sample that
    // same phase for Turi's hands. A blocked stride settles even when the
    // movement stick is still held. Royale keeps its authored gait clock.
    let handGait=this.royaleGait;
    if(!royale && this.turiArms && viewBlend && moving && travelSpeed>.08 && this.activeMotion){
      const clip=this.activeMotion.getClip();
      if(/walk|run|sprint/i.test(clip.name)){
        handGait=this.careerHandGait;
        handGait.kind=crouch?'crouch':b.sprint?'sprint':this.running?'jog':'walk';
        handGait.phase=stridePhase(this.activeMotion.time,clip.duration);
        handGait.weight=Math.min(1,travelSpeed/.75);
      }
    }
    const heldStrideWeight=advanceRoyaleHeldStride(this.heldStride,handGait,dt,viewBlend?.aim,
      !!viewBlend&&b.grounded&&b.interaction==='free'&&!craft&&!p.aircraftId&&!a&&!b.guard&&p.health>0,
      !viewBlend||!b.grounded||!!a);
    if(heldStrideWeight>0){
      weaponOrigin.addScaledVector(right,this.heldStride.x*heldStrideWeight);
      weaponOrigin.y+=this.heldStride.y*heldStrideWeight;
      weaponOrigin.addScaledVector(v.set(forward.x,forward.y,forward.z),this.heldStride.z*heldStrideWeight);
    }
    // Turi's starter artwork has a different local origin from its generic
    // pose. Adjust only this hand's visible contact on the third-person copy.
    const hand=pose.anchors.rightGrip;
    const palm=torsoCarry && p.weapon==='adaptiveCombatRifleAttack'
      ? this.carryPalm.set(hand.x,hand.y-.01,hand.z+.145)
      : carry?.palm ?? hand;
    const otherHand=carry?.other ?? pose.anchors.leftSupport;
    if (armed && !car) {
      cosmeticSocket(palm, weaponRotation, weaponOrigin, r);
      if (!reload) cosmeticSocket(otherHand, weaponRotation, weaponOrigin, left);
    }
    // With hands free, the supplied idle/walk/run clips already have a natural
    // arm swing. Do not force their wrists into a fixed camera-space stance,
    // which crosses them into the torso while the body turns toward travel.
    const freeArms = !craft && !march && !glide && !p.weapon && !car && !b.guard && !a && (!p.arrest || p.arrest.phase === 'pursuit') && !b.crouched;
    const authoredArms = freeArms && !!this.activeMotion && this.freeArmClips.has(this.activeMotion);
    if (freeArms && !authoredArms) {
      // For a static skin, use the avatar's body-facing basis, independently
      // of the camera. Two mirrored shoulder-side targets never cross its midline.
      const stride = moving ? Math.sin(b.gait) * .10 : 0;
      const handHeight = b.y + b.eye * .68;
      const x = -Math.cos(yaw), z = Math.sin(yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
      left.set(p.x - x * .24 + fx * stride, handHeight, p.z - z * .24 + fz * stride);
      r.set(p.x + x * .24 - fx * stride, handHeight, p.z + z * .24 - fz * stride);
    }
    // An explicit interaction owns its own upper-body pose; otherwise leave
    // the authored arm animation intact and only mix the lower body below.
    if (!authoredArms) for (const side of ['left', 'right'] as const) {
      set(side + 'arm', 0);
      set(side + 'forearm', 0);
      set(side + 'hand', 0);
    }
    const solveProp = fitHands && !car && !craft && !glide && !p.aircraftId;
    const relaxWrists=solveProp && !b.aim && b.grounded && p.health>0;
    if(!relaxWrists)this.turiWrists?.reset();
    const rightAnchor = pocketThrow ? {x:0,y:0,z:0} : palm;
    // Pocket props are part of the hand animation, with no separate lens
    // pass. Keep the resting hand inside a narrow portrait camera and turn
    // the offset with the camera instead of sinking it when looking down.
    const palmView=firstPerson && solveProp && (meleeProp || pocketThrow);
    if (palmView) this.carry.up.crossVectors(right,v.set(forward.x,forward.y,forward.z));
    if(solveProp && meleeProp) {
      left = local(-.26,-.55,.06);
      if(a?.kind==='punch')r=local(.12,-.2,.3+.42*swing);
      else if(palmView) r=local(.055,0,.34).addScaledVector(this.carry.up,-.145);
      weaponOrigin.copy(r).sub(this.contactScratch.set(rightAnchor.x,rightAnchor.y,rightAnchor.z).applyQuaternion(weaponRotation));
    }else if(solveProp && pocketThrow){
      const t=T.MathUtils.clamp(1-(p.nextShot-time)/(config?.interval||1),0,1);
      const extension=Math.sin(t*Math.PI)*.3;
      r=palmView ? local(.056,0,.33+extension).addScaledVector(this.carry.up,-.14)
        : local(.19,-.3,.28+extension);
      left=local(-.22,-.43,.29);
      weaponOrigin.copy(r);
    }
    if(craft){
      // The GLB origin is level with the keel, its nose points along +Z.
      // Grip centres and mat height come from the rotated mesh bounds.
      const {bob,pitch,roll}=lanaCraftMotion(time,craft.dock.index,craft);
      const hull=new T.Vector3(craft.x,LANA_SKI_Y-LANA_CRAFT_DRAFT+bob,craft.z);
      root.quaternion.setFromEuler(this.legEuler.set(pitch,craft.heading+Math.PI,roll,'YXZ'));
      const mount=(x:number,y:number,z:number)=>new T.Vector3(x,y,z).applyQuaternion(root.quaternion).add(hull);
      left=mount(.349,1.0335,.402);
      r=mount(-.349,1.0335,.402);
      this.seatRider(root,mount(0,.92,-.21),left,r,.36+Math.abs(craft.speed)*.008);
      for(const side of ['left','right'] as const){
        const foot=this.bones.get(side+'foot'),rest=this.riderFeet.get(side);
        const height=this.turiJumpFeet.get(side)?.y??.1;
        set(side+'upleg',0);set(side+'leg',0);set(side+'foot',0);
        armPose(root,this.bones,side,mount(side==='left'?.42:-.42,.4585+height,-.29),true);
        if(foot?.parent && rest)
          foot.quaternion.copy(foot.parent.getWorldQuaternion(q).invert().multiply(root.quaternion).multiply(rest));
      }
    }

    if(glide){
      // Use the same local handle centres as the live line/loop meshes.
      const target=(side:'left'|'right')=>{
        const {x,y,z}=royaleParachuteGrip(side,glide.steer,glide.brake);
        return new T.Vector3(p.x+x*Math.cos(b.yaw)+z*Math.sin(b.yaw),b.y+y,
          p.z-x*Math.sin(b.yaw)+z*Math.cos(b.yaw));
      };
      left=target('left');r=target('right');
    }

    const fistAmount=!car&&!armed
      ? this.turiLookImpact
        ? turiFistWeight(b.guard,a?.kind==='punch'?phase:null,p.weapon==='punch')
        : Number(b.guard||a?.kind==='punch'||p.weapon==='punch')
      : 0;
    const pickup=sampleRoyalePickup(time,pickupAt,
      royale&&p.health>0&&b.grounded&&b.interaction==='free'&&!car&&!craft&&!glide&&!a&&!b.aim&&!b.guard&&b.recoil<.02&&wall===0,
      p.speed);
    this.momentum?.update(!!plant && unarmed && !firstPerson && !b.aim && !b.guard && !a &&
      !pickup && !crouch && crouchBlend < .001 && !b.resting && !landing && this.airBlend < .002 &&
      (!p.arrest || p.arrest.phase==='pursuit') && replayImpactAge===undefined,
      b.travelX,b.travelZ,dt);
    if (!authoredArms||pickup) for(const side of ['right','left'] as const){
      if(authoredArms&&side==='right')continue;
      const target=side==='left'?left:r;
      if(solveProp && side==='left' && !meleeProp && !pocketThrow){
        cosmeticSocket(otherHand,weaponRotation,weaponOrigin,target);
        if (carry && releaseSupport>0) {
          const offset=carry.hand;
          const reach=this.contactScratch.copy(eye).addScaledVector(right,offset.x)
            .addScaledVector(carry.up,offset.y)
            .addScaledVector(v.set(forward.x,forward.y,forward.z),offset.z);
          target.lerp(reach,releaseSupport);
        } else if (releaseSupport>0) target.lerp(local(-.19,-.45,.25),releaseSupport);
      }
      if(pickup&&side==='left'){
        target.addScaledVector(right,pickup.x).addScaledVector(v.set(forward.x,forward.y,forward.z),pickup.z);
        target.y+=pickup.y;
      }
      let solved=false;
      const palm=march?.hands?.[side];
      if (palm) {
        const sn=Math.sin(b.yaw), cs=Math.cos(b.yaw);
        target.set(p.x+cs*palm.right-sn*palm.forward,b.y+palm.height,
          p.z-sn*palm.right-cs*palm.forward);
        solved=solveHumanoidGrip(root,this.bones,side,target,
          new T.Vector3(-sn,0,-cs),new T.Vector3(side==='left'?cs:-cs,0,side==='left'?-sn:sn),
          march?.hands?.open ? .13 : .74);
      }else if(car){
        const origin=carPoint(car,{x:0,y:0,z:0}),forwardPoint=carPoint(car,{x:0,y:0,z:-1});
        const along=new T.Vector3(forwardPoint.x-origin.x,forwardPoint.y-origin.y,forwardPoint.z-origin.z);
        const inward=new T.Vector3(side==='left'?1:-1,0,0).applyAxisAngle(new T.Vector3(STEERING_WHEEL_AXIS.x,STEERING_WHEEL_AXIS.y,STEERING_WHEEL_AXIS.z),steeringWheelAngle(car));
        const normalPoint=carPoint(car,{x:inward.x,y:inward.y,z:inward.z});
        const normal=new T.Vector3(normalPoint.x-origin.x,normalPoint.y-origin.y,normalPoint.z-origin.z);
        const shoulder=rider && this.bones.get(side+'arm');
        if(shoulder)along.subVectors(target,shoulder.getWorldPosition(this.contactScratch));
        solved=solveHumanoidGrip(root,this.bones,side,target,along,normal,.9);
      }else if(craft){
        const shoulder=this.bones.get(side+'arm');
        if(shoulder){
          const along=this.contactScratch.subVectors(target,shoulder.getWorldPosition(this.shoulderLine));
          const normal=this.supportInward.set(0,-1,0).applyQuaternion(root.quaternion);
          solved=solveHumanoidGrip(root,this.bones,side,target,along,normal,.8);
        }
      }else if(glide){
        solved=solveHumanoidGrip(root,this.bones,side,target,new T.Vector3(0,1,0),
          new T.Vector3(-Math.sin(b.yaw),0,-Math.cos(b.yaw)),.90);
      }else if(solveProp ? side==='right'||(!meleeProp&&!pocketThrow) : armed&&!(reload&&side==='left')&&!(meleeProp&&side==='left')){
        const frame=weaponHandFrame(p.weapon,side);
        // Blend the avatar's wrist with the opening fingers. Keep the
        // knuckles from folding back over small first-person silhouettes.
        const along=compact&&carry ? new T.Vector3(0,.34+(side==='left'?.45*releaseSupport:0),1)
          : new T.Vector3(frame.along.x,frame.along.y,frame.along.z);
        along.normalize().applyQuaternion(weaponRotation);
        const normal=new T.Vector3(frame.normal.x,frame.normal.y,frame.normal.z).applyQuaternion(weaponRotation);
        const visualReach=solveProp&&side==='left'&&config?.category!=='sidearm'
          ? { inward:this.supportInward.set(0,0,-1).applyQuaternion(weaponRotation),
              meters:Math.min(.25,pose.anchors.length*.28)*(1-releaseSupport) }
          : undefined;
        const open=Math.max(solveProp?(carry?.fingers??releaseSupport):0,pickup?.release??0);
        const strength=frame.curl*(side==='left'?1-open:1);
        const useRestPose=viewBlend && this.turiLookImpact;
        solved=solveHumanoidGrip(root,this.bones,side,target,along,normal,useRestPose?0:strength,visualReach);
        if (solved && useRestPose) {
          const age=b.gripShotItem===p.weapon && b.gripShotAt!==undefined ? time-b.gripShotAt : -1;
          if (!poseTuriHeldHand(this.bones,side,this.rests,frame.curl,open,carry?.fingers??0,age))
            poseHumanoidFist(root,this.bones,side,strength,this.rests);
        }
        if(solved && relaxWrists)this.turiWrists?.fit(root,side,dt);
        if(solveProp&&solved&&side==='right'){
          humanoidPalmPoint(this.bones,side,this.contactPalm);
          seatCosmeticProp(weaponOrigin,rightAnchor,weaponRotation,this.contactPalm,this.contactScratch);
        }
      }
      if(!solved){
        armPose(root,this.bones,side,target);
        const guard=b.guard && onGround && !armed && !firstPerson ? this.stance : undefined;
        const gesture = meleeWeight !== null || b.guard || p.weapon==='punch';
        const relax = !a && !gesture && !pickup && !armed && plant && crouchBlend>0;
        const posed = (gesture || relax) && this.turiLookImpact && !armed && !car && !glide &&
          blendTuriFreeHand(this.bones,side,relax ? .18 : guard ? .91 : a?.kind==='kick' ? .79 : fistAmount,
            relax ? crouchBlend : meleeWeight===null ? 1 : T.MathUtils.smoothstep(swing,0,.48));
        if(!posed && fistAmount>0){
          poseHumanoidFist(root,this.bones,side,fistAmount);
          alignCareerPalm(this.bones,side,fistAmount);
        }
        // Fitted Career rigs close a hand via their own finger chains
        // or rigid palm. Keep Turi's guard turn around the elbow-wrist
        // axis in either case. finishHand checks for a thumb before folding.
        if(posed || (!royale && root.userData.careerCharacter))guard?.finishHand(side);
      }
    }
    // Finger joints for gripping hands are posed in measured anatomical space.
    // Keep the relaxed reload hand open instead of leaving a clenched fist.
    if(reload&&!solveProp&&!car&&!glide)for(const [name,bone] of this.bones)
      if(/^lefthand(index|middle|ring|pinky|thumb)/.test(name))bone.quaternion.copy(this.rests.get(bone)!);
    // During a vault the motor clears travelX/Z and retains the entry speed.
    if((royale||!firstPerson)&&a?.kind==='vault'&&!car&&!craft&&!glide&&!p.aircraftId&&!down&&!seated&&p.health>0)
      this.turiVault?.update(a,time,unarmed,p.speed);
    // Reuse Turi's grounded collapse in reverse for the recovery. Changes
    // are visual only and never written into the Career character's health.
    const falling=march && march.fall>0 && !firstPerson && b.grounded;
    if (falling) replayImpactAge=Math.max(0,Math.min(1.3-march.fall, march.fall*.75));
    this.turiLookImpact?.update({
      enabled: !firstPerson && !car && !craft && !p.aircraftId && p.health > 0 && !down && !seated &&
        !b.aim && (!a || (unarmed && a.kind === 'punch')) && !b.guard &&
        b.grounded && b.interaction === 'free' && (!p.arrest || p.arrest.phase === 'pursuit'),
      glanceOnly: !unarmed,
      bodyYaw: yaw,
      lookYaw: b.yaw + Math.PI,
      lookPitch: unarmed && !a && !craft && !glide && !b.resting && !crouch && !landing &&
        !pickup && replayImpactAge===undefined ? b.pitch : undefined,
      time,
      lastDamage: p.lastDamage,
      health: falling ? 0 : march?.health ?? p.health,
      groundY: b.y,
      replayImpactAge,
      onFoot: !firstPerson && !car && !craft && !p.aircraftId && !glide && b.grounded &&
        !down && !seated && (!p.arrest || p.arrest.phase === 'pursuit'),
      gesture: a?.kind === 'punch' ? { right: !!a.hand, phase } : undefined,
      dt
    });
    if(this.turiArms){
      const onFoot=!car && !craft && !glide && !p.aircraftId && b.grounded && p.health>0 &&
          (!p.arrest || p.arrest.phase==='pursuit') && a?.kind!=='vault' && replayImpactAge===undefined;
      if(march?.hands) this.turiArms.reset();
      else if(firstPerson && onFoot && !b.aim && !reload && b.recoil<.02 && (!armed || solveProp)){
        // Let the mixer blend strides and the existing carry curves own
        // attached-hand actions. Ease the switch to a different hand pose,
        // including the Royale pickup that temporarily replaces a free arm.
        const gesture=armed ? '' : pickup ? 'pickup' : a?.kind ?? (b.guard?'guard':crouch?'low':'');
        this.turiArms.apply(dt,motion,p.weapon,gesture,solveProp ? weaponOrigin : undefined);
      }else if(!firstPerson && onFoot && !b.aim){
        const gesture=pickup && !armed ? 'pickup' : a?.kind ?? (b.guard?'guard':crouch?'low':'');
        if(torsoCarry)this.contactPalm.copy(weaponOrigin);
        this.turiArms.apply(dt,motion,p.weapon,gesture,solveProp ? weaponOrigin : undefined);
        if(torsoCarry){
          // Swing the artwork around the travelling palm. The arms begin
          // beside the thighs, where a horizontal model cuts through them.
          const arc=T.MathUtils.smoothstep(this.contactPalm.distanceTo(weaponOrigin),.05,.35);
          if(arc>0){
            cosmeticSocket(palm,weaponRotation,weaponOrigin,this.contactPalm);
            weaponRotation.multiply(q.setFromAxisAngle(v.set(1,0,0),1.22*arc));
            weaponOrigin.copy(this.contactPalm).sub(this.contactScratch.set(palm.x,palm.y,palm.z).applyQuaternion(weaponRotation));
          }
        }
      }else this.turiArms.reset();
    }
    this.lowPose?.relax(onGround && !firstPerson && !royale && unarmed && !a && !b.guard &&
      !b.aim && !p.arrest && replayImpactAge===undefined, !!b.resting, b.y, dt, moving || !crouch);
    if (skid>.001 && freeArms && moving) {
      // Spread the free wrists from their current animated positions, then
      // solve inside each rig's measured reach. Do not rotate the camera or
      // overwrite a weapon grip, a held item or the other mode's arm IK.
      const spread=firstPerson ? .35 : .51;
      for (const side of ['left','right'] as const) {
        const hand=this.bones.get(side+'hand');
        if (!hand) continue;
        const lateral=side==='left' ? -spread : spread;
        this.contactScratch.set(p.x-Math.cos(yaw)*lateral+Math.sin(yaw)*.29,b.y+b.eye*.81,
          p.z+Math.sin(yaw)*lateral+Math.cos(yaw)*.29);
        hand.getWorldPosition(this.contactPalm).lerp(this.contactScratch,skid);
        solveHumanoidLimb(root,this.bones,side,this.contactPalm,false,true);
      }
    }
    if (config && !craft) void this.loadWeapon(p.weapon, config.model,true);
    const current = display ?? this.models.get(p.weapon);
    if (this.mounted!==current) {
      this.mounted?.removeFromParent();
      this.mounted=current;
      if (current) this.weapon.add(current);
    }
    this.weapon.visible = !car && !craft && p.health > 0 &&
      (isPocketWeapon(p.weapon) ? pocketThrow : armed && this.models.has(p.weapon));
    this.weapon.position.copy(weaponOrigin);
    this.weapon.quaternion.copy(weaponRotation);
    this.muzzle.position.set(
      pose.anchors.muzzle.x,
      pose.anchors.muzzle.y,
      pose.anchors.muzzle.z
    );
    const progress=(time-p.nextShot+(config?.interval || .1))/.05;
    this.muzzle.visible =
      config?.category !== 'melee' && config?.category !== 'throwable' &&
      time < p.nextShot && progress >= 0 && progress < 1;
    if (this.muzzle.visible) {
      this.muzzle.material.opacity=(1-progress)**2;
      this.muzzle.scale.setScalar(1-.5*progress);
    }
    this.gait = b.gait;
  }
  syncLoot(
    loot: { id: string; weapon: string; x: number; y: number; z: number }[],
    claimed: Set<string>
  ) {
    const wanted = new Set(
      loot
        .filter((l) => !claimed.has(l.id))
        .slice(-32)
        .map((l) => l.id)
    );
    for (const [id, root] of this.drops)
      if (!wanted.has(id)) {
        root.removeFromParent();
        this.drops.delete(id);
      }
    let attached=0;
    for (const drop of loot) {
      if (!wanted.has(drop.id) || this.drops.has(drop.id)) continue;
      const w = WEAPON_BY_ID.get(drop.weapon);
      if (!w) continue;
      void this.loadWeapon(w.id, w.model);
      const source = this.models.get(w.id);
      if (!source) continue;
      const root = source.clone(true);
      root.name = 'loot:' + drop.id;
      root.position.set(drop.x, drop.y, drop.z);
      root.rotation.set(0, 1.1, Math.PI / 2);
      this.scene.add(root);
      this.drops.set(drop.id, root);
      if(++attached>=2)break;
    }
  }
  dispose() {
    this.dead = true;
    for (const abort of this.aborts) abort.abort();
    this.aborts.clear();
    for (const root of this.drops.values()) root.removeFromParent();
    this.drops.clear();
    this.release?.();
    this.release = undefined;
    this.foreground.clear();
    this.weapon.removeFromParent();
    disposeWeaponResources([...this.models.values(), ...this.sharedArt.values()]);
    this.models.clear();
    this.sharedArt.clear();
    this.displayModels.clear();
    this.mounted?.removeFromParent();
    this.mounted=undefined;
    this.muzzle.geometry.dispose();
    this.muzzle.material.dispose();
  }
}
