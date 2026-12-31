import {CivicChorus} from './city/CivicChorus';
import {CivicDialogueRuntime,civicSpeakers} from './city/CivicDialogueRuntime';
import {FireEngine} from './city/FireEngine';
import {attachAvatarHead} from '../../shared/avatarScanner/gameAdapter';
import {avatarScope} from '../../shared/avatarScanner/storage';
import {frameIncomingRound} from './city/rubberRoundPresentation.mjs';
import {VenueMediaGroup} from './city/VenueMediaGroup';
import {NeutralVenueVisit} from './city/NeutralVenueGuest';
import {SquareCivicCast} from './city/SquareCivicCast';
import {squareCivicCastPlan,squareCastAnchors,squareCastAllowed,squareCastBudget,type CivicCastGroup} from './city/squareCivicCastPolicy.mjs';
import {guestAllowed,guestAnchors,westCourtCastSeed,nextPeacefulCast} from './city/venueGuestPolicy.mjs';
import {PyramidCrown} from './PyramidCrown';
import {PeerStream} from './city/PeerStream';
import {royaleWeatherForRound,withRoyaleWeather,type RoyaleWeatherCondition} from '../battle-royale/royaleWeather.mjs';
import {isRoyaleCanopy,royaleParachuteCameraRadius} from '../battle-royale/royaleParachutePose.mjs';
import type {RoyaleInsertionSample} from '../battle-royale/royaleInsertion.mjs';
import {LANA_SKI_Y} from './lanaJetSki.mjs';
import { AutoNeutralHostPolicy } from './autoNeutralHostPolicy.mjs';
import { GameplayFrameStats } from './gameplayFrameStats.mjs';
import {CareerFrameBenchmark,type CareerFrameReceipt} from './careerFrameBenchmark.mjs';
import { CareerGpuTimer } from './CareerGpuTimer';
import {DispatchMarker} from './DispatchMarker';
import {AliDemiPitchLayer} from './AliDemiPitchLayer';
import {WORLD} from '../shared/world.mjs';
import {EquipmentVisuals} from './EquipmentVisuals';
import {equipmentZoom} from '../shared/equipment.mjs';
import {streetOpticalBlend,streetOpticalView} from './streetOpticalView.mjs';
import {traceShot} from './shotCore.mjs';
import {WEAPON_BY_ID} from '../shared/weapons.mjs';
import {WheelPavement} from './WheelPavement';
import {DrivingCameraMotion} from './DrivingCameraMotion';
import {FollowCamera, type DrivingView} from './FollowCamera';
import {PocketVisuals} from '../PocketVisuals';
import {beginCityFrame} from '../renderSettings';
import {alignVehicle} from '../../tirana-east/terrainTransforms';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import { driverEye, driverCockpitFraming, driverDirection, driverUp } from '../shared/driverView.mjs';
import * as T from 'three';
import {RoyaleRelayMarker} from '../battle-royale/RoyaleRelayMarker';
import type {RoyaleRelayView} from '../battle-royale/royaleRelay.mjs';
import type {RoyaleSupplyView} from '../battle-royale/royaleSupply.mjs';
import type { Actor } from '../cityBaseRenderer';
import { FirstPersonBody, type MarchPose } from './FirstPersonBody';
import {poseVehicleDoors,poseVehicleTransfer,sampleVehicleTransfer} from './vehicleTransfer.mjs';
import type { FootPresentation } from './FootPresentation';
import type { StreetSimulation } from './StreetSimulation.mjs';
import { DEFAULT_SETTINGS, type StreetSettings } from './settings';
import { direction3 } from './spatialCore.mjs';
import {careerCharacter} from './careerCast';
import {careerMotionRole,fitCareerCharacter} from './fitCareerCharacter';
import {beginCareerAvatar,type CareerHead} from './personalCareerAvatar';
import { CityRenderer } from '../renderer';
import { WalkingPavement } from '../WalkingPavement';
import { FREE_ROAM, type State } from '../shared/engine.mjs';
import { WEST_COURT } from './city/venueSites.mjs';
import type { attachEnhancements } from '../../tirana-expansion/WorldEnhancements';
import { SharedHumans } from './SharedHumans';
import { forceCharacterFor } from '../shared/albanianForces.mjs';
import { CombatEffects } from '../CombatEffects';
import { RooftopLeaks } from './RooftopLeaks';
import { SurfaceImpactMarks } from '../SurfaceImpactMarks';
import { vehicleDamageAppearance } from './vehicleDamageAppearance.mjs';
import { MissileVisuals } from '../MissileVisuals';
import { CareerEntrance } from './CareerEntrance';
import { BuildingAccessVisuals } from './BuildingAccessVisuals';
import { PublicFoyerFittings } from './PublicFoyerFittings';
import {pilotView,angleDifference} from './flightView.mjs';
/** Unified street campaign presentation: full-body combat, driving and the
 * streamed city share one camera, effects budget and rendering lifecycle. */
export class StreetRenderer extends CityRenderer {
  civicDialogue?:CivicDialogueRuntime;
  civicChorus?:CivicChorus;
  civicDialogueAllowed=false;
  private localCivicTuri?:T.Group;
  initCivicCaptions(){
    this.civicDialogue?.dispose();this.civicDialogue=new CivicDialogueRuntime();
    this.civicChorus?.dispose();this.civicChorus=new CivicChorus();
  }
  private engineCrew?:FireEngine;
  private selectedCharacter?:ReturnType<typeof careerCharacter>;
  private readonly castIds = new Set<string>();
  private readonly castBodies = new Set<string>();
  get careerCharacterId(){return this.selectedCharacter?.id ?? 'turi';}
  selectCareerCharacter(id:string){
    if(this.careerDetail)this.selectedCharacter=careerCharacter(id);
  }
  private privateHead?: CareerHead;
  private privateAvatarRequested=false;
  private personalActor?: Actor;
  private avatarRendererClosed=false;
  private avatarIdentityChecked=0;
  override async load(onProgress?:(message:string)=>void,careerAppearance=false){
    const selected=careerAppearance && this.careerDetail ? this.selectedCharacter : undefined;
    const personal=careerAppearance && this.careerDetail && !selected
      ? await beginCareerAvatar(()=>this.avatarRendererClosed,result=>{this.privateHead=result;})
      : undefined;
    if(this.avatarRendererClosed)return;
    const role=careerAppearance && this.careerDetail
      ? careerMotionRole(selected,personal?.body) : undefined;
    this.careerCast=role ? {asset:role,fit:scene=>fitCareerCharacter(scene,role)} : undefined;
    this.privateAvatarRequested=!!personal;
    await super.load(onProgress,careerAppearance,personal?.outfit,personal?(personal.body??'turi'):undefined);
    // If the download failed and the verified default took over, return
    // that role to the marches rather than reserving an absent player.
    if(selected && this.loadedAvatarBody!==selected.id)this.selectedCharacter=undefined;
  }
  private applyPrivateHead(actor:Actor,state:State){
    if(!this.privateHead)return;
    const now=performance.now();
    if(state.mode!=='solo'||((actor!==this.personalActor||now-this.avatarIdentityChecked>1000)&&this.privateHead.scope!==avatarScope())){
      this.personalActor?.personalAvatarMount?.detach();
      this.personalActor=undefined;this.privateHead.dispose();this.privateHead=undefined;return;
    }
    if(now-this.avatarIdentityChecked>1000||actor!==this.personalActor)this.avatarIdentityChecked=now;
    if(actor===this.personalActor)return;
    this.personalActor?.personalAvatarMount?.detach();
    this.personalActor=actor;
    actor.personalAvatarMount=attachAvatarHead(actor.group,this.privateHead.head,{replaceTuriHead:true,body:this.loadedAvatarBody})??undefined;
  }

