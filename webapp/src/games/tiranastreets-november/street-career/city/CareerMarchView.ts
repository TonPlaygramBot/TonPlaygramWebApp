import * as T from 'three';
import type {MarchVisualTiming} from './marchVisualTiming.mjs';
import { CareerMarchGuests, type GuestContext } from './CareerMarchGuests';
import { CareerCastRoot } from './CareerCastRoot';
import { disposeWeaponResources } from '../../weaponModelResources';
import type { begin } from '../../revolucion/campaign.mjs';
import { districts } from '../../revolucion/districtLocations.mjs';
import { createDrone, loadCrowd, poseDrone } from '../../revolucion/cast';
import { loadPolice } from '../../revolucion/police';
import { careerCastCapacity, createDynamicCast } from '../../revolucion/dynamicCast';
import { createGearModels } from '../../revolucion/gearModels';
import { createGearDisplays } from '../../revolucion/gearDisplays';
import { createDistrictFleet } from '../../revolucion/districtFleet';
import type { District } from '../../revolucion/districtLife.mjs';
import { createWaterFleet } from '../../revolucion/waterFleet';
import { createAmbulanceView } from '../../revolucion/ambulanceView';
import { createCityKarts } from '../../revolucion/cityKarts';
import { fallPose } from '../../revolucion/arcadeGrip.mjs';
import { humanoidBones, solveHumanoidLimb } from '../humanoidRig.mjs';
import { pressBadge, pressVan } from '../../revolucion/pressKit';
import { slipDuration } from '../../revolucion/campaign.mjs';
import { createSupportFleet } from '../../revolucion/supportFleet';
import { createHazardView, createRallyRings } from '../../revolucion/groundMarkers';
import { createStreetRails } from '../../revolucion/streetRails';
import { toptaniIndex, toptaniRails } from '../../revolucion/toptani.mjs';
import { createArcadeEffects } from '../../revolucion/arcadeEffects';
import { createSurgeFX } from '../../revolucion/surgeFX';
import { createInkArc } from '../../revolucion/inkArc';
import { createStarMist } from '../../revolucion/starMistView';
import { createFallenKit } from '../../revolucion/fallenKit';
import { createStreetObstaclesView } from '../../revolucion/streetObstaclesView';
import { createSupplyView } from '../../revolucion/streetSuppliesView';
import { ringRadius } from '../../revolucion/rallyGuide.mjs';
import {WORLD} from '../../shared/world.mjs';
import {squareFlagDisplaySite,squareFlagDisplayVisible} from './squareFlagDisplay.mjs';
import {SquareFlagHaze} from './SquareFlagHaze';

const reporters=[17,4,11];
type March = ReturnType<typeof begin>;
type Reporter = ReturnType<Awaited<ReturnType<typeof loadCrowd>>['createPerson']>;

function bindReporter(person: Reporter) {
  return {
    person, frame:person.group.children[0], bones:humanoidBones(person.group),
    camera:person.group.getObjectByName('Reporter camera')!,
    lift:0, phase:(person.seed*.618)%1, last:-1, district:-1
  };
}

// Use one contact decal for vehicle shadows and the entire animated cast.
function shadowTemplate() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  shade.addColorStop(0, '#101425');
  shade.addColorStop(.65, '#101425ac');
  shade.addColorStop(1, '#10142500');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 64, 64);
  return new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas), transparent: true, opacity: .52,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3
  }));
}

/**
 * One district frame inside Career. All coordinates stay in the original
 * simulation metres. CityRelief lifts the player's street and this group in
 * the same pass. Neither the local player nor the camera is reparented.
 */
export class CareerMarchView {
  private readonly abort = new AbortController();
  private readonly root = new CareerCastRoot();
  private readonly calm = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  // A read-only local view of the Career lens for the cast's pose budget
  // and frustum test. The only camera ever rendered remains the Career one.
  private readonly eye = new T.PerspectiveCamera();
  private readonly look = new T.Vector3();
  private readonly shade = shadowTemplate();
  private readonly shadows = new T.InstancedMesh(this.shade.geometry, this.shade.material, careerCastCapacity + reporters.length);
  private readonly matrix = new T.Matrix4();
  private readonly fleet = createWaterFleet(this.shade,true);
  private readonly support = createSupportFleet(this.shade,true);
  private distantFleet?:ReturnType<typeof createDistrictFleet>;
  private readonly pressSign = pressBadge();
  private readonly media = pressVan(this.pressSign, this.shade);
  private readonly reporters: ReturnType<typeof bindReporter>[] = [];
  private readonly grip = new T.Vector3();
  private readonly reaction = {fall:0, reaction:0};
  private ambulance?: ReturnType<typeof createAmbulanceView>;
  private karts?: ReturnType<typeof createCityKarts>;
  private readonly areas = Array.from({length: 4}, () => createHazardView(this.root));
  private readonly drone = createDrone();
  private readonly rally = new T.Group();
  private readonly rings = createRallyRings(this.rally, 0x51f3c6);
  private readonly beacon = new T.Mesh(new T.ConeGeometry(.23, .34, 5).rotateZ(Math.PI),
    new T.MeshBasicMaterial({color: 0x51f3c6, toneMapped: false}));
  private readonly obstacles = createStreetObstaclesView();
  private readonly supplies = createSupplyView();
  private readonly fallen = createFallenKit(this.root);
  private readonly mist = createStarMist(this.root);
  private readonly surge = createSurgeFX();
  private readonly ink = createInkArc();
  private readonly arcade = createArcadeEffects();
  private rails?: ReturnType<typeof createStreetRails>;
  private gear?: ReturnType<typeof createGearDisplays>;
  private crowd?: Awaited<ReturnType<typeof loadCrowd>>;
  private squareDisplay?: {bearer:Reporter; haze:SquareFlagHaze; local:T.Vector3};
  private readonly squareDisplaySite=squareFlagDisplaySite(WORLD,districts[0]);
  private police?: Awaited<ReturnType<typeof loadPolice>>;
  private cast?: ReturnType<typeof createDynamicCast>;
  private readonly rigs: T.Group[] = [];
  private readonly guests?:CareerMarchGuests;
  private standaloneMarker?: T.Object3D;
  readonly ready: Promise<boolean>;

  constructor(scene: T.Scene, private readonly camera: T.PerspectiveCamera, guests?:GuestContext, private readonly timing?:MarchVisualTiming) {
    if(guests)this.guests=new CareerMarchGuests(this.root,guests);
    this.root.name = 'Career · Revolucion';
    this.root.visible = false;
    this.rally.name = 'Career · rally point';
    this.rally.add(this.beacon);
    this.shadows.count = 0;
    this.shadows.frustumCulled = false;
    this.shadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.root.add(this.rally, this.shadows, this.drone, this.fleet.white, this.fleet.black, this.fleet.reserve,
      this.media.group, this.support.group, this.supplies.group, this.obstacles.group, this.arcade.group, this.surge.group, this.ink.group);
    scene.add(this.root);
    this.ready = this.loadActors();
  }