  private entrance?:CareerEntrance;
  private pyramidCrown?:PyramidCrown;
  private venueGuest?:NeutralVenueVisit;
  private squareCivicCast?:SquareCivicCast;
  private squareCivicPlan?:CivicCastGroup[];
  private venueGuestPreference:string|null=null;
  private peacefulCastCursor?:number;
  private mediaGroup?:VenueMediaGroup;
  private readonly reduceMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  marchPose?:MarchPose;
  marchGuestIds?:ReadonlySet<string>;
  marchCitizenAssets?:ReadonlySet<string>;
  incomingRound:ReturnType<typeof import('../revolucion/supportKart.mjs').rubberFocus> = null;
  get calmRoundView() { return !!this.reduceMotion?.matches || this.settings.shake===0; }
  private vehicleTransfer?:ReturnType<typeof sampleVehicleTransfer>;
  private royaleWeather?:RoyaleWeatherCondition;
  get royaleWeatherName(){return this.royaleWeather?.name;}
  setRoyaleWeather(round:number|undefined){
    const choice=royaleWeatherForRound(round);
    if(choice===this.royaleWeather)return;
    this.royaleWeather=choice;
    this.atmosphere.setPresentation(choice?ambient=>withRoyaleWeather(ambient,choice):undefined);
  }
  private dispatchMarker?:DispatchMarker;
  private royaleRelayMarker?:RoyaleRelayMarker;
  setRoyaleRelay(view:RoyaleRelayView|null){
    if(view&&!this.royaleRelayMarker){
      this.royaleRelayMarker=new RoyaleRelayMarker();
      this.scene.add(this.royaleRelayMarker.group);
    }
    this.royaleRelayMarker?.set(view);
  }
  private royaleSupplyModel?:T.Group;
  private royaleSupplyReady=false;
  setRoyaleSupply(view:RoyaleSupplyView|undefined){
    this.royaleSupplyReady=!!view;
    if(!view){if(this.royaleSupplyModel)this.royaleSupplyModel.visible=false;return;}
    if(!this.royaleSupplyModel){
      const g=new T.Group();
      const caseMat=new T.MeshStandardMaterial({color:0x203344,roughness:.78,metalness:.16});
      const bandMat=new T.MeshStandardMaterial({color:0xfcb340,roughness:.54,metalness:.22});
      const box=(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material)=>{
        const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);g.add(mesh);
      };
      box(0,.31,0,1.25,.62,.86,caseMat);box(0,.64,0,1.32,.13,.91,caseMat);
      for(const x of [-.4,.4]){
        box(x,.38,0,.105,.75,.94,bandMat);box(x,.59,.47,.19,.12,.08,caseMat);
      }
      const halo=new T.Mesh(new T.RingGeometry(.78,.84,20),new T.MeshBasicMaterial({color:0xffbb4c,side:T.DoubleSide,depthWrite:false,transparent:true,opacity:.78}));
      halo.rotation.x=-Math.PI/2;halo.position.y=.028;halo.name='supply-ground-ring';g.add(halo);
      // Small stylized cargo silhouettes; no separate simulation or assets.
      for(const kind of ['plane','helicopter'] as const){
        const model=new T.Group();model.name=kind;
        const fuselage=new T.MeshStandardMaterial({color:0xb5c4bd,roughness:.81});
        const accent=new T.MeshStandardMaterial({color:0x2e7b82,roughness:.72});
        const part=(x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material)=>{
          const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);
          mesh.position.set(x,y,z);model.add(mesh);return mesh;
        };
        part(0,0,0,1.25,1.12,kind==='plane'?6.3:3.4,fuselage);
        part(0,.14,-1.25,1.20,.65,.8,accent);
        part(0,.8,2.4,.16,1.3,1.28,fuselage);
        if(kind==='plane'){
          part(0,-.2,-.3,8.7,.18,1.65,fuselage);
          part(0,.2,2.31,3.2,.14,.9,accent);
        }else{
          part(0,.1,2,.26,.28,2.65,fuselage);
          for(const x of [-.62,.62])part(x,-.8,0,.17,.15,2.4,accent);
          const rotor=new T.Group();rotor.name='rotor';rotor.position.y=.9;
          for(const dims of [[5.8,.08,.19],[.19,.08,5.8]]){
            const blade=new T.Mesh(new T.BoxGeometry(dims[0],dims[1],dims[2]),accent);
            rotor.add(blade);
          }
          model.add(rotor);
        }
        g.add(model);
      }
      this.royaleSupplyModel=g;this.scene.add(g);
    }
    const g=this.royaleSupplyModel;
    g.position.set(view.x,view.y+view.elevation,view.z);
    g.getObjectByName('supply-ground-ring')!.visible=view.status==='ready';
    for(const kind of ['plane','helicopter'] as const){
      const carrier=g.getObjectByName(kind)!;
      carrier.visible=view.carrier===kind&&view.flyby!==undefined;
      if(!carrier.visible)continue;
      const progress=view.flyby??0;
      const across=(progress-.14)*(kind==='plane'?64:44);
      carrier.position.set(kind==='plane'?0:across,18-view.elevation,kind==='plane'?across:0);
      carrier.rotation.y=kind==='plane'?Math.PI:-Math.PI/2;
      const rotor=carrier.getObjectByName('rotor');
      if(rotor)rotor.rotation.y=progress*34;
    }
    g.visible=!this.royaleReplay;
  }

  private readonly royalePickupTimes=new WeakMap<State,number>();
  noteRoyalePickup(state:State, at:number){
    if(state.mode==='royale-local-3d'&&Number.isFinite(at))this.royalePickupTimes.set(state,at);
  }

  vehicleView:DrivingView='chase';
  private previousDrivingView?: DrivingView;
  private driveMotion = new DrivingCameraMotion();
  private suspension = new WheelPavement(this);
  private followCamera = new FollowCamera();
  royaleReplay?: import('../battle-royale/royaleReplay.mjs').RoyaleReplayFrame;
  private cameraInsidePlayer = false;
  private readonly pavement = new WalkingPavement(this);
  footPose?:ReturnType<FootPresentation['sample']>;
  private readonly walkingEye = new T.Vector3();
  private get eyeView() { return !['shoulder','wide'].includes(this.settings.walkingView) || !!this.simulation?.body.aim || !!this.simulation?.access?.binoculars; }
  get thirdPersonOnFoot() { return !this.eyeView && !this.cameraInsidePlayer; }
  protected override get cockpitCamera(){return this.vehicleView==='cockpit';}
  royaleInsertion?:RoyaleInsertionSample;
  private flightHeading?:number;
  private flightId?:string;
  readonly peers=new PeerStream();
  readonly humans = new SharedHumans();
  private readonly aliDemiPitches: AliDemiPitchLayer;
  readonly bodyRig: FirstPersonBody;
  readonly combatEffects: CombatEffects;
  private readonly rooftopLeaks?: RooftopLeaks;
  private impactMarks=new SurfaceImpactMarks();
  private effectState?:State;
  private cutCount=0;
  private missileMeshes:MissileVisuals;
  private pockets:PocketVisuals;
  private equipmentVisuals:EquipmentVisuals;
  private buildingAccess:BuildingAccessVisuals;
  private readonly foyerFittings?:PublicFoyerFittings;
  get residentialAssetErrors(){return this.buildingAccess.assetErrors;}
  private wreckAt=-Infinity;
  private wreckMaterials=new Map<T.Mesh,{original:T.Material|T.Material[];copies:T.Material[]}>();
  private clearWrecks(){for(const [mesh,saved] of this.wreckMaterials){mesh.material=saved.original;saved.copies.forEach(m=>m.dispose());}this.wreckMaterials.clear();this.wreckAt=-Infinity;}
  private showWrecks(sim:StreetSimulation){
    if(sim.state.elapsed>=this.wreckAt && sim.state.elapsed-this.wreckAt<.1)return;
    this.wreckAt=sim.state.elapsed;
    const active=new Set<T.Mesh>();
    for(const car of sim.cars()){
      const streetFire=car.burning && sim.combat.fires.get(car.id)?.street;
      if(!car.destroyed && (car.health??140)>=110 && !streetFire)continue;
      const damage=vehicleDamageAppearance(car,streetFire ? streetFire.fire?.age : 0);
      this.vehicleVisual(car.id)?.traverse(o=>{
        if(!(o instanceof T.Mesh))return;active.add(o);const existing=this.wreckMaterials.get(o);if(existing){
          const originals=Array.isArray(existing.original)?existing.original:[existing.original];
          existing.copies.forEach((copy,i)=>{const original=originals[i];if(copy instanceof T.MeshStandardMaterial&&original instanceof T.MeshStandardMaterial){copy.color.copy(original.color).multiplyScalar(damage.brightness);copy.roughness=Math.max(original.roughness,damage.roughness);copy.metalness=damage.charred?.15:original.metalness;copy.emissive.copy(original.emissive);if(damage.charred)copy.emissive.set(0);}});return;
        }
        const original=o.material,copies=(Array.isArray(original)?original:[original]).map(m=>{
          const copy=m.clone();if(copy instanceof T.MeshStandardMaterial){copy.color.multiplyScalar(damage.brightness);copy.roughness=Math.max(copy.roughness,damage.roughness);if(damage.charred){copy.metalness=.15;copy.emissive.set(0);}}
          return copy;
        });
        this.wreckMaterials.set(o,{original,copies});o.material=Array.isArray(original)?copies:copies[0];
      });
    }
    for(const [mesh,saved] of this.wreckMaterials)if(!active.has(mesh)){mesh.material=saved.original;saved.copies.forEach(m=>m.dispose());this.wreckMaterials.delete(mesh);}
  }
  simulation?: StreetSimulation;
  settings: StreetSettings = { ...DEFAULT_SETTINGS };
  private gameplayFrameStats = new GameplayFrameStats();
  private readonly careerBenchmark=new CareerFrameBenchmark();
  careerBenchmarkEnabled=false;
  private readonly careerStartup:{readyMs?:number;firstActiveDrawMs?:number}={};
  recordCareerReady(ms:number){if(Number.isFinite(ms)&&ms>=0)this.careerStartup.readyMs=ms;}
  recordCareerBenchmarkCallback(now:number){this.careerBenchmark.recordCallback(now);}
  suspendCareerBenchmark(){this.careerBenchmark.suspend();this.metrics.benchmark=undefined;}
  private autoNeutralStats=new GameplayFrameStats();
  private autoNeutralPolicy=new AutoNeutralHostPolicy();
  private autoNeutralReceipt:{at:number;sample:{fps:number;p95:number;longestMs:number;samples:number}}|null=null;
  observedFps = 0;
  private gpuTimer?: CareerGpuTimer;
  stopGpuTiming() {
    if (!this.gpuTimer) return;
    this.gpuTimer.dispose();
    this.gpuTimer = undefined;
    this.metrics.gpuMs = undefined;
    if (this.scene.userData.soloFrameTiming) delete this.scene.userData.soloFrameTiming.gpuMs;
  }
  suspendGameplayTiming() { this.stopGpuTiming();this.suspendCareerBudget();this.gameplayFrameStats.suspend();this.suspendCareerBenchmark();this.autoNeutralStats.suspend();this.autoNeutralReceipt=null;this.autoNeutralPolicy.suspend(); }
  private lootAt = -Infinity;
  metrics = { p95: 0, startup:this.careerStartup, benchmark:undefined as CareerFrameReceipt | undefined, gpuMs: undefined as number | undefined, drawCalls: 0, triangles: 0, geometries: 0, textures: 0 };
  readonly details: ReturnType<typeof attachEnhancements>;
  constructor(root: HTMLDivElement, {careerDetail=false} = {}) {
    super(root, {careerDetail});
    this.aliDemiPitches = new AliDemiPitchLayer(this.scene, WORLD.origin);
    this.preserveVehicleInterior = true;
    this.humans.configure(this.renderer);
    this.ownDetailUpdate=false;
    this.bodyRig = new FirstPersonBody(this.scene);
    this.combatEffects = new CombatEffects(this.scene,this,this.careerDetail);
    this.impactMarks.bindEnvironment(this.scene, (point, normal, material) =>
      this.combatEffects.surfaceHit(point, normal, material,
        this.simulation?.world.surface(point.x, point.z, point.y) ?? groundHeight(point.x, point.z)));
    this.scene.add(this.impactMarks.mesh);
    this.missileMeshes = new MissileVisuals(this.scene);
    this.pockets = new PocketVisuals(this.scene);
    this.equipmentVisuals = new EquipmentVisuals(this.scene,this.renderer);
    this.buildingAccess = new BuildingAccessVisuals(this.scene,undefined,undefined,careerDetail);
    if(careerDetail)this.foyerFittings = new PublicFoyerFittings(this.scene,this.buildingAccess.sites);
    this.airMobility.authoritativeMissiles = true;
    this.camera.near = 0.035;
    this.setFirstPerson(true);
    this.scene.add(this.humans.group);
    this.details = this.cityDetails;
    if(this.staticView){
      this.staticView.overhead=this.details.boulevardLights;
      if(careerDetail){
        this.staticView.banks=this.details.lanaBanks.usePlantView();
        this.staticView.trees=[this.details.matureTrees.useDrawCamera(),this.details.cityCompletion.trees.useDrawCamera()];
      }
    }
    if(careerDetail)this.rooftopLeaks=new RooftopLeaks(
      this.scene,this.agedHousing,this.details.regionalArchitecture,this.details.tabakeve
    );
    // The West court runs east-west. Reserve its surface for the free-roam net and paint.
    this.details.ground.coverExclusion = (x, z, pad) =>
      Math.abs(x - WEST_COURT.x) <= WEST_COURT.d / 2 + pad &&
      Math.abs(z - WEST_COURT.z) <= WEST_COURT.w / 2 + pad &&
      this.simulation?.state.mode === 'solo' && this.simulation.state.missionId === FREE_ROAM.id;
    this.details.bindBuildings(this.scene, [
      this.nativeLandmarks.group,
      this.referenceFacades.group,
      this.humans.group
    ]);
  }
  override orbit(dx: number, dy: number) {
    const b = this.simulation?.body,
      scale = this.settings.sensitivity * (b?.aim ? this.settings.aimSensitivity / equipmentZoom(this.simulation?.player || {}) : 1);
    // Preserve the Career sensitivity while sharing the manual-look timeout.
    super.orbit(dx*scale*2/3,dy*scale);
  }
  protected override presentLocalPlayer(
    actor: Actor,
    state: State,
    id: string,
    dt: number
  ) {
    const sim = this.simulation;
    this.localCivicTuri=undefined;
    if (!sim) return false;
    this.applyPrivateHead(actor,state);
    const p = state.players[id],
      car = state.cars.find((c) => c.id === p.carId);
    const replay=this.royaleReplay;
    if (replay || this.royaleInsertion || p.aircraftId || sim.lanaSki?.current) this.pavement.reset();
    if(replay){
      if(car){actor.group.visible=false;this.bodyRig.weapon.visible=false;return true;}
      // The live player is already eliminated. Keep the replay's visual
      // stand-in upright until the recorded instant, even with dt frozen.
      const standIn={...p,health:replay.impact ? 0 : 100,lastDamage:-Infinity,weapon:''};
      this.bodyRig.update(actor,standIn,{...sim.body,y:replay.target.y},state.elapsed,0,
        undefined,false,undefined,undefined,true,undefined,replay.impactAge);
      this.bodyRig.weapon.visible=false;
      return true;
    }
    if(this.royaleInsertion||p.aircraftId){actor.group.visible=false;this.bodyRig.weapon.visible=false;return true;}
    const craft=sim.lanaSki?.current;
    this.landscape.setLanaRider(craft??null,state.elapsed);
    if(craft){
      this.bodyRig.update(actor,{...p,weapon:''},{...sim.body,yaw:craft.heading,pitch:0},state.elapsed,dt,undefined,false,craft);
      return true;
    }
    const chute=sim.access.parachute as {open:boolean;steer?:number;brake?:number};
    const glide=isRoyaleCanopy(state.mode,chute.open);
    const foot = !car && !this.marchPose && !this.vehicleTransfer ? this.footPose : undefined;
    const at = foot ?? p;
    const y = foot?.y ?? sim.body.y;
    const rise = !car && !p.carId && !chute.open && sim.body.grounded
      ? this.pavement.update(at.x, y, at.z, dt) : this.pavement.reset();
    const pose = rise || foot ? { ...sim.body, y:y+rise, gait:foot?.gait ?? sim.body.gait } : sim.body;
    const firstPerson=car ? this.vehicleView==='cockpit' : !glide&&(this.eyeView||this.cameraInsidePlayer);
    // Keep the motor and camera on their committed view. Only a visible
    // third-person avatar needs the seated pose as an animation endpoint.
    const transfer=!firstPerson&&!glide&&actor.importedRig?.bones.has('hips')?this.vehicleTransfer:undefined;
    // Career keeps its actual loadout. Only the local skin borrows the
    // district's grip layer, and only while on foot.
    const march = !car && !glide ? this.marchPose : undefined;
    const escort=march?.escort;
    const retreat=march?.retreat;
    const yaw=!firstPerson ? escort?.yaw ?? retreat?.yaw ?? pose.yaw : pose.yaw;
    // On the sliding step only the visible body boards. The Career camera
    // and street collider remain on the pavement throughout the transfer.
    const step=!firstPerson && escort?.door;
    this.bodyRig.update(actor, march?{...p,weapon:'',speed:escort?.speed??retreat?.speed??p.speed,
      x:step ? step.x : p.x,z:step ? step.z : p.z}:foot?{...p,x:foot.x,z:foot.z}:p,
      march?{...pose,...march.travel,yaw,y:pose.y+(step ? escort.rise : 0),guard:march.guard}:pose, state.elapsed, dt, transfer?.car??car,
      firstPerson,undefined,glide?chute:undefined,state.mode==='royale-local-3d',this.royalePickupTimes.get(state),undefined,march,
      // setEyeView commits the final mask after frameIncomingRound tests
      // clearance. Never cut and restore the same skin twice per frame.
      !!(firstPerson && march && this.incomingRound && state.mode==='solo' &&
        this.firstPerson && !sim.flight.current && !this.calmRoundView));
    if(transfer&&actor.importedRig)poseVehicleTransfer(actor.group,actor.importedRig.bones,transfer,
      {x:p.x,y:pose.y,z:p.z},pose.yaw);
    const sight=streetOpticalView(p,sim.body,sim.access,!!car);
    if(sight.hideHeldProp||sim.access.parachute.open)this.bodyRig.weapon.visible=false;
    // Only the actually loaded canonical and visible local character may
    // join the read-only neutral conversation presentation.
    if(this.civicDialogueAllowed&&this.loadedAvatarBody==='turi'&&actor.model==='local-player'&&
       !this.privateAvatarRequested&&!this.privateHead&&!actor.personalAvatarMount&&this.careerCharacterId==='turi'&&
       !firstPerson&&!glide&&this.thirdPersonOnFoot)this.localCivicTuri=actor.group;
    return true;
  }
  protected override presentFirstPerson(state: State, id: string, dt: number) {
    if(this.royaleReplay || this.royaleInsertion) this.driveMotion?.reset();
    const replay=this.royaleReplay;
    if(replay){
      this.camera.up.set(0,1,0);
      this.camera.position.set(replay.eye.x,replay.eye.y,replay.eye.z);
      this.camera.lookAt(replay.look.x,replay.look.y,replay.look.z);
      if(this.camera.fov!==this.settings.fov||this.camera.near!==.15){this.camera.fov=this.settings.fov;this.camera.near=.15;this.camera.updateProjectionMatrix();}
      return true;
    }
    if(this.royaleInsertion){
      const s=this.royaleInsertion;
      this.camera.up.set(0,1,0);
      this.camera.position.set(s.x-s.fx*27-s.fz*12,s.y+8,s.z-s.fz*27+s.fx*12);
      this.camera.lookAt(s.x+s.fx*8,s.y-4,s.z+s.fz*8);
      if(this.camera.fov!==this.settings.fov||this.camera.near!==.15){this.camera.fov=this.settings.fov;this.camera.near=.15;this.camera.updateProjectionMatrix();}
      return true;
    }
    const sim = this.simulation;
    if (!sim) return false;
    const p = state.players[id],
      b = sim.body,
      car = state.cars.find((c) => c.id === p.carId);
    this.camera.up.set(0,1,0);
    const previousNear = this.camera.near;
    this.camera.near=car&&this.vehicleView==='cockpit'?.035:.15;
    const aircraft=sim.flight.current,craft=sim.lanaSki?.current;
    const glide=isRoyaleCanopy(state.mode,sim.access.parachute.open);
    this.airMobility.pilotAircraftId=aircraft&&sim.flight.view==='pilot'?aircraft.id:null;
    const drivingView=car&&!craft&&!aircraft&&!glide ? this.vehicleView : undefined;
    const changedView=this.previousDrivingView!==undefined&&this.previousDrivingView!==drivingView;
    this.previousDrivingView=drivingView;
    const calmDriving=this.reduceMotion?.matches||this.settings.shake===0;
    let drive: DrivingCameraMotion | undefined;
    if(!car || !drivingView || drivingView==='cockpit' || calmDriving || this.manualLookActive){
      this.driveMotion?.reset();
    }else{
      drive=this.driveMotion;
      drive.sample(`car:${car.id}:${this.vehicleView}`,car,this.yaw,dt,this.settings.shake);
    }
    if(craft){
      this.flightHeading=undefined;this.flightId=undefined;
      this.yaw=craft.heading;
      this.followCamera.update(this.camera,{
        key:'lana-ski',anchor:{x:craft.x,y:LANA_SKI_Y+1.65,z:craft.z},
        yaw:craft.heading,pitch:-.24,lookPitch:-.12,distance:6.8,dt,
        cast:(origin,direction,length)=>sim.world.cast(origin,direction,length,[]).distance,
        ground:groundHeight
      });
    } else if(aircraft){
      this.followCamera.reset();
      if(this.flightId!==aircraft.id){this.yaw=aircraft.heading;this.pitch=0;}
      else if(this.flightHeading!==undefined)this.yaw+=angleDifference(aircraft.heading,this.flightHeading);
      this.flightId=aircraft.id;
      this.flightHeading=aircraft.heading;
      this.pitch=T.MathUtils.clamp(this.pitch,-.6,.7);
      if(sim.flight.view==='pilot'){
        const pose=pilotView(aircraft,this.yaw,this.pitch,this.camera.aspect);
        this.camera.near=.035;
        this.camera.position.set(pose.eye.x,pose.eye.y,pose.eye.z);
        this.camera.up.set(pose.up.x,pose.up.y,pose.up.z);
        this.camera.lookAt(pose.eye.x+pose.direction.x,pose.eye.y+pose.direction.y,pose.eye.z+pose.direction.z);
      }else{
        const d=direction3(this.yaw,T.MathUtils.clamp(this.pitch,-.6,.7));
        const follow=aircraft.kind==='jet'?20:13;
        this.camera.position.set(aircraft.x-d.x*follow,aircraft.y+5-d.y*follow,aircraft.z-d.z*follow);
        this.camera.lookAt(aircraft.x+d.x*40,aircraft.y+d.y*40,aircraft.z+d.z*40);
      }
    } else if(glide) {
      // A short, collision-aware aerial camera; the saved foot/driving view
      // resumes automatically on touchdown. Frame the full wing in portrait.
      this.flightHeading=undefined;this.flightId=undefined;this.cameraInsidePlayer=false;
      const focus={x:p.x,y:b.y+2.45,z:p.z};
      const look=T.MathUtils.clamp(this.pitch,-.23,.20);
      const target={x:p.x-Math.sin(this.yaw)*1.9,y:focus.y+look*5,z:p.z-Math.cos(this.yaw)*1.9};
      this.followCamera.update(this.camera,{
        key:'royale-glide',anchor:focus,yaw:this.yaw,pitch:-.15,aimTarget:target,
        distance:royaleParachuteCameraRadius(this.camera.aspect,this.settings.fov),dt,
        cast:(origin,direction,distance)=>sim.world.cast(origin,direction,distance,[]).distance,
        ground:(x,z)=>sim.world.surface(x,z,b.y)
      });
    } else if (car) {
      this.flightHeading=undefined;this.flightId=undefined;
      if(this.vehicleView==='cockpit'){
        this.followCamera.reset();
        const eye = driverEye(car);
        this.camera.position.set(eye.x, eye.y+(calmDriving?0:this.suspension.lift*.48), eye.z);
      }else{
        const cars=sim.cars();
        const speed=calmDriving?0:Math.min(1,Math.abs(car.speed)/36);
        this.followCamera.update(this.camera,{
          key:`car:${car.id}:${this.vehicleView}`,
          anchor:{x:car.x,y:groundHeight(car.x,car.z)+(calmDriving?0:this.suspension.lift*.38)+(car.model==='tirana-bus'?2.4:1.25),z:car.z},
          yaw:this.yaw-(drive?.trail??0),lookYaw:this.yaw+(drive?.lead??0),
          pitch:this.pitch-.16+(drive?.pitch??0),lookPitch:this.pitch,
          focusDistance:this.manualLookActive?undefined:36,
          distance:(car.model==='tirana-bus'?15:this.vehicleView==='wide'?10:6.5)+speed*1.5+(drive?.surge??0),
          dt,cast:(origin,direction,distance)=>sim.world.cast(origin,direction,distance,cars,car.id).distance,
          ground:groundHeight
        });
      }
    } else {
      this.flightHeading = undefined;this.flightId=undefined;
      const rise = this.pavement?.lift ?? 0;
      const foot = !this.marchPose && !this.vehicleTransfer ? this.footPose : undefined;
      const at = foot ?? p, eyeY=(foot?.y ?? b.y)+b.eye+rise;
      if(this.eyeView){
        this.followCamera?.reset();
        this.cameraInsidePlayer=false;
        this.camera.position.set(at.x, eyeY, at.z);
        const look = direction3(this.yaw, this.pitch);
        this.camera.lookAt(at.x + look.x, eyeY + look.y, at.z + look.z);
      }else{
        const cars=sim.cars(),wide=this.settings.walkingView==='wide';
        const eye=sim.eye(),direction=direction3(this.yaw,this.pitch);
        const range=Math.min(250,WEAPON_BY_ID.get(p.weapon)?.range||60);
        const anchor = rise || foot ? this.walkingEye.set(at.x, eyeY, at.z) : eye;
        // Unarmed shoulder views should focus along the same smooth ray as
        // the camera. Weapon targeting still uses the committed motor eye.
        const origin=foot&&!p.weapon ? anchor : eye;
        const aimTarget=traceShot(sim.world,origin,direction,range,cars,state.npcs).hit.point;
        this.followCamera.update(this.camera,{
          key:`walk:${this.settings.walkingView}`,
          anchor,yaw:this.yaw,pitch:this.pitch-.10,lookPitch:this.pitch,aimTarget,
          distance:wide?4.8:2.8,shoulder:wide?.35:.48,dt,
          cast:(origin,direction,distance)=>sim.world.cast(origin,direction,distance,cars).distance,
          ground:(x,z)=>sim.world.surface(x,z,b.y)
        });
        this.cameraInsidePlayer=Math.hypot(this.camera.position.x-anchor.x,this.camera.position.y-anchor.y,this.camera.position.z-anchor.z)<.7;
        if(this.cameraInsidePlayer){
          this.camera.position.set(anchor.x, anchor.y, anchor.z);
          this.camera.lookAt(anchor.x + direction.x, anchor.y + direction.y, anchor.z + direction.z);
        }
      }
    }
    const cockpit=car&&drivingView==='cockpit'?driverCockpitFraming(car,this.camera.aspect,this.pitch):null;
    const d = car?driverDirection(car,this.yaw,cockpit?.pitch??this.pitch):direction3(this.yaw, this.pitch);
    if(car&&this.vehicleView==='cockpit'){const up=driverUp(car);this.camera.up.set(up.x,up.y,up.z);}
    if(car&&this.vehicleView==='cockpit')this.camera.lookAt(
      this.camera.position.x + d.x,
      this.camera.position.y + d.y,
      this.camera.position.z + d.z
    );
    const sight=streetOpticalView(p,b,sim.access,!!(car||aircraft||craft));
    const zoom=sight.zoom;
    const speedFov=car&&drivingView&&drivingView!=='cockpit'&&!calmDriving
      ? Math.min(5,Math.abs(car.speed)*.14)+(drive?.extraFov??0) : 0;
    const baseFov=this.settings.fov-(sight.mode==='iron'?17:0)+speedFov;
    const fov=aircraft&&sim.flight.view==='pilot'?pilotView(aircraft,this.yaw,this.pitch,this.camera.aspect).fov:cockpit?cockpit.fov:2*Math.atan(Math.tan(baseFov*Math.PI/360)/zoom)*180/Math.PI;
    const previousFov = this.camera.fov;
    // An exterior speed boost must not bleed into the cockpit or the first foot frame.
    this.camera.fov = changedView || (drivingView&&calmDriving) || Math.abs(fov - previousFov) < .01 ? fov : T.MathUtils.lerp(
      previousFov,
      fov,
      streetOpticalBlend(dt,state.mode==='royale-local-3d'&&!car&&!aircraft&&!craft&&!glide)
    );
    // The base renderer applies aspect changes on resize. A steady view
    // need not rebuild its projection matrix every rendered frame.
    if (this.camera.fov !== previousFov || this.camera.near !== previousNear)
      this.camera.updateProjectionMatrix();
    if (!car && !aircraft && !craft) {
      const closeUp=state.mode==='solo' && this.marchPose && !this.calmRoundView &&
        frameIncomingRound(this.camera,this.incomingRound,sim.world);
      this.bodyRig.setEyeView(!closeUp && !glide && (this.eyeView || this.cameraInsidePlayer), this.camera);
    }
    return true;
  }
  protected override presentVehicle(
    actor: Actor,
    car: State['cars'][number],
    road: boolean,
    driveable: boolean
  ) {
    if(road)alignVehicle(actor.group,car.heading+Math.PI);
    const transfer=this.vehicleTransfer;
    poseVehicleDoors(actor.group,transfer?.car.id===car.id?transfer:undefined);
    if(!driveable)return;
    // A replacement model gets a new actor. Remember missing wheels too.
    if(actor.interiorSteering===undefined)
      actor.interiorSteering=actor.group.getObjectByName('InteriorSteeringCylinder') ?? null;
    const wheel=actor.interiorSteering;
    if (wheel) {
      if (wheel.userData.restZ === undefined)
        wheel.userData.restZ = wheel.rotation.z;
      wheel.rotation.z = wheel.userData.restZ - car.steering * 0.55;
    }
  }
  protected override presentDrivenCar(actor: Actor, state: State, id: string) {
    const p = state.players[id],
      car = state.cars.find((c) => c.id === p.carId);
    if (car) {
      actor.group.position.set(car.x, groundHeight(car.x,car.z)+0.03, car.z);
      actor.group.rotation.set(0, car.heading + Math.PI, 0);
      alignVehicle(actor.group,car.heading+Math.PI);
      if(state.mode!=='solo'){
        const shock=Math.max(0,(car.crashUntil||0)-state.elapsed);
        actor.group.rotation.z+=Math.sin(shock*40)*shock*.18;
      }
    }
  }
  protected override beforeDraw(_state: State | null, _id: string, dt: number) {
    const sim=this.simulation;
    // Do not wait for the incremental material registry's next scan to light
    // the already-streamed facade billboard on the first active frame.
    if(this.careerDetail)this.details.streetLife.setCareerSignLight(this.atmosphere.current);
    if(this.careerDetail && sim?.state.mode==='solo'){
      this.entrance??=new CareerEntrance(this.referenceFacades.group);
      this.entrance.update(this.camera.position,this.quality==='battery',this.atmosphere.current.night);
    }
    const delivery=sim?.dispatchArrival;
    this.foyerFittings?.update(sim?.state.mode==='solo'?sim.player:undefined,sim?.body.y??0,this.quality==='battery');
    const marker=delivery&&delivery.id===sim?.dispatch?.targetId ? delivery : undefined;
    if(marker&&!this.dispatchMarker){
      this.dispatchMarker=new DispatchMarker();
      this.scene.add(this.dispatchMarker.group);
    }
    this.dispatchMarker?.update(marker,this.camera);
    if(sim){
      if(sim.state.mode==='solo'){
        if(!this.pyramidCrown){
          const pyramid=this.nativeLandmarks.locations.find(l=>l.id==='pyramid');
          if(pyramid){
            this.pyramidCrown=new PyramidCrown(pyramid,this.nativeLandmarks.pyramidConcreteMap);
            this.scene.add(this.pyramidCrown.group);
          }
        }
        this.pyramidCrown?.update(sim.player,sim.state.elapsed,this.atmosphere.current.night,!!this.reduceMotion?.matches);
      }else if(this.pyramidCrown)this.pyramidCrown.group.visible=false;
      this.buildingAccess.update(sim.state.elapsed,sim,this.quality==='battery'?120:320);
      if(this.effectState!==sim.state){this.combatEffects.reset();this.impactMarks.reset();this.clearWrecks();this.effectState=sim.state;this.cutCount=0;}
      this.combatEffects.setBloodEnabled(this.settings.bloodEffects);
      this.combatEffects.consume(sim.state.effects,groundHeight,false);this.showWrecks(sim);
      // Project metal scuffs onto the posed panels, including during rebound.
      const driver=sim.state.mode==='solo'&&sim.player.carId;
      const exterior=driver&&this.vehicleView!=='cockpit'?this.vehicleVisual(driver):undefined;
      if(exterior)this.suspension.apply(exterior,sim.player.heading);
      this.impactMarks.update(sim.state.effects,sim.state.elapsed,id=>this.vehicleVisual(id),this.vehicleView==='cockpit'?sim.player.carId||undefined:undefined,this.camera.position,this.quality==='battery');
      if(this.cutCount!==sim.world.fractures.length){
        this.cutCount=sim.world.fractures.length;
        this.combatEffects.fracture(this.scene,sim.world.fractures,[this.humans.group,this.bodyRig.weapon,this.airMobility.group,this.collectionFleet.group]);
      }
      const engine=sim.combat.response?.truck;
      const nearEngine=engine&&Math.hypot(engine.x-this.camera.position.x,engine.z-this.camera.position.z)<175 ? engine : undefined;
      if(nearEngine)this.engineCrew??=new FireEngine(this.scene);
      this.engineCrew?.update(nearEngine,sim.state.elapsed,!!this.reduceMotion?.matches);
      const fires=sim.combat.fireSources(this.camera.position);
      this.combatEffects.update(dt,this.camera,fires,sim.combat.missiles,this.quality==='battery');
      this.missileMeshes.update(sim.combat.missiles);
      this.pockets.update(sim);
      this.equipmentVisuals.update(sim.equipment);
    }
    const refreshLoot = performance.now();
    if (this.simulation && refreshLoot - this.lootAt >= 100) {
      this.lootAt = refreshLoot;
      this.bodyRig.syncLoot(this.simulation.playerWeaponsBlocked ? [] : this.simulation.loot.filter(l=>!l.collected&&(l.x-this.simulation!.player.x)**2+(l.z-this.simulation!.player.z)**2<90**2).sort((a,b)=>((a.x-this.simulation!.player.x)**2+(a.z-this.simulation!.player.z)**2)-((b.x-this.simulation!.player.x)**2+(b.z-this.simulation!.player.z)**2)).slice(0,24), this.simulation.claimed);
    }
    this.gpuTimer?.begin(refreshLoot);
  }
  override render(state: State | null, id: string, dt: number, lobby: boolean) {
    const firstDrawStartedAt=this.careerBenchmarkEnabled&&this.careerStartup.firstActiveDrawMs===undefined&&state?.mode==='solo'&&dt>0&&!lobby?performance.now():undefined;
    if(this.royaleWeather&&state?.mode&&state.mode!=='royale-local-3d')this.setRoyaleWeather(undefined);
    this.royaleRelayMarker?.update(this.camera,state?.mode==='royale-local-3d'&&!this.royaleReplay&&!lobby);
    if(this.royaleSupplyModel)this.royaleSupplyModel.visible=this.royaleSupplyReady&&!this.royaleReplay&&!lobby;
    if (this.disposed) return;
    this.airMobility.pilotAircraftId=this.simulation?.flight.view==='pilot'?this.simulation.flight.current?.id??null:null;
    beginCityFrame(this.targetFps);
    const replay=this.royaleReplay;
    if(state&&replay&&state.players[id]){
      state={...state,players:{...state.players,[id]:{...state.players[id],x:replay.target.x,z:replay.target.z}},
        npcs:state.npcs.filter(npc=>npc.id!==replay.opponentId)};
    }
    const p = state?.players[id];
    this.vehicleTransfer=p&&!lobby&&!replay&&!this.royaleInsertion?sampleVehicleTransfer(this.simulation):undefined;
    // Classify once. SharedHumans selects its own nearest civilian budget;
    // selecting it again for a force-only render list did duplicate sorting.
    const civilians:State['npcs']=[],forces:State['npcs']=[];
    if(state)for(const npc of state.npcs){
      // Plainclothes officers use the local civilian wardrobe. Only the
      // renderer sees a civilian, so reports and custody keep the same ID.
      if(npc.role==='plainclothes'&&npc.kind==='police'){
        civilians.push({...npc,kind:'civilian',weapon:npc.anim==='aim'?npc.weapon:null});
      }else (forceCharacterFor(npc)?forces:civilians).push(npc);
    }
    if(state && !replay)this.peers.append(civilians,dt);
    const autoNav=navigator as Navigator&{deviceMemory?:number;connection?:{saveData?:boolean}};
    const autoActive=!!state&&!!p&&state.phase==='active'&&dt>0&&!lobby&&!replay&&!this.royaleInsertion;
    const autoVisible=!document.hidden;
    const autoContext=!this.renderer.getContext().isContextLost();
    // Only the car actually occupied by the local Career player drives the
    // asphalt exposure. Drop it immediately on foot or in another mode.
    const roadCar=autoActive && autoVisible && autoContext && state?.mode==='solo' && p?.carId &&
      !this.reduceMotion?.matches && this.settings.shake!==0 && this.quality!=='battery' ? state.cars.find(c=>c.id===p.carId) : undefined;
    const driven=roadCar||(state?.mode==='solo'&&p?.carId&&!lobby?state.cars.find(c=>c.id===p.carId):undefined);
    if(driven)this.suspension.sample(driven,dt,!!this.reduceMotion?.matches||this.settings.shake===0,state?.elapsed);
    else this.suspension.reset();
    if(roadCar)this.urbanRoads.exposure.sample(roadCar.speed,roadCar.heading,this.renderer.getPixelRatio(),true);
    else this.urbanRoads.exposure.reset();
    const autoObserve=this.qualitySetting==='auto'&&this.quality==='balanced'&&state?.mode==='solo'&&autoActive&&autoVisible&&autoContext&&this.targetFps>=60&&Number(autoNav.deviceMemory)>=8&&autoNav.hardwareConcurrency>=6&&!autoNav.connection?.saveData&&!this.humans.neutralAutoHasPair&&this.scene.userData.resolutionScale>=.99;
    if(!autoObserve){this.autoNeutralStats.suspend();this.autoNeutralReceipt=null;}
    const autoState=this.autoNeutralPolicy.update({setting:this.qualitySetting,effective:this.quality,solo:state?.mode==='solo',active:autoActive,visible:autoVisible,contextReady:autoContext,targetFps:this.targetFps,
      resolution:this.scene.userData.resolutionScale,memory:autoNav.deviceMemory,cores:autoNav.hardwareConcurrency,saveData:autoNav.connection?.saveData,pair:this.humans.neutralAutoHasPair,preference:this.humans.neutralAutoIdentity},this.autoNeutralReceipt,performance.now());
    // March sets are streamed in and out. A local player remains unique
    // even at the court or square, miles away from a loaded protest.
    const role=state?.mode==='solo'?this.selectedCharacter:undefined;
    let claimedGuests=this.marchGuestIds, claimedBodies=this.marchCitizenAssets;
    if(role && role.id!=='turi'){
      this.castIds.clear();
      this.castIds.add(role.id);
      claimedGuests?.forEach(id=>this.castIds.add(id));
      claimedGuests=this.castIds;
      if(role.citizen!==undefined){
        this.castBodies.clear();
        this.castBodies.add('tirana-citizen-'+role.citizen);
        claimedBodies?.forEach(id=>this.castBodies.add(id));
        claimedBodies=this.castBodies;
      }
    }
    if (state && p)
      this.humans.update(
        civilians,
        p,
        state.elapsed,
        dt,
        this.quality === 'battery',
        this.camera,
        state.mode==='solo'&&state.phase==='active'&&dt>0&&!lobby&&!replay&&this.qualitySetting==='high'&&this.quality==='high',
        state.mode==='solo',
        this.qualitySetting==='high'&&this.quality==='high',autoState,
        this.careerDetail && state.mode==='solo' && !lobby && !replay && !this.royaleInsertion ? this : undefined,
        state.mode==='solo'?claimedBodies:undefined,
        this.careerDetail && state.mode==='solo' && !lobby && !replay && !this.royaleInsertion ? this.atmosphere.current : undefined
      );
    // The fictional civic cast is a separate, read-only presentation layer
    // inside the existing city square. Never attach likenesses to actors in
    // simulation, conflict, targeting, navigation or the multiplayer roster.
    const square=WORLD.landmarks.find(l=>l.id==='square');
    const squareDistance=p&&square?Math.hypot(p.x-square.x,p.z-square.z):Infinity;
    const squareBudget=squareCastBudget({quality:this.quality,cores:autoNav.hardwareConcurrency,memory:autoNav.deviceMemory,saveData:autoNav.connection?.saveData});
    const squareSim=this.simulation;
    if(this.careerDetail&&squareDistance<60&&squareBudget>0&&p&&state&&squareSim&&square){
      if(!this.squareCivicPlan){
        this.squareCivicPlan=squareCivicCastPlan(WORLD,anchor=>!!squareCastAnchors({anchors:[anchor]},squareSim.world,groundHeight,()=>true));
      }
      const near=this.squareCivicPlan.reduce((d,slot)=>Math.min(d,Math.hypot(p.x-slot.center.x,p.z-slot.center.z)),Infinity);
      // No visible cast during a local active encounter or non-civilian
      // presence. This never changes the underlying game.
      const calm=!state.effects.some(e=>Math.hypot(e.x-square.x,e.z-square.z)<65)&&
        !state.npcs.some(n=>Math.hypot(n.x-square.x,n.z-square.z)<65&&
          (n.health<=0||n.anim==='hit'||n.anim==='aim'||n.anim==='shoot'||n.kind!=='civilian'));
      const permitted=squareCastAllowed({budget:squareBudget,active:autoActive&&autoContext,hidden:!autoVisible,
        solo:state.mode==='solo',paused:squareSim.paused,freeRoam:state.missionId===FREE_ROAM.id,player:p,nearDist:near,calm});
      if(permitted&&this.squareCivicPlan.length===13&&!this.squareCivicCast){
        this.squareCivicCast=new SquareCivicCast(this.squareCivicPlan);
        this.scene.add(this.squareCivicCast.group);
      }
      const clear=(a:{x:number;y:number;z:number})=>!state.npcs.some(n=>Math.hypot(n.x-a.x,n.z-a.z)<1.4)&&
        !state.traffic.some(c=>Math.hypot(c.x-a.x,c.z-a.z)<2.5)&&Math.hypot(p.x-a.x,p.z-a.z)>.8;
      this.squareCivicCast?.update(permitted,squareBudget,p,squareSim.world,groundHeight,clear,state.elapsed,!!this.reduceMotion?.matches,claimedGuests);
    }else if(this.squareCivicCast){
      this.squareCivicCast.dispose();this.squareCivicCast=undefined;
    }
    // A user-approved cosmetic guest appears only at the recreational court,
    // with no simulation ID, and only in peaceful unarmed free roam.
    const guestDistance=p?Math.hypot(p.x-WEST_COURT.x,p.z-WEST_COURT.z):Infinity;
    if(this.venueGuest&&(guestDistance>48||this.venueGuestPreference!==this.settings.peacefulCastPreference)){this.venueGuest.dispose();this.venueGuest=undefined;this.mediaGroup?.dispose();this.mediaGroup=undefined;}
    if(this.venueGuest||guestDistance<24){
      const sim=this.simulation;
      const calm=!!state&&!!p&&guestDistance<24&&!state.effects.some(e=>Math.hypot(e.x-WEST_COURT.x,e.z-WEST_COURT.z)<30)&&
        !state.npcs.some(n=>Math.hypot(n.x-WEST_COURT.x,n.z-WEST_COURT.z)<10&&
          (n.health<=0||n.anim==='hit'||n.anim==='aim'||n.anim==='shoot'||n.kind!=='civilian'));
      const permitted=!!p&&!!state&&!!sim&&guestAllowed({active:autoActive&&autoContext,high:this.qualitySetting==='high'&&this.quality==='high'&&Number(autoNav.deviceMemory)>=8&&autoNav.hardwareConcurrency>=6&&!autoNav.connection?.saveData,
        hidden:!autoVisible,solo:state.mode==='solo',paused:sim.paused,freeRoam:state.missionId===FREE_ROAM.id,player:p,nearDist:guestDistance,calm});
      const clear=(anchor:{x:number;y:number;z:number})=>!!state&&!state.npcs.some(n=>Math.hypot(n.x-anchor.x,n.z-anchor.z)<1.4)&&
        !state.traffic.some(c=>Math.hypot(c.x-anchor.x,c.z-anchor.z)<2.5)&&!!p&&Math.hypot(p.x-anchor.x,p.z-anchor.z)>.8;
      if(permitted&&!this.venueGuest){
        this.venueGuestPreference=this.settings.peacefulCastPreference;
        const randomSeed=crypto.getRandomValues(new Uint32Array(1))[0];
        const next=nextPeacefulCast(this.peacefulCastCursor??randomSeed);
        if(!this.venueGuestPreference)this.peacefulCastCursor=next.next;
        const seed=this.venueGuestPreference?westCourtCastSeed(this.venueGuestPreference,randomSeed):next.seed;
        this.venueGuest=new NeutralVenueVisit(seed);
        this.scene.add(this.venueGuest.group);
      }
      const anchors=permitted&&sim&&this.venueGuest?guestAnchors(sim.world,groundHeight,this.venueGuest.count,clear):null;
      const claimed=this.venueGuest?.ids.some(id=>claimedGuests?.has(id));
      this.venueGuest?.update(permitted&&!claimed,anchors,state?.elapsed||0,!!this.reduceMotion?.matches);
      // Keep the leisure group entirely outside encounters, targets and
      // network state. Each companion needs their own clear patch of paving.
      if(this.venueGuest?.meetsFriends && this.venueGuest.group.visible && sim && state && p){
        if(!this.mediaGroup){
          this.mediaGroup=new VenueMediaGroup();
          this.scene.add(this.mediaGroup.group);
        }
        this.mediaGroup.update(anchors?.[0]??null,state.elapsed,!!this.reduceMotion?.matches,
          index=>this.humans.venueCitizen(index),(x,z)=>{
            if(Math.hypot(p.x-x,p.z-z)<.85 ||
               state.npcs.some(n=>Math.hypot(n.x-x,n.z-z)<1.1) ||
               state.traffic.some(c=>Math.hypot(c.x-x,c.z-z)<2.5))return null;
            const base=groundHeight(x,z),y=sim.world.surface(x,z,base+.35);
            return Math.abs(y-base)<.35 && sim.world.clearance({x,y:y+.02,z},1.95,.47) ? y : null;
          },claimedGuests);
      }else if(this.mediaGroup)this.mediaGroup.group.visible=false;
    }
    // Read-only spoken/caption scene. The active conflict/march roster is
    // never a conversation source; actual simulation stays unchanged.
    if(this.civicDialogue){
      const site=this.squareCivicCast?.group.visible?'civic':this.venueGuest?.group.visible?'leisure':null;
      const guests=site==='civic'?[this.squareCivicCast?.group]:site==='leisure'?[this.venueGuest?.group]:[];
      if(this.civicDialogueAllowed&&autoActive&&autoVisible&&autoContext&&state&&p&&site){
        const speakers=civicSpeakers(guests,this.localCivicTuri);
        this.civicChorus?.update(site==='civic',speakers,p,state.elapsed,!!this.civicDialogue.caption);
        if(!this.civicChorus?.occupiesCaption)this.civicDialogue.update(site,speakers,p,state.elapsed,!!this.reduceMotion?.matches);
        else this.civicDialogue.stop();
      }else{
        this.civicChorus?.stop();
        if(this.civicDialogue.caption)this.civicDialogue.stop();
      }
    }
    if (squareSim) this.details.ground.setCareerFootfall(squareSim.state.mode==='solo', squareSim.state.elapsed,
      squareSim.body.grounded && !squareSim.player.carId && !squareSim.flight.current ? squareSim.player : undefined,
      squareSim.body.y, !!this.reduceMotion?.matches);
    const down=squareSim?.state.mode==='solo'?squareSim.world.impacts?.down:undefined;
    this.details.cityCompletion.down=down;
    this.details.attractions.parks.setFalls(down);
    this.landscape.infrastructure.setFalls(down);
    this.details.cityCompletion.binMoves=squareSim?.bins?.moves;
    this.details.cityCompletion.binRevision=squareSim?.bins?.revision??0;
    this.details.update(
      state?.elapsed || 0,
      this.camera,
      p,
      this.quality === 'battery'
    );
    this.rooftopLeaks?.update(squareSim?.state.mode==='solo'?squareSim:undefined,this.quality==='battery');
    // Filter once for all fleet renderers. The simulation keeps the entire
    // population; this 500 m radius exceeds every fleet's visual/prefetch range.
    const traffic=state&&p?state.traffic.filter(c=>(c.x-p.x)**2+(c.z-p.z)**2<500**2):state?.traffic;
    // The existing scene aircraft is reused as visual-only. It is deliberately
    // absent from simulation state, so it cannot be flown, damaged or targeted.
    const shot=this.royaleInsertion;
    const jet=shot?{id:'royale-insertion-visual',kind:'jet' as const,x:shot.x,y:shot.y,z:shot.z,
      heading:shot.heading,speed:0,airborne:true,pilot:null,roofY:0,stairX:0,stairZ:0,nextMissile:0}:state?.jet;
    if (this.careerDetail && this.settings.showPerformance && state?.mode === 'solo'
        && autoActive && autoVisible && autoContext) {
      this.gpuTimer ??= new CareerGpuTimer(this.renderer.getContext());
    } else if (this.gpuTimer) this.stopGpuTiming();
    try {
      if(this.careerDetail)this.atmosphere.reducedMotion=this.calmRoundView;
      super.render(state ? { ...state, traffic:traffic!, npcs: forces,jet } : null, id, dt, lobby);
    } finally {
      this.footPose=undefined;
      this.suspension.restore();
      this.gpuTimer?.end();
    }
    // Wall time between completed active render calls includes stalls that the
    // clamped simulation step hides. Pause/lobby/hidden do not enter samples.
    const completedAt=performance.now();
    // CPU/driver return time only, not GPU present latency. Keep this first
    // active render separate from the completed-frame pacing benchmark.
    if(firstDrawStartedAt!==undefined&&autoActive&&autoVisible&&autoContext)this.careerStartup.firstActiveDrawMs=completedAt-firstDrawStartedAt;
    const autoSample=this.autoNeutralStats.record(completedAt,autoObserve);
    if(autoSample)this.autoNeutralReceipt={at:completedAt,sample:autoSample};
    const benchActive=this.careerBenchmarkEnabled&&this.settings.showPerformance&&this.targetFps===60&&state?.mode==='solo'&&autoActive&&!document.hidden&&!this.renderer.getContext().isContextLost();
    const canvas=this.renderer.domElement;
    const benchmark=this.careerBenchmark.record(completedAt,benchActive,
      benchActive?`${this.qualitySetting}:${this.quality}:${canvas.width}x${canvas.height}`:'');
    this.metrics.benchmark=benchmark;
    const sample = this.gameplayFrameStats.record(completedAt,
      !!state && dt > 0 && !lobby && !document.hidden && !this.renderer.getContext().isContextLost());
    if (sample) {
      this.observedFps = sample.fps;
      const info = this.renderer.info;
      this.metrics = {
        p95: sample.p95,
        startup:this.careerStartup,
        benchmark,
        gpuMs: this.gpuTimer?.ms,
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures
      };
      this.scene.userData.soloFrameTiming = { ...sample, ...this.metrics };
    }
  }
  override destroy() {
    this.civicDialogue?.dispose();this.civicDialogue=undefined;
    this.civicChorus?.dispose();this.civicChorus=undefined;
    this.avatarRendererClosed=true;
    this.personalActor?.personalAvatarMount?.detach();
    this.privateHead?.dispose();this.privateHead=undefined;this.personalActor=undefined;
    if (this.disposed) return;
    this.stopGpuTiming();
    this.squareCivicCast?.dispose();this.squareCivicCast=undefined;this.squareCivicPlan=undefined;
    this.venueGuest?.dispose();this.venueGuest=undefined;
    this.mediaGroup?.dispose();this.mediaGroup=undefined;
    this.engineCrew?.dispose();
    this.entrance?.dispose();
    this.pyramidCrown?.dispose();
    this.pyramidCrown=undefined;
    this.dispatchMarker?.dispose();
    this.dispatchMarker=undefined;
    this.aliDemiPitches.dispose();
    this.bodyRig.dispose();
    this.royaleRelayMarker?.dispose();
    this.royaleRelayMarker=undefined;
    this.royaleSupplyModel?.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose();}});
    this.royaleSupplyModel?.removeFromParent();
    this.royaleSupplyModel=undefined;
    this.rooftopLeaks?.dispose();
    this.foyerFittings?.dispose();
    this.buildingAccess.dispose();
    this.clearWrecks();this.impactMarks.dispose();this.combatEffects.dispose();this.missileMeshes.dispose();this.pockets.dispose();this.equipmentVisuals.dispose();
    this.humans.dispose();
    super.destroy();
  }
}