  private async loadActors() {
    const {signal} = this.abort;
    const [people, forces] = await Promise.allSettled([loadCrowd(signal,this.timing), loadPolice(signal,true)]);
    if (signal.aborted || people.status === 'rejected' || forces.status === 'rejected') {
      if (people.status === 'fulfilled') people.value.dispose();
      if (forces.status === 'fulfilled') forces.value.dispose();
      if (!signal.aborted) console.warn('Career · unable to load the Revolucion cast',
        people.status === 'rejected' ? people.reason : undefined,
        forces.status === 'rejected' ? forces.reason : undefined);
      return false;
    }
    this.timing?.mark('modelsReady');
    const crowd = this.crowd = people.value;
    const police = this.police = forces.value;
    const models = createGearModels();
    crowd.shareHeadgear(models);
    this.gear = createGearDisplays(this.root, models);
    // Career owns the driver. Free Protest supplies only its field fleet.
    this.karts = createCityKarts({drive() {}}, police);
    this.ambulance = createAmbulanceView(crowd.createPerson);
    this.root.add(this.karts.group, this.ambulance.group);
    // The field crew shares the existing cast's reporter rigs, cameras and
    // mixers. No duplicate local-player model or Turi textures are needed.
    for (const seed of reporters) {
      const reporter = crowd.createPerson('reporter', seed);
      reporter.group.name = 'Career · press ' + seed;
      reporter.group.visible = false;
      this.reporters.push(bindReporter(reporter));
      this.rigs.push(reporter.group);
      this.root.add(reporter.group);
    }
    // One representative of each palette and unit is required for the
    // existing pose atlas. Only nearby actors borrow one of these 14 rigs.
    const marchers = Array.from({length: 8}, (_, i) => crowd.createPerson('marcher', i + 5, true));
    const officers = (['fnsh','fnsh','fnsh','fnsh','shqiponjat','operacionalja'] as const)
      .map((unit, i) => police.officer(i, unit));
    for (const {group} of [...marchers, ...officers]) {
      group.visible = false;
      this.rigs.push(group);
      this.root.add(group);
    }
    this.cast = createDynamicCast(this.root, marchers, officers);
    this.standaloneMarker = this.root.getObjectByName('Active player');
    this.timing?.mark('actorsReady');
    return true;
  }

  update(march: March | null, dt: number, joined: boolean, neighbours: readonly District[] = [],
    walkers:ReadonlyArray<import('./districtFlow.mjs').DistrictFlow['walkers'][number]> = []) {
    if (this.abort.signal.aborted) return;
    const session = march?.session;
    const index = march?.tour?.district ?? -1;
    const frame = districts[index];
    if (!march || !session || !frame) {
      this.root.visible = false;
      this.cast?.reset();
      this.guests?.clear();
      if(this.squareDisplay){this.squareDisplay.bearer.group.visible=false;this.squareDisplay.haze.group.visible=false;}
      for (const pose of this.reporters) pose.last = -1;
      return;
    }
    const {root, eye, camera, look, rally, beacon, cast} = this;
    root.visible = true;
    root.position.set(frame.x, frame.y, frame.z);
    root.rotation.y = frame.yaw;
    root.updateWorldMatrix(true, false);
    root.worldToLocal(camera.getWorldPosition(eye.position));
    camera.getWorldDirection(look);
    look.applyAxisAngle(T.Object3D.DEFAULT_UP, -frame.yaw).add(eye.position);
    eye.fov = camera.getEffectiveFOV();
    eye.aspect = camera.aspect;
    eye.near = camera.near;
    eye.far = camera.far;

    const calm = this.calm?.matches ?? false;
    // Decorative viewpoint inspired by the supplied clip, separated from
    // the playable crowd. This one anonymous flag bearer is not a simulator
    // actor, cannot be targeted, and has no effect on the city or encounters.
    if(squareFlagDisplayVisible(this.squareDisplaySite,index===0,this.camera.position,false)&&this.crowd){
      const site=this.squareDisplaySite!;
      if(!this.squareDisplay){
        const bearer=this.crowd.createPerson('marcher',18,false);
        const haze=new SquareFlagHaze(),local=new T.Vector3(site.x,.006,site.z);
        bearer.group.name='Fictional public-square flag display';
        root.add(bearer.group,haze.group);this.squareDisplay={bearer,haze,local};
      }
      const display=this.squareDisplay;
      display.local.set(site.x,.006,site.z);root.worldToLocal(display.local);
      display.bearer.group.position.copy(display.local);
      display.bearer.group.rotation.y=site.heading-frame.yaw;
      display.bearer.group.visible=true;
      display.bearer.animate(calm?0:march.elapsed,0,0);
      display.haze.group.position.copy(display.local);
      display.haze.group.rotation.y=site.heading-frame.yaw;
      display.haze.group.visible=true;display.haze.update(march.elapsed,calm);
    }else if(this.squareDisplay){
      this.squareDisplay.bearer.group.visible=false;this.squareDisplay.haze.group.visible=false;
    }
    const {elapsed, hazards, duel} = march;
    const field = session.field;
    this.karts?.update(march, dt, calm);
    this.ambulance?.update(field?.ambulance, elapsed, calm);
    const press = field?.press;
    this.media.group.visible = !!press;
    if (press) {
      const {x,z,yaw} = press.van;
      this.media.group.position.set(x,0,z);
      this.media.group.rotation.y = yaw;
    }
    for (let i=0; i<this.reporters.length; i++) {
      const pose = this.reporters[i], actor = press?.crew[i];
      const {person, camera:cam, bones} = pose;
      const {group} = person;
      const reset = !group.visible || pose.last < 0 || elapsed < pose.last || index !== pose.district;
      group.visible = !!actor && (actor.x-eye.position.x)**2+(actor.z-eye.position.z)**2 < 55**2;
      if (!actor || !group.visible) continue;
      // Measure travel on the simulation clock. Sideline reporters often
      // back away while facing the action. A pause must not move their feet.
      const delta = reset ? 0 : Math.min(.12, elapsed-pose.last);
      const speed = Math.hypot(actor.vx,actor.vz);
      const run = calm ? 0 : T.MathUtils.smoothstep(speed,2.15,3.35);
      const dx = actor.x-group.position.x, dz = actor.z-group.position.z;
      if (delta > 0 && actor.slipAge < 0) {
        const distance = Math.min(speed*delta*1.5, Math.hypot(dx,dz));
        const backwards = dx*Math.sin(actor.yaw)+dz*Math.cos(actor.yaw) > .12*distance;
        pose.phase = (pose.phase + (backwards ? -distance : distance)/(1.42+.7*run) + 1)%1;
      }
      pose.last = elapsed;
      pose.district = index;
      group.position.set(actor.x,0,actor.z);
      group.rotation.y = actor.yaw;
      this.reaction.fall = actor.slipAge < 0 ? 0 : 1.3*Math.max(0,1-actor.slipAge/slipDuration);
      this.reaction.reaction = .35*Math.min(1, actor.stagger);
      const fall = calm ? 0 : fallPose(this.reaction.fall);
      const stride = actor.slipAge < 0 ? T.MathUtils.smoothstep(speed,0,1.35) : 0;
      person.animate(elapsed, stride, 0, -1, 0, false, 0, 0, 0, pose.phase, run);
      person.arcade(this.reaction, calm);

      // Use the broadcast camera's grip points from Revolucion's pressView.
      // Lower it between takes and follow the body through a slip, then fit
      // both arms to the prop after applying the full-body reaction.
      const filming = actor.filming && actor.slipAge < 0 && actor.stagger <= .3 && !actor.injury;
      const lift = filming ? 1 : 0;
      pose.lift = calm || reset ? lift : T.MathUtils.damp(pose.lift,lift,12,delta);
      cam.position.set(.212,1.13+.41*pose.lift-.68*fall,-.405+.10*pose.lift);
      cam.rotation.set(-.31*(1-pose.lift),0,-.53*fall);
      solveHumanoidLimb(pose.frame,bones,'left',cam.localToWorld(this.grip.set(-.1,-.082,-.062)));
      solveHumanoidLimb(pose.frame,bones,'right',cam.localToWorld(this.grip.set(.085,-.082,.051)));
    }
    if (cast) {
      this.guests?.update({index,crowd:session.crowd,x:0,y:0,z:0,yaw:0},neighbours,eye.position,elapsed,calm);
      cast.draw(march, eye, dt, 0, calm, look, neighbours, false, walkers, this.guests?.replaced);
      // CPU presentation only; not a GPU submission or an accepted input.
      if(this.timing && this.timing.record.marks.firstVisualUpdate===undefined)this.timing.mark('firstVisualUpdate');
      if (this.standaloneMarker) this.standaloneMarker.visible = false;
      let count = 0;
      for (const rig of this.rigs) {
        if (!rig.visible) continue;
        this.shadows.setMatrixAt(count++, this.matrix.makeScale(.48,1,.61)
          .setPosition(rig.position.x, .03, rig.position.z));
      }
      for (const agent of cast.shadows) {
        this.shadows.setMatrixAt(count++, this.matrix.makeScale(.48,1,.61).setPosition(agent.x, .03, agent.z));
      }
      if(this.guests)for(const guest of this.guests.shadows){
        if(count<this.shadows.instanceMatrix.count)
          this.shadows.setMatrixAt(count++, this.matrix.makeScale(.48,1,.61).setPosition(guest.x,.03,guest.z));
      }
      this.shadows.count = count;
      this.shadows.instanceMatrix.needsUpdate = true;
    }

    // Keep the beacon tied to the moving simulation objective, even when
    // the user turns the camera away or drives past without participating.
    rally.visible = joined && !march.outcome;
    if (rally.visible) {
      rally.position.set(session.target.x, 0, session.target.z);
      beacon.visible = !session.near;
      beacon.position.y = 2.85 + (calm ? 0 : .085 * Math.sin(elapsed * 3));
      this.rings(session, 0x51f3c6, ringRadius);
    }
    if (index === toptaniIndex && !this.rails) {
      this.rails = createStreetRails(toptaniRails);
      root.add(this.rails.group);
    }
    if (this.rails) this.rails.group.visible = index === toptaniIndex;
    this.fleet.update(elapsed, calm, false, march.trucks, session.hour === 'night' ? 1 : 0, true,
      hazards.find(h => h.type === 'water' && h.age < 0)?.source, hazards);
    this.support.update(march, calm, eye.position);
    if (neighbours.length && !this.distantFleet) {
      this.distantFleet=createDistrictFleet(this.fleet,this.support,this.shade,{streetExtras:false});
      root.add(this.distantFleet.group);
    }
    this.distantFleet?.update(neighbours,eye.position,elapsed,calm);
    this.areas.forEach((area, i) => area.update(hazards[i], elapsed, calm, true));
    this.drone.visible = true;
    poseDrone(this.drone, duel.drone, elapsed, calm);
    this.fallen.update(session.crowd.kit.drops, calm);
    this.obstacles.update(march, calm);
    this.mist(march, calm, !joined);
    this.gear?.(march, elapsed, calm, !joined, camera.aspect < 1, session.camera.kind === 'first', camera);
    if (joined) this.supplies.update(march);
    else this.supplies.group.visible = false;
    this.arcade.update(march, calm);
    this.surge.update(march, calm);
    this.ink.update(march, calm);
  }

  dispose() {
    if (this.abort.signal.aborted) return;
    this.abort.abort();
    this.root.removeFromParent();
    this.karts?.dispose();
    this.ambulance?.dispose();
    this.media.dispose();
    this.pressSign.geometry.dispose();
    this.pressSign.material.map?.dispose();
    this.pressSign.material.dispose();
    this.reporters.length = 0;
    this.guests?.clear();
    this.cast?.dispose();
    this.squareDisplay?.haze.dispose();this.squareDisplay=undefined;
    this.crowd?.dispose();
    this.police?.dispose();
    this.rails?.dispose();
    this.distantFleet?.dispose();
    this.support.dispose();
    this.fleet.dispose();
    this.fallen.dispose();
    this.obstacles.dispose();
    this.supplies.dispose();
    this.arcade.dispose();
    this.surge.dispose();
    this.ink.dispose();
    for (const area of this.areas) area.dispose();
    // Remaining marker, gear, rotor and mist resources belong to this tree.
    this.root.traverse(part => { if (part instanceof T.InstancedMesh) part.dispose(); });
    disposeWeaponResources([this.root]);
    this.rigs.length = 0;
    this.root.clear();
  }
}
