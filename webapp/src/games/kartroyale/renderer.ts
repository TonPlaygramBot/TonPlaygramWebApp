import { loadLocalRivals } from '../shared/localRivals.mjs';
import {fitBrakeLamps, type StopSignal} from './KartBrakeLamps';
import { makeCupTrack } from './tiranaCupTracks.mjs';
import { CUP_STAGES, CUP_GRID, CUP_NAMES, cupGrid, type Round } from './tiranaCup.mjs';
import type {LineCue,LineMode} from './drivingLine.mjs';
import {DrivingLineLayer} from './DrivingLineLayer';
import {sprintGuidance,sprintSplit,type SprintChoice,type SprintGuide} from './sprintGuidance.mjs';
import {createCircuitPace,type PaceTrace,type PaceGap,type RecordEntry} from './circuitBook.mjs';
import {recoveryWait} from './raceNavigation.mjs';
import {createCornerStreak,type CornerCue,type CornerReport} from './cornerStreak.mjs';
import {createGridLaunch, type GridLaunch} from './gridLaunch.mjs';
import {equipRush,rushStatus,type RushStatus} from './rocketRush.mjs';
import {createRivalRun,type RivalRun,type RivalRunStatus,type RivalRunReport} from './rivalRun.mjs';
import {CityRelief} from '../tirana-east/CityRelief';
import {LOCAL_RACING_DIFFICULTY} from './localRacingPolicy';
import {firstBattleEvent,secondBattleEvent,createBattleDriftMeter,DRIFT_BATTLE_MISSION_ID,FIRST_BATTLE_COURSE_ID,FIRST_BATTLE_MISSION_ID} from './battleCareerClassic.mjs';
import {makeCareerCourse} from './careerCourses.mjs';
import {careerGhostKey,readCareerGhost} from './careerTiming.mjs';
import {careerSupplies,equipCareerSupply} from './streetCareer.mjs';
import { RaceItemEffects } from './RaceItemEffects';
import { LudoImpactVisuals } from '../tiranastreets-november/LudoImpactVisuals';
import { getRaceItemCues, type RaceItemCues } from './raceItems.mjs';
import { KartExhaust, combustionKart } from './KartExhaust';
import { fittedAxles, KartGround } from './KartGround';
import { RaceChase } from './RaceChase';
import { detachRaceScenery } from './sceneryReset.mjs';
import { createKartStage, placeGarageCamera } from './KartStage';
import * as T from 'three';
import {createCaptainGrid} from './captainDuel.mjs';
import {createSectorPractice,type SectorPractice,type SectorStatus} from './sectorPractice.mjs';
import {createSectorGuide} from './SectorGuide';
import type {RecordedLap} from './ghostLap.mjs';
import {GhostRecorder,ghostKey,ghostOpacity,raceGhostKey,sampleGhost,type GhostLap} from './ghostLap.mjs';
import {trialStandings} from './raceFormats.mjs';
import {rivalIntervals,type RivalInterval,type RaceTelemetry,type Powertrain} from './raceTelemetry.mjs';
import {createCityJob,stepCityJob,type CityJobState} from './cityJobs.mjs';
import {CityJobGuide} from './CityJobGuide';
import {createRaceCombat,stepRaceCombat,type RaceCombatState,type CombatInput} from './raceCombat.mjs';
import {RaceCombatEffects} from './RaceCombatEffects';
import {createActionCareer,stepActionCareer,actionCameraDistance,type ActionCareerState,type ActionInput} from './actionCareer.mjs';
import {ActionCareerWorld} from './ActionCareerWorld';
import {planNightShowdown,createNightShowdown,type NightShowdownStatus} from './nightShowdown.mjs';
import {createNightBoulevardLayer,createNightShowdownCues} from './NightBoulevardLayer';
import {NIGHT_BOULEVARD_ID,NIGHT_BOULEVARD_LIGHT,isNightBoulevard} from './nightBoulevard.mjs';
import {raceLampSites} from './raceEdgeFixtures.mjs';
import {buildingClearance,waterClearance} from './raceCourse.mjs';
import {RaceStartGate} from './RaceStartGate';
import {createRacingRoadside} from './RacingRoadside';
import {STEERING_WHEEL_ANGLE,passingSide} from './driverPose.mjs';
import {driverCamera,rushRearCamera} from './DriverCamera';
import { KartDriver } from './KartDriver';
import { TuriKartDriver } from './TuriKartDriver';
import { prepareHumanMaterials } from '../tiranastreets-november/street-career/humanMaterials.mjs';
import { KartMotion, chassisImpactPose, chassisImpactTravel } from './KartMotion';
import { isolateKartWheelContacts } from './KartContactAnchors';
import { RacingCockpit } from './RacingCockpit';
import { createWebGLRenderer } from '../tiranastreets/createWebGLRenderer';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { isMilitaryVehicle } from './militaryVehicleCatalog.mjs';
import { KART_ASSETS, cockpitStyle, COCKPIT_URL } from './vehicleAssetConfig.mjs';
import { loadRacingKartScene, loadRaceModel, loadRacingTuri, raceRigLoads } from './loadRacingKartAsset';
import {RaceSky,setShadowQuality,trackRaceSun} from './RaceLighting';
import { RacePresentation, type Quality } from './RacePresentation';
import { defaultKartForSlot } from './vehicleCatalog.mjs';
import { prepareVehicleAsset } from './vehicleAssetAdapter';
import { applyRacingKartFinish, bindTyreSpin } from './kartSurfaceFinish.mjs';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  STEP,
  RACE_LIMIT,
  KARTS,
  normalizeKart,
  equipKart,
  COLORS,
  makeTrack,
  normalizeTrack,
  createRacer,
  stepRace,
  stepRacer,
  standings,
  wrapAngle
} from './simulation.mjs';
import type { Input, Racer, Track } from './simulation.mjs';
import {CLEAR_URBAN_DAY, URBAN_DAY_COLORS, URBAN_ASPHALT, urbanDaylight} from '../tirana-environment/urbanDaylight.mjs';
import {attachRaceRainRoad} from './RaceRainRoad';
import {raceWeatherFromSearch,useRainRoad,type RaceWeather} from './raceRainProfile.mjs';
import { TiranaScenery } from './tiranaScenery';
import { RaceEffects } from './raceEffects';
import { applyRaceAsphalt, createRaceSurfaceGeometry } from './RaceSurface';
import { refineSurface } from '../tirana-east/refineSurface';
import { createBoostPadLayer } from './BoostPadLayer';
import { createRoadBumpLayer } from './RoadBumpLayer';
import { createKerbLayer } from './KerbLayer';
import {createCornerWarningLayer} from './CornerWarningLayer';
import { createJumpRampLayer } from './JumpRampLayer';
import { surfaceHeight, surfaceColor } from './racingSurface.mjs';
import { createOpenSprintDriver } from './openSprintDrive.mjs';
import {cityBranchCollisionRoads,cityBranchRouteLabel,createCityBranchDriver,planCityBranchSprint} from './cityBranchSprint.mjs';
import {citySprintRivalProfile,createCitySprintRivalPolicy} from './citySprintRivals.mjs';
import {resolveKartContact} from './collisions.mjs';
import { openSprintChoice } from './openSprintPresentation.mjs';
import {createLocalRaceHighlights,sampleLocalReplay,type ReplayClip,type LocalRaceHighlightResult} from './localRaceHighlights.mjs';
import { freeRoamWorld } from './freeRoam.mjs';
import {createDrivingWorld,type DrivingWorld} from './freeRoamCore.mjs';
import {drivingWorldData} from './roamObstacles.mjs';
export type CameraMode = 'driver' | 'chase';
export type { Quality } from './RacePresentation';
export type OpenSprintId='direct'|'alternate';
export interface OpenSprintStatus {
  route:OpenSprintId|null;
  branched?:boolean;
  branches?:readonly (readonly {x:number;z:number}[])[];
  targetAlternates?:readonly {x:number;z:number}[];
  forkDistance?:number;
  choices?:SprintChoice[];
  guide?:SprintGuide['cue'];
  current:number;
  total:number;
  target:{x:number;z:number}|null;
}
type OpenDriver=ReturnType<typeof createOpenSprintDriver>;
type OpenCourse=Parameters<typeof createOpenSprintDriver>[0];
type BranchPlan=NonNullable<ReturnType<typeof planCityBranchSprint>>;
type BranchDriver=ReturnType<typeof createCityBranchDriver>;
type BranchGate=BranchDriver['gates'][number];
type CityRival=ReturnType<typeof createCitySprintRivalPolicy>;
export interface Frame {
  circuitDrive?:boolean;
  drivingCue?:LineCue;
  practice?:SectorStatus;
  pace?:PaceGap;
  openSprint?:OpenSprintStatus;
  careerSupplies?: {rocket:number;shield:number};
  online?:boolean;
  playerId?:string;
  timeTrial?:boolean;
  telemetry?:RaceTelemetry;
  powertrain?:Powertrain;
  rivals?:RivalInterval[];
  personalBest?:number;
  splitDelta?:number|null;
  ghostSaved?:boolean;
  lapGhost?:boolean;
  airborne?:boolean;
  wetRoad?:boolean;
  landingImpact?:number;
  tireSlip?:number;
  cityJob?:CityJobState;
  combat?:RaceCombatState;
  actionCareer?:ActionCareerState;
  freeRoam:boolean;
  reversing:boolean;
  speed: number;
  lapTime: number;
  bestLap: number;
  throttle: number;
  boost: number;
  lap: number;
  position: number;
  time: number;
  countdown: number;
  gridLaunch?: 'waiting' | 'press' | 'release' | 'staged' | 'clean';
  drifting: boolean;
  battleDriftPoints?: number;
  battleDriftHint?: string;
  driftCharge: number;
  fps: number;
  racers: Racer[];
  track: Track;
  drawCalls: number;
  health: number;
  shield: number;
  ammunition: number;
  impactId: number;
  impact: number;
  impactMaterial?:Racer['impactMaterial'];
  retired: boolean;
  turbo: number;
  boostEvent: number;
  nightShowdown?: NightShowdownStatus;
  raceItem?: Racer['raceItem'];
  itemShield?: number;
  tireDamage?: number;
  raceItemCues?: RaceItemCues;
  slipstream: number;
  cornerCue?: CornerCue;
  rush?: RushStatus;
  rivalRun?: RivalRunStatus;
}
const LOCAL_POLISH=Object.freeze({localSteeringPolish:true});
const LOCAL_BATTLE_RIVALS=Object.freeze({localBattleRivals:true,localSteeringPolish:true});
const LOCAL_TRACK_RIVALS=Object.freeze({localTrackRivals:true,localSteeringPolish:true});

const LOCAL_CIRCUIT=Object.freeze({...LOCAL_TRACK_RIVALS,localCircuitDrive:true});
const LOCAL_RIVAL_RUN=Object.freeze({...LOCAL_TRACK_RIVALS,noRaceItems:true,captureDraft:true});

export interface Result {
  rush?:RushStatus;
  rivalRun?:RivalRunReport;
  cleanGridLaunch?: boolean;
  corners?:CornerReport;
  recordedLaps?:GhostRecorder["review"];
  bestPace?:PaceTrace;
  localHighlights?:LocalRaceHighlightResult;
  openSprint?:OpenSprintStatus;
  nightBoulevard?: boolean;
  captainDuel?: boolean;
  battleCareerMission?: typeof FIRST_BATTLE_MISSION_ID | typeof DRIFT_BATTLE_MISSION_ID;
  battleDriftPoints?: number;
  online?:boolean;
  timeTrial?:boolean;
  personalBest?:number;
  newBest?:boolean;
  ghostSaved?:boolean;
  lapGhost?:boolean;
  cityJob?:CityJobState;
  combat?:RaceCombatState;
  actionCareer?:ActionCareerState;
  racers: Racer[];
  playerId: string;
  elapsed: number;
  trackId: string;
}
export interface ServerRace {
  raceFormat?: 'race' | 'combat' | 'trial' | 'championship';
  timeTrial?: boolean;
  combat?: RaceCombatState | null;
  results?: Racer[];
  trackId: string;
  status: string;
  racers: Racer[];
  elapsed: number;
  startsAt: number;
  serverNow: number;
}
const neutral = (): Input => ({
  useItem: false,
  steer: 0,
  throttle: false,
  brake: false,
  recover: false,
  reverse: false,
  drift: false,
  boost: false,
  shield: false,
  fire: false
});
interface KartRig {
  motion: KartMotion;
  platform: T.Group;
  axles: ReturnType<typeof fittedAxles>;
  body: T.Object3D;
  steeringWheel?: T.Object3D;
  pedals:T.Object3D[];
  eyeMount?:T.Object3D;
  nose?:T.Object3D;
  wheels: T.Object3D[];
  front: T.Object3D[];
  rolling: {wheel:T.Object3D; index:number; rest:number; inverseScale:number; blur?:{value:number}}[];
  spin: number;
  wheelRadius: number;
  driverEye?: T.Vector3;
  cockpit?: RacingCockpit;
  driver?: KartDriver | TuriKartDriver;
  aero?: T.Object3D;
  lights: T.MeshStandardMaterial[];
  stopSignal?:StopSignal;
  exhaust?: KartExhaust;
  inverseBodyScale: number;
  bodyPosition: T.Vector3;
  bodyRotation: T.Euler;
  lastImpact: number;
  crashAge: number;
  kickPitch: number;
  kickRoll: number;
  kickSize: number;
  driverParts: T.Object3D[];
}
export const RACE_GRAPHICS_PAUSED = 'Graphics paused. Restoring the 3D view without restarting the race…';

export class KartRenderer {
  readonly input = neutral();
  readonly combatInput = {reload:false};
  private localRecovery=false;
  private sendRecovery=false;
  private combatReloadPulse=false;
  private combatEmpPulse=false;
  readonly actionInput:ActionInput = {moveX:0,moveZ:0,turn:0,sprint:false,fire:false,jump:false,interact:false,reload:false};
  private actionPulses = {jump:false,interact:false,reload:false};
  readonly renderer: T.WebGLRenderer;
  private readonly relief=new CityRelief();
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(45, 1, 0.15, 700);
  private world = new T.Group();
  private garage = new T.Group();
  private showroom = new T.Group();
  private readonly stage = createKartStage();
  private readonly chase = new RaceChase();
  private readonly loading = new AbortController();
  private detailRequest?: { id: string; controller: AbortController };
  private ready = false;
  private kartModels = new Map<string, T.Group>();
  private kartLowModels = new Map<string, T.Group>();
  private cockpitModels = new Map<string,T.Group>();
  private cockpitForward = new T.Vector3();
  private kartId = 'apex';
  private startGate?: RaceStartGate;
  private scenery: TiranaScenery | null = null;
  private driverModels: T.Group[] = [];
  private releaseTuriSurface?: () => void;
  private streetDriver = false;
  private streetSupplies: {rocket:number;shield:number}|null = null;
  private effects: RaceEffects | null = null;
  private itemEffects: RaceItemEffects | null = null;
  private cameraMode: CameraMode = 'chase';
  private motionTime = 0;
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    .matches;
  private textures = new Set<T.Texture>();
  private roadMaps: T.Texture[] = [];
  private rigs = new WeakMap<T.Object3D, KartRig>();
  private cityAt = 0;
  private contacts?: KartGround;
  private skidAt = 0;
  private shadow: T.DirectionalLight;
  private readonly skyFill = new T.HemisphereLight(0xd7eaff, 0x303923, 2.1);
  private environment?: T.WebGLRenderTarget;
  private raceSky?: RaceSky;
  private visuals = new Map<string, T.Group>();
  private raceGuest?: ReturnType<typeof loadLocalRivals>;
  private track = makeTrack();
  private racers: Racer[] = [];
  private state = 'garage';
  private network = false;
  private authoritativeResults: Racer[] | null = null;
  private timeTrial = false;
  private captainDuel = false;
  private battleCareerMission?: Result['battleCareerMission'];
  private battleDriftMeter?: ReturnType<typeof createBattleDriftMeter>;
  private ghostRecorder:GhostRecorder|null = null;
  private ghostVisual:T.Group|null = null;
  private ghostMaterial?:T.MeshBasicMaterial;
  private ghostMemory=new Map<string,{ghost:GhostLap;saved:boolean}>();
  private freeDriving:DrivingWorld|null = null;
  private cityJob:CityJobState|null=null;
  private jobGuide:CityJobGuide|null=null;
  private combat:RaceCombatState|null=null;
  private combatEffects:RaceCombatEffects|null=null;
  private actionCareer:ActionCareerState|null=null;
  private actionWorld:ActionCareerWorld|null=null;
  private me = 'you';
  private readonly difficulty = LOCAL_RACING_DIFFICULTY;
  private time = 0;
  private countdown = 3;
  private gridLaunch?: GridLaunch;
  private rush=false;
  private rushShot:'useItem'|'shootBack'|undefined;
  private rushShield=false;
  private rivalRun?:RivalRun;
  private gridLaunchApplied?: boolean;
  private paused = false;
  private last = performance.now();
  private accumulator = 0;
  private raf = 0;
  private uiAt = 0;
  private fpsAt = performance.now();
  private frames = 0;
  private fps = 60;
  private quality: Quality = 'auto';
  private readonly presentation = new RacePresentation();
  private disposed = false;
  private observer: ResizeObserver;
  private color = COLORS[0];
  private vector = new T.Vector3();
  private cameraTarget = new T.Vector3();
  private lookTarget = new T.Vector3();
  private resetPresentation() {
    this.presentation.resetWindow();
    this.frames = 0;
    this.fpsAt = performance.now();
  }
  private visibility = () => {
    this.resetPresentation();
    this.last = performance.now();
    this.accumulator = 0;
    if (document.hidden) this.clearInput();
  };
  private graphicsPaused = false;
  private contextLost = (e: Event) => {
    e.preventDefault();
    this.graphicsPaused = true;
    this.clearInput();
    this.accumulator = 0;
    // Detach stale render-target handles before Three switches GPU contexts.
    this.raceSky?.reset(this.scene);
    this.scene.environment = null;
    this.environment?.dispose();
    this.environment=undefined;
    this.shadow.shadow.map?.dispose();
    this.shadow.shadow.map = null;
    this.onError(RACE_GRAPHICS_PAUSED);
  };
  private contextRestored = () => {
    if (this.disposed || !this.graphicsPaused) return;
    // Three reinitializes GPU state; the generated environment contents
    // are not source textures, so regenerate them after the context returns.
    const pmrem = new T.PMREMGenerator(this.renderer), room = new RoomEnvironment();
    try {
      this.environment = pmrem.fromScene(room, 0.04);
      this.scene.environment = this.environment.texture;
    } catch {
      // Ordinary scene assets may still be available, even if IBL generation
      // failed. Keep the race and let direct lighting render it.
      this.scene.environment = null;
    } finally {
      room.dispose();
      pmrem.dispose();
    }
    this.resetPresentation();
    this.last = performance.now();
    this.accumulator = 0;
    this.raceSky?.restore(this.scene,this.renderer);
    this.graphicsPaused = false;
    this.onError('');
  };
  constructor(
    private host: HTMLElement,
    private onFrame: (frame: Frame) => void,
    private onFinish: (r: Result) => void,
    private onError: (s: string) => void
  ) {
    this.renderer = createWebGLRenderer();
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.3;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    host.appendChild(this.renderer.domElement);
    this.renderer.domElement.setAttribute(
      'aria-label',
      '3D kart and racing circuit'
    );
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.contextLost
    );
    this.renderer.domElement.addEventListener('webglcontextrestored', this.contextRestored);
    const pmrem = new T.PMREMGenerator(this.renderer),
      room = new RoomEnvironment();
    this.environment = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    this.scene.environment = this.environment.texture;
    this.scene.add(this.skyFill);
    this.shadow = new T.DirectionalLight(0xffefd2, 4);
    this.shadow.castShadow = true;
    this.shadow.shadow.mapSize.set(1024, 1024);
    Object.assign(this.shadow.shadow.camera, {
      left: -24,
      right: 24,
      top: 24,
      bottom: -24,
      far: 85
    });
    this.shadow.shadow.normalBias = 0.035;
    this.shadow.shadow.bias = -0.0001;
    this.scene.add(
      this.shadow,
      this.shadow.target,
      this.world,
      this.garage,
      this.camera
    );
    this.garage.add(this.stage.group, this.showroom);
    this.showGarage();
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    document.addEventListener('visibilitychange', this.visibility);
    this.raf = requestAnimationFrame(this.animate);
  }
  async load(initialKart = this.kartId) {
    this.kartId = normalizeKart(initialKart);
    const { signal } = this.loading;
    const loader = new GLTFLoader(), textures = new T.TextureLoader();
    // Show the selected paint and chassis first, even on a slow connection.
    // The race stays locked until Turi and every opponent rig are ready.
    this.requestDetail(this.kartId);
    const assets = [
      loadRacingTuri(loader,signal),
      loadRaceModel(loader,'/assets/kart-royale/karts/race-driver-lod.glb',signal),
      loadRaceModel(loader,COCKPIT_URL + 'kart.glb',signal),
      ...raceRigLoads(loader,KARTS.map(k => k.id),signal)
    ];
    // Keep all PBR inputs bound from the first draw. TextureLoader replaces
    // each neutral texel in-place, even if the grid is already on screen.
    // Late or missing road detail never holds up the race or recompiles it.
    const fallback = ['#5d5d5d','#8080ff','#ededed'];
    this.roadMaps = ['diff','nor_gl','rough'].map((name,i) => {
      const sample = document.createElement('canvas');
      sample.width = sample.height = 1;
      const ctx = sample.getContext('2d')!;
      ctx.fillStyle = fallback[i];
      ctx.fillRect(0,0,1,1);
      const texture: T.Texture<HTMLCanvasElement | HTMLImageElement> =
        textures.load('/assets/kart-royale/asphalt-' + name + '.jpg');
      texture.image = sample;
      texture.wrapS = texture.wrapT = T.RepeatWrapping;
      texture.anisotropy = Math.min(8,this.renderer.capabilities.getMaxAnisotropy());
      if (i === 0) texture.colorSpace = T.SRGBColorSpace;
      texture.needsUpdate = true;
      this.textures.add(texture);
      return texture;
    });
    const models = await Promise.allSettled(assets);
    if (this.disposed || models.some(r => r.status === 'rejected')) {
      for (const r of models) {
        if (r.status === 'fulfilled') this.discardModel(r.value.scene);
      }
      if (!this.disposed) throw new Error('The racing assets could not load. Check your connection and reload.');
      return;
    }

    const [turi, driver, cockpit, ...rigs] = models.map(r => (r as PromiseFulfilledResult<{ scene:T.Group }>).value.scene);
    this.driverModels = [turi,driver];
    this.cockpitModels.set('kart',cockpit);
    KARTS.forEach(({id},i) => {
      const scene = rigs[i];
      applyRacingKartFinish(prepareVehicleAsset(scene,id,this.kartModels.get(id)?.userData.vehicleFit),true);
      this.kartLowModels.set(id,scene);
    });
    for (const model of models) if (model.status === 'fulfilled') this.collectTextures(model.value.scene);
    // Prepare the atlas once for the garage and race skeletons. Keep the
    // original textures registered above for cleanup when the scene closes.
    this.releaseTuriSurface = prepareHumanMaterials(turi, {
      maxAnisotropy: this.renderer.capabilities.getMaxAnisotropy()
    });
    this.ready = true;
    this.setKart(this.kartId);
  }
  private discardModel(scene: T.Group) {
    const textures = new Set<T.Texture>();
    this.collectTextures(scene,textures);
    this.release(scene,true);
    textures.forEach(t => t.dispose());
  }
  private async loadDetail(id: string, signal: AbortSignal) {
    let scene: T.Group | undefined;
    try {
      scene = (await loadRacingKartScene(new GLTFLoader(),id,false,true,signal)).scene;
      if (signal.aborted || this.disposed) {
        this.discardModel(scene);
        return false;
      }
      // Whichever variant arrived first owns the fit. Switching resolution
      // must not move the steering pivots, driver eye or wheel contacts.
      applyRacingKartFinish(prepareVehicleAsset(scene,id,this.kartLowModels.get(id)?.userData.vehicleFit));
      this.kartModels.set(id,scene);
      this.collectTextures(scene);
      if (id === this.kartId && this.state === 'garage') this.showKart(0);
      return true;
    } catch (e) {
      if (scene && !this.kartModels.has(id)) this.discardModel(scene);
      if (!signal.aborted) console.warn('Racing detail unavailable',id,e);
      return false;
    }
  }
  private requestDetail(id: string) {
    if (this.detailRequest?.id === id) return;
    this.detailRequest?.controller.abort();
    this.detailRequest = undefined;
    if (this.disposed || this.kartModels.has(id)) return;
    const controller = new AbortController();
    this.detailRequest = { id,controller };
    void this.loadDetail(id,controller.signal).finally(() => {
      if (this.detailRequest?.controller === controller) this.detailRequest = undefined;
    });
  }
  private cloneKart(slot: number, low = false, kartId = 'apex', previous?: KartRig) {
    const close = this.kartModels.get(kartId), race = this.kartLowModels.get(kartId);
    const source = low ? race || close : close || race;
    const model = new T.Group();
    // Moving this parent carries every rigid part through jumps and flips.
    // Independent suspension still only moves the body relative to its wheels.
    const platform = new T.Group();
    model.add(platform);
    if (source) platform.add(source.clone(true));
    // Apex is authored at the old scale; imported vehicles are fitted to the
    // same final length by vehicleAssetAdapter.

    model.userData.kartId = kartId;
    model.userData.waitingForDetail = !low && !close;
    model.userData.hasDriver = this.ready;
    model.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        const finishMaterial = (original: T.Material) => {
          const m = original.clone() as T.MeshStandardMaterial;
          if (m.name === 'paint' && m.isMeshStandardMaterial) {
            const finish = new T.MeshPhysicalMaterial();
            T.MeshStandardMaterial.prototype.copy.call(finish, m);
            finish.color.set(COLORS[slot % 6]);
            // Keep the authored base-color/normal maps and finish. Lower the
            // clearcoat on race LODs rather than painting the whole kart glossy.
            finish.clearcoat = low ? .36 : .62;
            finish.clearcoatRoughness = .27;
            finish.roughness = Math.max(.30, m.roughness);
            finish.metalness = Math.min(.38, m.metalness);
            m.dispose(); return finish;
          }
          return m;
        };
        // Preserve embedded GLTF textures and multi-material bodies, rather than
        // crashing or flattening the author's material slots on clone.
        o.material = Array.isArray(o.material)
          ? o.material.map(finishMaterial) : finishMaterial(o.material);
      }
    });
    const rig: KartRig = {
      motion: previous?.motion ?? new KartMotion(),
      platform,
      axles: [],
      body: model.getObjectByName('body') || platform.children[0] || platform,
      steeringWheel: model.getObjectByName('steering_wheel'),
      eyeMount:model.getObjectByName('driver_eye'),
      nose:model.getObjectByName('front_fairing'),
      pedals:['pedal_brake','pedal_throttle'].map(n=>model.getObjectByName(n)).filter((o):o is T.Object3D=>!!o),
      wheels: [],
      front: [],
      rolling: [],
      spin: previous?.spin ?? 0,
      wheelRadius: source?.userData.wheelRadius || 0.28,
      driverEye: source?.userData.driverEye
        ? new T.Vector3(
            ...(source.userData.driverEye as [number, number, number])
          )
        : undefined,
      inverseBodyScale: 1,
      bodyPosition: new T.Vector3(),
      bodyRotation: new T.Euler(),
      lastImpact: previous?.lastImpact ?? 0,
      crashAge: previous?.crashAge ?? 10,
      kickPitch: previous?.kickPitch ?? 0,
      kickRoll: previous?.kickRoll ?? 0,
      kickSize: previous?.kickSize ?? 0,
      driverParts: [],
      aero: model.getObjectByName('aero_wing'),
      lights: []
    };
    // A detail upgrade changes only the shell. Reparent the live driver and
    // exhaust before releasing the old hierarchy to keep all animation state.
    if (rig.aero && previous?.aero) rig.aero.rotation.copy(previous.aero.rotation);
    if(combustionKart(kartId)){
      const mount=model.getObjectByName('exhaust_mount');
      rig.exhaust=previous?.exhaust ?? new KartExhaust();
      if(mount){
        mount.add(rig.exhaust.root);
        rig.exhaust.root.position.set(0,0,0);
      }else platform.add(rig.exhaust.root);
    }
    rig.inverseBodyScale = 1 / (rig.body.parent?.getWorldScale(this.vector).y || 1);
    rig.bodyPosition.copy(rig.body.position);
    rig.bodyRotation.copy(rig.body.rotation);
    model.traverse((o) => {
      if (/^(character|body_suit|body_visor)$/.test(o.name)) o.visible = false;
      if (o instanceof T.Mesh) for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
        if (['energy','brake_light'].includes(material.name) && (material as T.MeshStandardMaterial).isMeshStandardMaterial) rig.lights.push(material as T.MeshStandardMaterial);
      }
      if (/^wheel_[fr][lr]$/.test(o.name) || o.name.startsWith('wheel-'))
        rig.wheels.push(o);
      if (/^steer_f[lr]$/.test(o.name)) rig.front.push(o);
    });
    if (
      kartId !== 'apex' &&
      !isMilitaryVehicle(kartId) &&
      !KART_ASSETS[kartId] &&
      !this.kartModels.get(kartId)?.userData.factoryFinish &&
      !['ferrari', 'buggy'].includes(kartId)
    ) {
      for (const wheel of rig.wheels.filter((w) => w.name.includes('front'))) {
        const pivot = new T.Group();
        pivot.name = wheel.position.x > 0 ? 'steer_fl' : 'steer_fr';
        pivot.position.copy(wheel.position);
        wheel.parent?.add(pivot);
        pivot.add(wheel);
        wheel.position.set(0, 0, 0);
        rig.front.push(pivot);
      }
      // Keep the original CC0 kart adaptations off the authored vehicle bodies.
      const index = KARTS.findIndex((k) => k.id === kartId),
        paint = new T.MeshStandardMaterial({
          name: 'paint',
          color: COLORS[slot % 6],
          metalness: 0.2,
          roughness: 0.4
        });
      const panel = new T.Mesh(
        new T.BoxGeometry(
          index === 3 ? 1.5 : 1.0,
          0.22,
          index === 2 ? 0.65 : 0.35
        ),
        paint
      );
      panel.geometry.userData.kartOwned = true;
      panel.position.set(0, 0.45, index === 4 ? -1.08 : 0.92);
      platform.add(panel);
      if (index === 4) {
        panel.position.y = 0.95;
        const post = new T.Mesh(new T.BoxGeometry(0.16, 0.65, 0.14), paint);
        post.geometry.userData.kartOwned = true;
        post.position.set(0, 0.62, -1.08);
        platform.add(post);
      }
    }
    if(source?.userData.vehicleFit && KART_ASSETS[kartId]){
      rig.stopSignal=fitBrakeLamps(rig.body,kartId,source.userData.vehicleFit,rig.lights);
    }
    if(KART_ASSETS[kartId]) isolateKartWheelContacts(platform,rig.body,rig.wheels,rig.front);
    rig.axles=previous?.axles ?? fittedAxles(rig.wheels);
    // LOD transforms and asset fit are fixed after cloning.
    for(const wheel of rig.wheels){
      const index=['fl','fr','rl','rr'].findIndex(suffix=>wheel.name.endsWith(suffix));
      const scale=wheel.parent?.getWorldScale(this.vector).y ?? 1;
      rig.rolling.push({wheel,index,rest:wheel.position.y,inverseScale:1/Math.max(.01,scale),blur:bindTyreSpin(wheel)});
    }
    const helmet = low || (slot === 0 && this.streetDriver);
    const driverModel = this.driverModels[helmet ? 1 : 0];
    if (driverModel) {
      rig.driver = previous?.driver ?? (helmet
        ? new KartDriver(driverModel, slot===0?this.color:COLORS[slot % 6], kartId === 'oopi')
        : new TuriKartDriver(driverModel, COLORS[slot % 6], kartId === 'oopi'));
      if (rig.driver instanceof TuriKartDriver) rig.driver.mount(rig.body, rig.steeringWheel);
      else rig.body.add(rig.driver.root);
    }
    const cabin=this.cockpitModels.get(cockpitStyle(kartId));
    if(!rig.driver && !low && cabin && rig.driverEye)rig.cockpit=new RacingCockpit(cabin,model,rig.body,rig.driverEye);
    this.rigs.set(model, rig);
    return model;
  }
  setKart(id: string, slideDirection = 0) {
    this.kartId = normalizeKart(id);
    if (!this.ready) return;
    this.requestDetail(this.kartId);
    const current = this.showroom.children[0]?.userData;
    if (current?.kartId === this.kartId && current.hasDriver &&
        (!current.waitingForDetail || !this.kartModels.has(this.kartId))) return;
    this.showKart(slideDirection);
  }
  private showKart(slideDirection: number) {
    for (const child of [...this.showroom.children]) {
      this.release(child, false);
      this.showroom.remove(child);
    }
    const model = this.cloneKart(0, false, this.kartId);
    this.showroom.add(model);
    this.resetPresentation();
    if (
      slideDirection &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      this.camera.updateMatrixWorld();
      this.showroom.updateMatrixWorld();
      model.position
        .setFromMatrixColumn(this.camera.matrixWorld, 0)
        .transformDirection(this.showroom.matrixWorld.clone().invert())
        .multiplyScalar(slideDirection * 0.6);
    }
    this.setColor(this.color);
  }
  setColor(color: string) {
    this.color = color;
    if (this.state === 'garage') this.presentation.resetWindow();
    this.stage.trim.color.set(color);
    this.showroom.traverse((o) => {
      if (o instanceof T.Mesh && (o.material as T.Material).name === 'paint')
        (o.material as T.MeshStandardMaterial).color.set(color);
    });
  }
  private rearView=false;
  setRearView(active:boolean){
    if(active&&(this.state==='garage'||this.network||this.actionCareer||this.combat))return;
    if(this.rearView===active)return;
    this.rearView=active;
    if(!active&&this.state!=='garage')this.snapCamera();
  }
  setCameraMode(mode: CameraMode) {
    this.cameraMode = mode === 'chase' ? 'chase' : 'driver';
    if (this.state !== 'garage') this.snapCamera();
  }
  setQuality(q: Quality) {
    this.quality = q;
    this.renderer.shadowMap.enabled = q !== 'performance';
    setShadowQuality(this.shadow,q,this.renderer.capabilities.maxTextureSize);
    this.cityAt = 0;
    this.resize();
  }
  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    const ratio = this.presentation.resize(w,h,window.devicePixelRatio,this.quality);
    if (this.renderer.setDrawingBufferSize) this.renderer.setDrawingBufferSize(w,h,ratio);
    else {
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(w,h,false);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.resetPresentation();
  }
  showGarage() {
    this.state = 'garage';
    if (this.ready) this.setKart(this.kartId);
    this.captainDuel = false;
    this.battleCareerMission = undefined;
    this.battleDriftMeter = undefined;
    this.resetActionModes();
    this.cityJob=null;this.jobGuide=null;
    this.network = false;
    this.authoritativeResults = null;
    this.timeTrial = false;
    this.ghostRecorder = null;
    this.freeDriving=null;
    this.paused = false;
    this.clearInput();
    this.effects?.clear();
    // Invisible Group descendants still pay Three's full matrix traversal.
    // Remove the inactive tree, preserving its resources for owned teardown.
    this.world.removeFromParent();
    this.world.visible = false;
    this.scene.add(this.garage);
    this.garage.visible = true;
    this.resetPresentation();
    this.renderer.toneMappingExposure = 1.03;
    this.raceSky?.dome.removeFromParent();
    this.scene.environment=this.environment?.texture??null;
    this.scene.environmentIntensity = .83;
    this.skyFill.color.set(0xdbeaff);this.skyFill.groundColor.set(0x56616a);this.skyFill.intensity=1.62;
    this.shadow.color.set(0xfff1dc);this.shadow.intensity=2.37;
    this.scene.background = new T.Color('#0c1419');
    this.scene.fog = new T.Fog('#0c1419', 5.2, 13);
    this.shadow.position.set(4, 7, 4);
    this.setShadowExtent(2.3);
    this.shadow.target.position.set(0, 0, 0);
  }
  private setShadowExtent(span:number) {
    const camera=this.shadow.shadow.camera;
    camera.left=camera.bottom=-span;
    camera.right=camera.top=span;
    camera.updateProjectionMatrix();
    setShadowQuality(this.shadow,this.quality,this.renderer.capabilities.maxTextureSize);
  }
  private openSprint?:{route:OpenSprintId;driver:OpenDriver;marker?:T.Group;markedGate?:number};
  private branchSprint?:{
    plan:BranchPlan;drivers:BranchDriver[];rivals:CityRival[];
    guide:T.Group[];lastGate:(BranchGate|undefined)[];
    lines:readonly (readonly {x:number;z:number}[])[];
  };
  private createBranchGuide(tint:number, fork=false){
    const g=new T.Group(),material=new T.MeshBasicMaterial({color:tint});
    for(const side of [-1,1]){
      const post=new T.Mesh(new T.BoxGeometry(.13,2.7,.13),material);
      post.position.set(side*2,1.35,0); g.add(post);
    }
    const beam=new T.Mesh(new T.BoxGeometry(1,.13,.18),material);beam.position.y=2.7;g.add(beam);
    g.name=fork?'City race direction gate':'City race checkpoint gate';g.visible=false;
    this.world.add(g);return g;
  }
  private decorateForkGate(group:T.Group,label:string){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=144;
    const ctx=canvas.getContext('2d');if(!ctx)return;
    ctx.fillStyle='#122630';ctx.fillRect(0,0,512,144);
    ctx.strokeStyle='#fff';ctx.lineWidth=7;ctx.strokeRect(5,5,502,134);
    ctx.fillStyle='#ffdd73';ctx.textAlign='center';ctx.font='900 50px sans-serif';
    ctx.fillText('↑',256,58);
    ctx.fillStyle='#fff';ctx.font='800 34px sans-serif';ctx.fillText(label,256,112,485);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    texture.userData.ephemeral=true;
    const board=new T.Mesh(new T.PlaneGeometry(3.9,1.10),new T.MeshBasicMaterial({map:texture}));
    board.position.set(0,3.10,-.12);board.rotation.y=Math.PI;group.add(board);
  }
  private updateBranchGuide(me:Racer){
    const event=this.branchSprint;if(!event)return;
    const eligible=event.drivers[0].gates;
    const approaching=!event.drivers[0].timing.route&&Math.hypot(me.x-event.plan.fork.x,me.z-event.plan.fork.z)<155;
    const gates=eligible.length===2?[undefined,...eligible]:approaching?[eligible[0],...event.plan.targets]:[eligible[0]];
    for(let i=0;i<event.guide.length;i++){
      const guide=event.guide[i], gate=gates[i];
      guide.visible=!!gate&&Math.hypot(me.x-gate.x,me.z-gate.z)<150;
      if(guide.visible&&gate&&event.lastGate[i]!==gate){
        event.lastGate[i]=gate;
        guide.position.set(gate.x,surfaceHeight(this.track,gate.x,gate.z),gate.z);
        guide.rotation.y=Math.atan2(gate.dx,gate.dz);
        const [left,right,beam]=guide.children;
        left.position.x=-gate.halfWidth;right.position.x=gate.halfWidth;
        beam.scale.x=gate.halfWidth*2;
      }
    }
  }
  private updateSprintMarker(me:Racer){
    const sprint=this.openSprint;
    if(!sprint?.marker)return;
    const next=sprint.driver.timing.nextGate,gate=sprint.driver.gates[next],marker=sprint.marker;
    marker.visible=!!gate&&Math.hypot(me.x-gate.x,me.z-gate.z)<120;
    if(!marker.visible||!gate||sprint.markedGate===next)return;
    sprint.markedGate=next;
    marker.position.set(gate.x,surfaceHeight(this.track,gate.x,gate.z),gate.z);
    marker.rotation.y=Math.atan2(gate.dx,gate.dz);
    // A visual guide only: no collision object, modified road or camera.
    const [left,right,beam]=marker.children;
    left.position.x=-gate.halfWidth;right.position.x=gate.halfWidth;
    beam.scale.x=gate.halfWidth*2;
  }
  private sprintStatus(guide?:SprintGuide['cue']):OpenSprintStatus|undefined{
    if(this.branchSprint){
      const event=this.branchSprint,driver=event.drivers[0],t=driver.timing;
      const [target,...others]=driver.gates;
      const split=sprintSplit(event.plan,driver,guide);
      return {route:t.route,branched:true,branches:event.lines,...split,guide,
        current:t.nextGate,total:driver.total,target:target?{x:target.x,z:target.z}:null,
        targetAlternates:others.map(g=>({x:g.x,z:g.z}))};
    }
    if(!this.openSprint)return;
    const {route,driver}=this.openSprint;
    const current=driver.timing.nextGate,gate=driver.gates[current];
    return {route,current,total:driver.gates.length,target:gate?{x:gate.x,z:gate.z}:null};
  }
  private roadWeather:RaceWeather=raceWeatherFromSearch(typeof location==='undefined'?'':location.search);
  private wetRoad?:ReturnType<typeof attachRaceRainRoad>;
  /** Select the visual weather for the next eligible local race. */
  setRoadWeather(weather:RaceWeather){this.roadWeather=weather==='rain'?'rain':'dry';}
  private nightBoulevard = false;
  private nightShowdown?:ReturnType<typeof createNightShowdown>;
  private nightShowdownCues?:T.InstancedMesh;
  private createWorld(track: Track, cupTheme?: string) {
    const nightLighting = this.nightBoulevard || cupTheme === 'Night';
    const weather = cupTheme ? (cupTheme === 'Rain' ? 'rain' : 'dry') : this.roadWeather;
    this.startGate=undefined;
    this.wetRoad=undefined;
    this.combatEffects?.dispose();this.combatEffects=null;
    this.actionWorld?.dispose();this.actionWorld=null;
    this.clearGhost();
    for (const v of this.visuals.values()) {
      this.world.remove(v);
      this.release(v, false);
    }
    this.visuals.clear();
    this.raceGuest?.dispose();
    this.raceGuest = undefined;
    // A rematch on the same layout can keep its streamed city and shaders.
    // Detach before releasing race-owned objects. All live karts, weather,
    // pickups, tyre marks and timing still get a fresh start.
    this.scenery=detachRaceScenery(this.scenery,track,!!this.freeDriving,nightLighting);
    this.itemEffects?.dispose();this.itemEffects=null;
    this.effects?.dispose();
    this.effects = null;
    this.motionTime = 0;
    this.setShadowExtent(24);
    this.cityAt = this.skidAt = 0;
    this.release(this.world, true);
    this.world.clear();
    this.jobGuide=null;
    const lampSites=this.freeDriving?[]:raceLampSites(track,buildingClearance,waterClearance);
    const m = new T.Object3D();
    if(!this.freeDriving){
    const geo = createRaceSurfaceGeometry(track);
    if(!track.terrainMode)refineSurface(geo,8);
    const surface = new T.Mesh(geo, new T.MeshStandardMaterial({color:surfaceColor(track),map:this.roadMaps[0],normalMap:this.roadMaps[1],roughnessMap:this.roadMaps[2],roughness:URBAN_ASPHALT.roughness,metalness:URBAN_ASPHALT.metalness,normalScale:new T.Vector2().setScalar(URBAN_ASPHALT.normalStrength)}));
    surface.name = 'Rounded closed-event race surface'; surface.receiveShadow = true;
    if(useRainRoad(weather,{network:this.network,freeDriving:!!this.freeDriving,surface:track.surface}))
      this.wetRoad=attachRaceRainRoad(surface.material);
    applyRaceAsphalt(track,surface.material);
    this.world.add(surface);
    this.world.add(createRacingRoadside(track,nightLighting));
    // TiranaCityScene already renders the city's mapped and bridge railings.
    // Keep the city layout instead of adding unverified rails at every race edge.
    this.world.add(createKerbLayer(track),createCornerWarningLayer(track,nightLighting));
    this.startGate=new RaceStartGate(track,this.renderer.capabilities.getMaxAnisotropy());
    this.world.add(this.startGate.group);
    }
    if(!this.openSprint&&!this.branchSprint)this.world.add(createBoostPadLayer(track),createRoadBumpLayer(track),createJumpRampLayer(track));
    this.scenery ??= new TiranaScenery(track,!!this.freeDriving,nightLighting);
    this.world.add(this.scenery.group);
    this.itemEffects = new RaceItemEffects(group=>new LudoImpactVisuals(group,3));this.world.add(this.itemEffects.group);
    this.effects = new RaceEffects(this.camera,this.reducedMotion);
    this.world.add(this.effects.group);
    this.contacts = new KartGround(nightLighting?'night':this.wetRoad?'rain':'dry');
    if(this.contacts.brakeSpill)this.world.add(this.contacts.brakeSpill);
    this.world.add(this.contacts.shade,this.contacts.rubber);
    if(lampSites.length){
    const posts = new T.InstancedMesh(
        new T.BoxGeometry(0.13, 6, 0.13),
        new T.MeshStandardMaterial({ color: '#444f52', metalness: 0.6 }),
        lampSites.length
      ),
      lamps = new T.InstancedMesh(
        new T.BoxGeometry(2.6, 0.12, 0.5),
        new T.MeshBasicMaterial({ color: nightLighting ? NIGHT_BOULEVARD_LIGHT.fixture : '#e5f5ec' }),
        lampSites.length
      );
    for (let i=0;i<lampSites.length;i++) {
      const p=lampSites[i];
      m.position.set(p.x,3+surfaceHeight(track,p.x,p.z),p.z);
      m.rotation.set(0, p.yaw, 0);
      m.updateMatrix();
      posts.setMatrixAt(i, m.matrix);
      m.position.y += 3;
      m.updateMatrix();
      lamps.setMatrixAt(i, m.matrix);
    }
    this.world.add(posts, lamps);
    }
    const light=urbanDaylight(CLEAR_URBAN_DAY);
    this.renderer.toneMappingExposure=light.exposure;this.scene.environmentIntensity=light.environment;
    this.skyFill.color.set(URBAN_DAY_COLORS.skyFill);this.skyFill.groundColor.set(URBAN_DAY_COLORS.ground);this.skyFill.intensity=light.skyFill;
    this.shadow.color.set(URBAN_DAY_COLORS.sun);this.shadow.intensity=light.direct;
    this.scene.background = new T.Color(track.sky ?? '#adc8d2');
    this.scene.fog = new T.FogExp2('#c5d2cc', .0017);
    if (nightLighting) {
      const n=NIGHT_BOULEVARD_LIGHT;
      this.renderer.toneMappingExposure=n.exposure;this.scene.environmentIntensity=n.environment;
      this.skyFill.color.set(n.fill);this.skyFill.groundColor.set(n.ground);this.skyFill.intensity=n.fillIntensity;
      this.shadow.color.set(n.sun);this.shadow.intensity=n.direct;
      this.scene.background=new T.Color(n.sky);this.scene.fog=new T.FogExp2(n.fog,.0018);
      if(lampSites.length)this.world.add(createNightBoulevardLayer(track,lampSites));
      const route=this.nightBoulevard && planNightShowdown(track);
      if(route){
        this.nightShowdown=createNightShowdown(route);
        this.nightShowdownCues=createNightShowdownCues(track,route);
        this.world.add(this.nightShowdownCues);
      }
    }
    if(this.wetRoad&&!nightLighting){
      this.skyFill.intensity*=1.15;this.shadow.intensity*=.57;
      this.scene.background=new T.Color(this.wetRoad.phase.tint);
      this.scene.fog=new T.FogExp2(this.wetRoad.phase.fog,.0019);
    }
    this.raceSky??=new RaceSky();
    this.raceSky.enter(this.scene,this.renderer,nightLighting?'night':this.wetRoad?'rain':'dry');
    this.camera.far = 2800;
    this.garage.visible = false;
    this.garage.removeFromParent();
    this.scene.add(this.world);
    this.world.visible = true;
    this.resetPresentation();
  }
  private animateKart(v: T.Group, r: Racer, dt: number, now: number, field:readonly Racer[]=this.racers) {
    const rig = this.rigs.get(v);
    if (!rig) return;
    const smooth = 1 - Math.exp(-dt * 10);
    const staging=this.state==='countdown'&&!this.practice&&r.id===this.me;
    rig.motion.gridLoad=staging ? this.gridLaunch?.throttle??0 : 0;
    rig.motion.update(r,dt,rig.wheelRadius,this.reducedMotion,rig.axles);
    rig.platform.position.y=rig.motion.lift;
    rig.platform.rotation.set(rig.motion.deckPitch,0,rig.motion.tumble);
    const steer = rig.motion.steering;
    rig.exhaust?.update(r,dt,this.motionTime,this.reducedMotion,
      this.quality==='performance' || r.id!==this.me);
    rig.spin = rig.motion.wheelSpin;
    for (const {wheel,index,rest,inverseScale,blur} of rig.rolling) {
      wheel.rotation.x = index < 0 ? rig.spin : rig.motion.wheelAngles[index];
      if(blur&&index>=0)blur.value=rig.motion.tyreBlur(index);
      if(index>=0)wheel.position.y=rest+rig.motion.wheelTravel[index]*inverseScale;
    }
    for (const front of rig.front)
      front.rotation.y = front.name.endsWith('fl') ? rig.motion.leftSteer : rig.motion.rightSteer;
    if (rig.steeringWheel) rig.steeringWheel.rotation.z = steer * STEERING_WHEEL_ANGLE;
    for(const pedal of rig.pedals)pedal.rotation.x=(pedal.name==='pedal_brake'?rig.motion.brake:rig.motion.throttle)*.23;
    const driver =
      this.cameraMode === 'driver' && !this.rearView &&
      r.id === this.me &&
      this.state !== 'garage';
    rig.cockpit?.update(driver,steer,r.speed);
    if(rig.driver)rig.driver.root.visible=!(r.id===this.me&&this.actionCareer?.mode==='onfoot');
    if (rig.aero) rig.aero.rotation.x += ((r.braking ? .35 : r.turbo > 0 ? -.12 : 0) - rig.aero.rotation.x) * smooth;
    for (const light of rig.lights) light.emissiveIntensity = light.name === 'brake_light' ? (r.braking ? 4 : .3) : .8 + (r.throttle || 0) * 1.5 + (r.turbo > 0 ? 2 : 0);
    rig.driverParts.forEach((part) => (part.visible = !driver));
    if ((r.impactId || 0) > rig.lastImpact) {
      rig.lastImpact = r.impactId;
      rig.crashAge = 0;
      rig.kickSize = T.MathUtils.clamp(r.impact || 0,0,1);
      rig.kickPitch =
        (Math.sin(r.yaw) * r.impactNx + Math.cos(r.yaw) * r.impactNz) *
        rig.kickSize *
        .22;
      rig.kickRoll =
        (Math.cos(r.yaw) * r.impactNx - Math.sin(r.yaw) * r.impactNz) *
        rig.kickSize *
        .24;
      this.effects?.crash(r);
    }
    rig.crashAge += dt;
    const spring = this.reducedMotion ? 0 : chassisImpactPose(rig.crashAge);
    const compression = this.reducedMotion ? 0 : chassisImpactTravel(rig.crashAge);
    rig.body.rotation.z =
      rig.bodyRotation.z +
      rig.motion.roll +
      spring * rig.kickRoll;
    rig.body.rotation.x =
      rig.bodyRotation.x +
      rig.motion.pitch +
      spring * rig.kickPitch;
    rig.body.position.copy(rig.bodyPosition);
    rig.body.position.y +=
      compression * rig.kickSize + rig.motion.height * rig.inverseBodyScale;
    rig.body.position.x += spring * rig.kickRoll * .4;
    rig.body.position.z += spring * rig.kickPitch * .36;
    rig.driver?.update(r, this.motionTime, driver, this.reducedMotion, rig.motion, this.reducedMotion?0:passingSide(r,field));
    const nose=rig.nose;
    if(nose){nose.rotation.y=(r.damageSide||0)*.0008;nose.scale.z=1-Math.min(.05,(r.damageFront||0)*.001);}

  }

  private addRacers() {
    for (const r of this.racers) {
      if (r.id === this.me) this.requestDetail(r.kartId || this.kartId);
      const v = this.cloneKart(
        r.slot,
        r.id !== this.me,
        r.kartId ||
          (r.id === this.me ? this.kartId : defaultKartForSlot(r.slot).id)
      );
      v.traverse((o) => {
        if (o instanceof T.Mesh && (o.material as T.Material).name === 'paint')
          (o.material as T.MeshStandardMaterial).color.set(
            r.id === this.me ? this.color : r.color
          );
      });
      v.position.set(r.x, 0.13+(r.groundY||0)+(r.jumpHeight||0), r.z);
      v.rotation.y = r.yaw;
      this.world.add(v);
      this.visuals.set(r.id, v);
    }
    // Upgrade just the closest grid rival. Keep the standard helmet driver
    // until the selected skin is proven and fitted on this very grid.
    if (this.network || this.quality === 'performance' || this.presentation?.battery) return;
    const player = this.racers.find(r => r.id === this.me);
    if (!player) return;
    const rival = this.racers.filter(r => r.id !== this.me).sort((a,b) =>
      Math.hypot(a.x-player.x,a.z-player.z) - Math.hypot(b.x-player.x,b.z-player.z))[0];
    if (!rival) return;
    const gridKart = this.visuals.get(rival.id);
    if (!gridKart || !(this.rigs.get(gridKart)?.driver instanceof KartDriver)) return;
    const guest = this.raceGuest = loadLocalRivals('kartroyale', [rival.id]);
    if (!guest) return;
    void guest.ready.then(() => {
      if (this.disposed || this.raceGuest !== guest || this.network ||
          this.quality === 'performance' || this.presentation.battery) {
        guest.dispose();
        return;
      }
      const next = guest.take(rival.id);
      const visual = this.visuals.get(rival.id);
      const rig = visual && this.rigs.get(visual);
      if (!next || !visual || !rig || !(rig.driver instanceof KartDriver)) {
        guest.dispose();
        return;
      }
      const previous = rig.driver.root;
      const driver = new TuriKartDriver(next.root, rival.color, visual.userData.kartId === 'oopi');
      // Pose before changing the live column. A bad skin leaves the grid
      // driver and steering assembly exactly as the local race created them.
      try {
        driver.update(rival, this.motionTime, false, this.reducedMotion);
        driver.mount(rig.body, rig.steeringWheel);
      } catch (error) {
        driver.root.removeFromParent();
        this.release(driver.root, false);
        throw error;
      }
      rig.driver = driver;
      previous.removeFromParent();
      this.release(previous, false);
    }).catch(() => {
      guest.dispose();
    });
  }
  startLocal(id: string, _difficulty: string, freeRoam=false, timeTrial=false, careerLoadout?: {driver?:string;ammo?:string;shield?:string}, captainDuel=false, battleCareerMission?: Result['battleCareerMission'], nightBoulevard=false) {
    this.streetDriver = careerLoadout?.driver === "helmet";
    this.streetSupplies = careerLoadout ? careerSupplies(careerLoadout) : null;
    this.resetActionModes();
    this.nightBoulevard=isNightBoulevard(id,nightBoulevard,freeRoam||timeTrial||!!careerLoadout||captainDuel||!!battleCareerMission);
    this.timeTrial=timeTrial&&!freeRoam;
    this.captainDuel=captainDuel&&!freeRoam&&!this.timeTrial&&!careerLoadout;
    this.battleCareerMission=!freeRoam&&!this.timeTrial&&!careerLoadout&&!this.captainDuel
      && (firstBattleEvent(battleCareerMission,id)||secondBattleEvent(battleCareerMission,id)) ? battleCareerMission : undefined;
    this.ghostRecorder=null;
    this.cityJob=null;
    this.track = freeRoam?{...makeTrack(id),terrainMode:'regional'}:careerLoadout?makeCareerCourse(id):makeTrack(id);
    this.battleDriftMeter=this.battleCareerMission===DRIFT_BATTLE_MISSION_ID?createBattleDriftMeter(this.track):undefined;
    this.freeDriving=freeRoam?freeRoamWorld():null;
    this.prepareLocalGrid(freeRoam);
  }
  get inRocketRush(){return this.rush;}
  startRocketRush(id:string) {
    this.resetActionModes();
    this.freeDriving=null;
    this.streetDriver=this.timeTrial=this.captainDuel=false;
    this.streetSupplies=this.cityJob=null;
    this.battleCareerMission=this.battleDriftMeter=undefined;
    this.track=makeTrack(id);
    this.rush=true;
    this.prepareLocalGrid(false);
    equipRush(this.racers);
  }
  // Latch quick phone taps independently. Both can arrive between physics ticks.
  queueRushTap(action:'shield'|'useItem'|'shootBack') {
    if(!this.rush || this.paused || this.state!=='racing' || this.network)return;
    if(action==='shield')this.rushShield=true;
    else this.rushShot??=action; // First tap wins when two fingers share a physics frame.
  }
  startTiranaCup(rounds: Round[]) {
    const stage = CUP_STAGES[rounds.length];
    if (!stage) throw new Error('Cup already complete');
    const track = makeCupTrack(stage.id);
    this.resetActionModes();
    this.freeDriving = null;
    this.streetDriver = this.timeTrial = this.captainDuel = false;
    this.streetSupplies = this.ghostRecorder = this.cityJob = null;
    this.battleCareerMission = this.battleDriftMeter = undefined;
    this.track = track;
    this.prepareLocalGrid(false, rounds);
    this.enableGridLaunch();
    if (stage.theme === 'Rain') this.enableRivalRun();
    this.followCircuitPace();
  }
  private prepareLocalGrid(freeRoam: boolean, rounds?: Round[]) {
    const grid = rounds && cupGrid(rounds);
    this.me = 'you';
    this.network = false;
    this.authoritativeResults = null;
    this.time = 0;
    this.countdown = freeRoam?0:3;
    this.accumulator = 0;
    this.paused = false;
    this.racers = this.captainDuel ? createCaptainGrid(this.track,this.kartId) : Array.from({ length: freeRoam||this.timeTrial?1:6 }, (_, i) =>
      createRacer(
        this.track,
        CUP_GRID[i],
        CUP_NAMES[i],
        // Start at the back for a clear first shot. Keep the player at index 0.
        grid ? grid.indexOf(CUP_GRID[i]) : this.rush ? (i+5)%6 : i,
        i > 0
      )
    );
    // Grid order changes after each stage. Preserve each driver's kart and
    // colour across the series independently of where they start.
    if (grid || this.rush) this.racers.forEach((r, i) => {
      if (i) {
        equipKart(r, defaultKartForSlot(i).id);
        r.color = COLORS[i];
      }
    });
    this.racers[0].color = this.color;
    equipKart(this.racers[0], this.kartId);
    if(freeRoam){
      const p=this.track.points[0],r=this.racers[0];
      r.x=p.x;r.z=p.z;r.yaw=r.velocityYaw=p.yaw;r.index=0;
      r.groundY=surfaceHeight(this.track,p.x,p.z);r.jumpY=r.groundY;
      r.roamRecovery={x:p.x,z:p.z,yaw:p.yaw};
    }
    this.createWorld(this.track, rounds && CUP_STAGES[rounds.length].theme);
    this.addRacers();
    if(this.timeTrial)this.installGhost(ghostKey(this.track,this.kartId));
    this.state = freeRoam?'racing':'countdown';
    this.clearInput();
    this.snapCamera();
  }
  startOpenSprint(route:OpenSprintId,course:OpenCourse){
    const choice=openSprintChoice(route);
    if(!choice)throw new Error('Unknown city sprint route.');
    const collisions=freeRoamWorld();
    const driver=createOpenSprintDriver(course,collisions,{
      id:'you',name:'You',terrainMode:'regional'
    });
    let distance=0;
    const samples=course.path.map((edge:{length:number})=>{
      const point=driver.sampler.sample(distance);distance+=edge.length;return point;
    });
    samples.push(driver.sampler.sample(driver.sampler.length));
    this.resetActionModes();
    this.battleCareerMission=undefined;this.battleDriftMeter=undefined;this.captainDuel=false;
    this.timeTrial=false;this.ghostRecorder=null;this.cityJob=null;
    this.streetDriver=false;this.streetSupplies=null;
    this.openSprint={route,driver};
    this.freeDriving=collisions;
    const appearance=makeTrack();
    this.track={...appearance,id:'ali-demi-astir-'+route,name:'Ali Demi → Astir',
      points:samples,width:course.minWidth,length:driver.sampler.length,terrainMode:'regional'};
    const r=driver.racer;
    r.color=this.color;equipKart(r,this.kartId);
    r.groundY=surfaceHeight(this.track,r.x,r.z);r.jumpY=r.groundY;
    this.racers=[r];this.me=r.id;this.network=false;this.authoritativeResults=null;
    this.time=0;this.countdown=3;this.accumulator=0;this.paused=false;
    this.createWorld(this.track);this.addRacers();
    const marker=new T.Group();
    const material=new T.MeshBasicMaterial({color:0xffd564});
    const post=new T.BoxGeometry(.12,2.4,.12);
    const span=new T.BoxGeometry(1,.12,.12);
    for(let i=0;i<2;i++){
      const mesh=new T.Mesh(post,material);mesh.position.y=1.2;marker.add(mesh);
    }
    const beam=new T.Mesh(span,material);beam.position.y=2.4;marker.add(beam);
    marker.name='Next solo sprint checkpoint';marker.visible=false;
    this.world.add(marker);this.openSprint.marker=marker;
    this.state='countdown';this.clearInput();this.snapCamera();
  }
  private branchCache?:{routes:Parameters<typeof planCityBranchSprint>[0];plan:BranchPlan;collisions:DrivingWorld};
  startBranchSprint(routes:Parameters<typeof planCityBranchSprint>[0]){
    if(this.branchCache?.routes!==routes){
      const plan=planCityBranchSprint(routes);
      if(!plan)throw new Error('Both mapped city branches are required.');
      const data=drivingWorldData();
      const collisions=createDrivingWorld({...data,roads:cityBranchCollisionRoads(plan,data.roads)});
      this.branchCache={routes,plan,collisions};
    }
    const {plan,collisions}=this.branchCache;
    const drivers=Array.from({length:6},(_,slot)=>{
      const profile=slot?citySprintRivalProfile(slot):undefined;
      return createCityBranchDriver(plan,collisions,{id:slot?'city-rival-'+slot:'you',name:profile?.name??'You',slot,terrainMode:'regional'});
    });
    const rivals=drivers.slice(1).map((_,i)=>{
      const slot=i+1,profile=citySprintRivalProfile(slot);
      return createCitySprintRivalPolicy(plan.courses[profile.route],slot);
    });
    const line=(route:OpenSprintId)=>{
      const sampler=plan.samplers[route];
      let distance=0;
      const points=plan.courses[route].path.map(edge=>{
        const point=sampler.sample(distance);distance+=edge.length;return point;
      });
      points.push(sampler.sample(sampler.length));return points;
    };
    const direct=line('direct'),alternate=line('alternate');
    this.resetActionModes();
    this.battleCareerMission=undefined;this.battleDriftMeter=undefined;this.captainDuel=false;
    this.timeTrial=false;this.ghostRecorder=null;this.cityJob=null;
    this.streetDriver=false;this.streetSupplies=null;
    this.branchSprint={plan,drivers,rivals,guide:[],lastGate:[],lines:[direct,alternate]};
    this.freeDriving=collisions;
    this.track={...makeTrack(),id:'ali-demi-astir-branch',name:'Ali Demi → Astir',points:direct,
      width:plan.courses.direct.minWidth,length:plan.samplers.direct.length,terrainMode:'regional'};
    this.racers=drivers.map((driver,slot)=>{
      const r=driver.racer;
      r.color=slot===0?this.color:COLORS[slot%COLORS.length];
      r.ai=slot>0;
      equipKart(r,slot===0?this.kartId:defaultKartForSlot(slot).id);
      r.groundY=surfaceHeight(this.track,r.x,r.z);r.jumpY=r.groundY;
      return r;
    });
    this.me=this.racers[0].id;this.network=false;this.authoritativeResults=null;
    this.time=0;this.countdown=3;this.accumulator=0;this.paused=false;
    this.createWorld(this.track);this.addRacers();
    const guides=[this.createBranchGuide(0xffd564),this.createBranchGuide(0x8aebf5,true),this.createBranchGuide(0xffc56f,true)];
    this.decorateForkGate(guides[1],cityBranchRouteLabel('direct'));
    this.decorateForkGate(guides[2],cityBranchRouteLabel('alternate'));
    this.branchSprint.guide=guides;
    this.state='countdown';this.clearInput();this.snapCamera();
  }
  startNightBoulevard(difficulty:string){
    this.startLocal(NIGHT_BOULEVARD_ID,difficulty,false,false,undefined,false,undefined,true);
  }
  startFirstBattleCareer(difficulty:string){
    this.startLocal(FIRST_BATTLE_COURSE_ID,difficulty,false,false,undefined,false,FIRST_BATTLE_MISSION_ID);
  }
  startDriftBattleCareer(difficulty:string){
    this.startLocal(FIRST_BATTLE_COURSE_ID,difficulty,false,false,undefined,false,DRIFT_BATTLE_MISSION_ID);
  }
  startCaptainDuel(id:string,difficulty:string){
    this.startLocal(id,difficulty,false,false,undefined,true);
  }
  startStreetCareer(id:string,difficulty:string,loadout:{driver?:string;ammo?:string;shield?:string}){
    this.startLocal(id,difficulty,false,false,loadout);
  }
  equipStreetSupply(kind:"rocket"|"shield"){
    if(this.network||this.state!=="racing"||this.paused)return false;
    return equipCareerSupply(this.streetSupplies,this.racers.find(r=>r.id===this.me),kind);
  }
  startCityJob(id:string,trackId:string){
    const job=createCityJob(id,makeTrack(trackId));
    this.startLocal(trackId,LOCAL_RACING_DIFFICULTY,true);
    this.cityJob=job;this.jobGuide=new CityJobGuide();this.world.add(this.jobGuide.group);
  }
  startCombatRace(trackId:string,difficulty:string){
    this.startLocal(trackId,difficulty);
    this.combat=createRaceCombat(this.track,this.racers,this.me);
    this.combatEffects=new RaceCombatEffects();
    this.world.add(this.combatEffects.group);
  }
  startActionCareer(id:string,trackId:string){
    if(!this.driverModels[0])throw new Error('Turi could not load. Reload before starting a mission.');
    this.startLocal(trackId,LOCAL_RACING_DIFFICULTY,true);
    try{
      const player=this.racers.find(r=>r.id===this.me)!;
      this.actionCareer=createActionCareer(id,this.track,player,this.freeDriving!);
      this.actionWorld=new ActionCareerWorld(this.driverModels[0]);
      this.world.add(this.actionWorld.group);
      this.snapCamera();
    }catch(error){this.showGarage();throw error;}
  }
  private drivingLine?:DrivingLineLayer;
  private lineMode:LineMode='off';
  setDrivingLine(mode:LineMode){
    // Career uses the same arrows without updating VS AI pace or highlights.
    const career=this.streetSupplies&&!this.network&&!this.freeDriving&&!this.combat&&!this.practice;
    const sprint=this.branchSprint&&!this.network&&!this.localReplay;
    if((!career&&!sprint&&(!this.circuitPace||!this.canRecordLocalHighlights()))||
      (this.state!=='countdown'&&this.state!=='racing'))return;
    this.lineMode=mode;
    if(mode==='off')this.releaseDrivingLine();
    else if(!this.drivingLine){
      this.drivingLine=new DrivingLineLayer(this.track);
      this.world.add(this.drivingLine.mesh);
    }
  }
  private releaseDrivingLine(){
    this.drivingLine?.dispose();
    this.drivingLine=undefined;
    this.lineMode='off';
  }
  private corners?:ReturnType<typeof createCornerStreak>;
  private get circuitDrive(){
    return !!this.corners && this.track.lapLimit!==1 && !this.network && !this.rivalRun;
  }
  private circuitPace?:ReturnType<typeof createCircuitPace>;
  followCircuitPace(entry?:RecordEntry){
    if(this.state==='countdown'&&this.canRecordLocalHighlights()&&!this.branchSprint&&!this.openSprint){
      this.circuitPace=createCircuitPace(this.track,entry);
      if(!this.rivalRun)this.corners=createCornerStreak(this.track,this.track.lapLimit!==1);
    }
  }
  enableLapGhost(){
    // Only the normal six-kart local start passes through followCircuitPace.
    if(this.state!=='countdown'||!this.circuitPace||this.ghostRecorder||!this.canRecordLocalHighlights())return;
    this.installGhost(raceGhostKey(this.track,this.kartId,!!this.wetRoad));
  }
  enableCareerGhost(){
    if(this.state!=='countdown'||this.ghostRecorder||!this.streetSupplies||this.network||
       this.timeTrial||this.freeDriving||this.combat||this.actionCareer||this.practice)return;
    this.installGhost(careerGhostKey(this.track,this.kartId),true);
  }
  private installGhost(key:string,career=false){
    let storage:Storage|undefined;
    try { storage=window.localStorage; } catch {}
    // Only Career's verified finish callback may persist its new record.
    const prior=career?readCareerGhost(storage,key):null;
    this.ghostRecorder=career
      ? new GhostRecorder(undefined,key,prior?{ghost:prior,saved:true}:undefined,true)
      : new GhostRecorder(storage,key,this.ghostMemory.get(key),!this.timeTrial);
    // One render-only low-detail clone. It never enters racers, physics or standings.
    const visual=this.cloneKart(0,true,this.kartId);
    visual.name='Personal best ghost · non-colliding';
    const material=new T.MeshBasicMaterial({color:'#76e7ff',transparent:true,opacity:.22,depthWrite:false});
    const originals=new Set<T.Material>();
    visual.traverse(o=>{
      if(!(o instanceof T.Mesh))return;
      for(const m of Array.isArray(o.material)?o.material:[o.material])originals.add(m);
      o.material=material;o.castShadow=false;o.receiveShadow=false;
    });
    originals.forEach(m=>m.dispose());
    visual.visible=false;
    this.ghostVisual=visual;this.ghostMaterial=material;
    this.world.add(visual);
  }
  private clearGhost(){
    if(this.ghostVisual){
      this.world.remove(this.ghostVisual);
      this.release(this.ghostVisual,false);
      this.ghostVisual=null;this.ghostMaterial=undefined;
    }
    this.ghostRecorder=null;
  }
  enableGridLaunch(){
    if(this.state==='countdown'&&!this.network&&!this.practice&&!this.freeDriving&&!this.timeTrial&&!this.streetSupplies&&
      !this.captainDuel&&!this.battleCareerMission&&!this.nightBoulevard&&!this.combat&&!this.actionCareer&&!this.openSprint&&!this.branchSprint){
      this.gridLaunch=createGridLaunch();
      this.gridLaunchApplied=undefined;
    }
  }
  enableRivalRun(){
    if(this.state!=='countdown'||this.network||this.practice||this.freeDriving||this.timeTrial||this.streetSupplies||
      this.captainDuel||this.battleCareerMission||this.nightBoulevard||this.combat||this.actionCareer||this.openSprint||this.branchSprint)return;
    this.rivalRun=createRivalRun(this.track.length);
  }
  private resetActionModes(){
    this.rush=false;this.clearRushTaps();
    this.rivalRun=undefined;
    this.gridLaunch=undefined;this.gridLaunchApplied=undefined;
    this.releaseDrivingLine();
    this.rearView=false;
    if(this.practice){
      this.releasePracticeGuide(this.practice.guide);
      this.practice=undefined;
    }
    this.clearGhost();
    this.circuitPace=undefined;
    this.corners=undefined;
    this.openSprint=undefined;this.branchSprint=undefined;this.localReplay=undefined;this.localHighlights=createLocalRaceHighlights();
    this.nightBoulevard=false;this.nightShowdown=undefined;this.nightShowdownCues=undefined;
    this.combatEffects?.dispose();this.combatEffects=null;this.combat=null;
    this.actionWorld?.dispose();this.actionWorld=null;this.actionCareer=null;
  }
  networkState(next: ServerRace, id: string) {
    if (!next.racers.length) return;
    // Migrated track IDs must not rebuild the world and clear held inputs on every snapshot.
    const trackId = normalizeTrack(next.trackId);
    const fresh =
      !this.network ||
      this.me !== id ||
      this.track.id !== trackId ||
      this.state === 'garage' ||
      (this.state === 'finished' && next.status === 'countdown');
    if (fresh) this.resetActionModes();
    this.captainDuel = false;
    this.battleCareerMission = undefined;
    this.battleDriftMeter = undefined;
    this.timeTrial = next.raceFormat === 'trial';
    this.ghostRecorder = null;
    this.cityJob = null;
    this.network = true;
    this.freeDriving = null;
    this.me = id;
    this.time = next.elapsed;
    this.countdown = Math.max(0, (next.startsAt - next.serverNow) / 1000);
    this.racers = next.racers.map((r) => ({ ...r }));
    this.authoritativeResults = next.results?.length
      ? next.results.map((r) => ({ ...r }))
      : null;
    if (fresh) {
      this.track = makeTrack(trackId);
      this.createWorld(this.track);
      this.addRacers();
      this.accumulator = 0;
      this.clearInput();
      this.snapCamera();
    }
    // A shared snapshot contains every weapon. Select this viewer's weapon
    // without mutating the transport payload or running combat prediction.
    if (next.raceFormat === 'combat' && next.combat?.weapons[id]) {
      this.combat = structuredClone(next.combat);
      this.combat.playerId = id;
      this.combat.player = this.combat.weapons[id];
      if (!this.combatEffects) {
        this.combatEffects = new RaceCombatEffects();
        this.world.add(this.combatEffects.group);
      }
    } else if (this.combat) {
      this.combatEffects?.dispose();
      this.combatEffects = null;
      this.combat = null;
      this.combatReloadPulse = false;
      this.combatEmpPulse = false;
    }
    if (next.status === 'finished' && this.state !== 'finished') {
      this.state = 'finished';
      this.clearInput();
      this.finish();
    } else if (next.status !== 'finished') this.state = next.status;
  }
  /** Input packets and local prediction consume short taps independently. */
  networkInput(): Input & CombatInput {
    const input = { ...this.input, reload: false, pulse: false };
    if (this.sendRecovery && !this.paused && this.state==='racing') input.recover=true;
    this.sendRecovery=false;
    if (!this.paused && this.state === 'racing' && this.combat) {
      input.reload = this.combatInput.reload || this.combatReloadPulse;
      input.pulse = this.combatEmpPulse;
    }
    this.combatReloadPulse = false;
    this.combatEmpPulse = false;
    return input;
  }
  // Leave the finished race and its recorder intact. Practice uses a new
  // driver in the same 3D world, without remounting the city or the HUD.
  private practice?:{
    run:SectorPractice;guide:T.Group;grid:Racer[];raceTime:number;
    done:(status:SectorStatus)=>void;
  };
  startSectorPractice(entry:RecordedLap,sector:number,done:(status:SectorStatus)=>void){
    if(this.network||this.localReplay||this.timeTrial||!this.ghostRecorder?.review?.includes(entry)||
      (this.state!=='finished'&&!(this.practice&&this.paused)))return false;
    const grid=this.practice?.grid??this.racers;
    const player=grid.find(r=>r.id===this.me);
    if(!player)return false;
    const run=createSectorPractice(this.track,entry,sector,player);
    if(!run)return false;
    this.releaseDrivingLine();
    const guide=createSectorGuide(this.track,run);
    const raceTime=this.practice?.raceTime??this.time;
    if(this.practice)this.releasePracticeGuide(this.practice.guide);
    this.practice={run,guide,grid,raceTime,done};
    this.world.add(guide);
    this.racers=[run.racer];
    this.time=0;this.accumulator=0;this.countdown=2;
    this.state='countdown';this.paused=false;
    this.resetPracticeView();
    return true;
  }
  private releasePracticeGuide(guide:T.Group){
    guide.removeFromParent();
    this.release(guide,true);
  }
  endSectorPractice(){
    if(!this.practice)return;
    const {guide,grid,raceTime}=this.practice;
    this.releasePracticeGuide(guide);
    this.practice=undefined;
    this.racers=grid;this.time=raceTime;this.countdown=0;this.accumulator=0;
    this.state='finished';this.paused=false;
    this.resetPracticeView();
  }
  // Retrying a sector reuses the same visuals. Reset the previous driver's
  // pose and control smoothing without rebuilding its skeleton or the city.
  private resetDriver(v:T.Group,r:Racer){
    const rig=this.rigs?.get(v);
    if(!rig)return;
    rig.driver?.movement.reset();
    rig.motion=new KartMotion();
    rig.motion.steering=r.steering||0;
    rig.motion.brake=r.braking?1:0;
    rig.motion.throttle=r.throttle||0;
    rig.crashAge=1;rig.lastImpact=r.impactId||0;
    rig.kickSize=rig.kickPitch=rig.kickRoll=0;
  }
  private resetPracticeView(){
    this.clearInput();this.effects?.clear();
    this.cityAt=0;
    if(this.ghostVisual)this.ghostVisual.visible=false;
    for(const [id,v] of this.visuals){
      const racer=this.racers.find(r=>r.id===id);
      v.visible=!!racer&&!racer.disconnected;
      if(!racer)continue;
      this.resetDriver(v,racer);
      v.position.set(racer.x,.13+(racer.groundY||0)+(racer.jumpHeight||0),racer.z);
      v.rotation.y=racer.yaw;v.updateMatrixWorld(true);
    }
    this.snapCamera();
  }
  private localHighlights=createLocalRaceHighlights();
  private localReplay?:{clip:ReplayClip;offset:number;done:()=>void};
  private canRecordLocalHighlights(){
    return !this.rush&&!this.practice&&!this.network&&!this.timeTrial&&!this.captainDuel&&!this.combat&&!this.nightBoulevard&&!this.actionCareer&&
      !this.battleCareerMission&&!this.streetSupplies&&(!!this.branchSprint||!this.freeDriving);
  }
  playLocalReplay(clip:ReplayClip,done:()=>void){
    if(this.state!=='finished'||this.network||this.localReplay||this.practice)return false;
    const start=sampleLocalReplay(clip,0);
    if(!start)return false;
    this.localReplay={clip,offset:0,done};
    // Seed visible transforms and the current camera before playback; do not touch racer state.
    for(const pose of start.racers){
      const mesh=this.visuals.get(pose.id);if(!mesh)continue;
      const r=this.racers.find(candidate=>candidate.id===pose.id);
      if(r)this.resetDriver(mesh,{...r,...pose});
      mesh.position.set(pose.x,.13+pose.groundY+pose.jumpHeight,pose.z);mesh.rotation.y=pose.yaw;
    }
    const me=this.racers.find(r=>r.id===this.me),pose=start.racers.find(r=>r.id===this.me);
    if(me&&pose)this.snapCamera({...me,...pose});
    return true;
  }
  stopLocalReplay(){
    if(!this.localReplay)return;
    const {done}=this.localReplay;this.localReplay=undefined;this.rearView=false;
    for(const r of this.racers){const v=this.visuals.get(r.id);if(!v)continue;this.resetDriver(v,r);v.position.set(r.x,.13+(r.groundY||0)+(r.jumpHeight||0),r.z);v.rotation.y=r.yaw;}
    this.snapCamera();done();
  }
  private finish() {
    this.releaseDrivingLine();
    const localHighlights=this.canRecordLocalHighlights()?this.localHighlights.finish(this.time,this.racers,this.me,
      {mode:this.rivalRun||this.track.lapLimit===1?'exhibition':this.branchSprint?'branch':'circuit',route:this.branchSprint?.drivers[0].timing.route}):undefined;
    this.onFinish({
      rush:this.rush?rushStatus(this.racers.find(r=>r.id===this.me)):undefined,
      rivalRun:this.rivalRun?.report(this.racers.some(r=>r.id===this.me&&r.finished),
        standings(this.racers).findIndex(r=>r.id===this.me)+1),
      cleanGridLaunch:this.gridLaunchApplied,
      corners:this.corners?.report(),
      bestPace:this.circuitPace?.best,
      recordedLaps:!this.network && !this.timeTrial ? this.ghostRecorder?.review : undefined,
      localHighlights:localHighlights??undefined,
      openSprint:this.sprintStatus(),
      online:this.network,
      ...(this.nightBoulevard&&!this.network?{nightBoulevard:true}:{}),
      ...(this.battleCareerMission&&!this.network?{battleCareerMission:this.battleCareerMission}:{}),
      ...(this.captainDuel&&!this.network?{captainDuel:true}:{}),
      battleDriftPoints:this.battleDriftMeter?.points,
      timeTrial:this.timeTrial,personalBest:this.ghostRecorder?.best?.time,
      newBest:this.ghostRecorder?.improved,ghostSaved:this.ghostRecorder?.saved,
      lapGhost:!!this.ghostRecorder&&!this.timeTrial,
      cityJob:this.cityJob?{...this.cityJob}:undefined,
      combat:this.combat?structuredClone(this.combat):undefined,
      actionCareer:this.actionCareer?structuredClone(this.actionCareer):undefined,
      racers: this.authoritativeResults || (this.timeTrial && this.network ? trialStandings(this.racers) : standings(this.racers)),
      playerId: this.me,
      elapsed: this.time,
      trackId: this.track.id
    });
  }
  pause(p: boolean) {
    if (this.paused !== p) this.resetPresentation();
    this.paused = p;
    this.clearInput();
  }
  queueAction(key:'jump'|'interact'|'reload'){
    if(!this.paused&&this.state==='racing'&&this.actionCareer)this.actionPulses[key]=true;
  }
  queueCombatReload(){
    if(!this.paused&&this.state==='racing'&&this.combat)this.combatReloadPulse=true;
  }
  queueCombatPulse(){
    if(!this.paused&&this.state==='racing'&&this.combat)this.combatEmpPulse=true;
  }
  queueRecovery(){
    if(this.state!=='racing'||this.paused||this.actionCareer?.mode==='onfoot')return;
    const me=this.racers.find(r=>r.id===this.me);
    if(!me||me.retired||me.finished||me.waterRecovery||recoveryWait(me,this.time)>0)return;
    this.localRecovery=true;
    this.sendRecovery=this.network;
  }
  private clearRushTaps() {
    this.rushShot=undefined;
    this.rushShield=false;
  }
  clearInput() {
    if(this.gridLaunchApplied===undefined)this.gridLaunch?.cancelHold();
    this.clearRushTaps();
    this.localRecovery=this.sendRecovery=false;
    Object.assign(this.input, neutral());
    this.combatInput.reload=false;
    this.combatReloadPulse=false;
    this.combatEmpPulse=false;
    Object.assign(this.actionInput,{moveX:0,moveZ:0,turn:0,sprint:false,fire:false,jump:false,interact:false,reload:false});
    Object.assign(this.actionPulses,{jump:false,interact:false,reload:false});
  }
  private snapCamera(replayPose?:Racer) {
    this.chase.reset();
    const r = replayPose??this.racers.find((r) => r.id === this.me);
    if (!r) return;
    const driver = this.cameraMode === 'driver';
    const visual = this.visuals.get(r.id),
      eye = visual && this.rigs.get(visual)?.driverEye,
      cockpit = visual && this.rigs.get(visual)?.cockpit;
    const human=visual&&this.rigs.get(visual)?.driver;
    const foot=this.actionCareer?.mode==='onfoot'?this.actionCareer.actor:null;
    if(foot){
      const y=(foot.groundY||0)+(foot.jumpHeight||0);
      const distance=driver?0:actionCameraDistance(this.freeDriving!,foot,foot.yaw,4.1);
      this.camera.position.set(foot.x-Math.sin(foot.yaw)*distance,y+(driver?1.64:2.6),foot.z-Math.cos(foot.yaw)*distance);
      this.lookTarget.set(foot.x+Math.sin(foot.yaw)*10,y+(driver?1.45:1.25),foot.z+Math.cos(foot.yaw)*10);
    } else if(!driver && visual){
      this.chase.pose(this.camera.position,this.lookTarget,visual.position,visual.rotation.y,r,0,
        this.rigs.get(visual)?.motion.boost||0,this.reducedMotion,this.camera.aspect<.85,
        this.freeDriving || this.branchSprint ? undefined : this.track);
    } else if(driver&&human instanceof TuriKartDriver){
      human.eye(this.camera.position);
      this.lookTarget.set(this.camera.position.x+Math.sin(r.yaw)*24,this.camera.position.y-.3,this.camera.position.z+Math.cos(r.yaw)*24);
    } else if(driver && cockpit){
      cockpit.eye(this.camera.position);
      this.lookTarget.copy(this.camera.position).addScaledVector(cockpit.forward(this.cockpitForward),24);
    } else if (driver && eye && visual) {
      visual.updateMatrixWorld(true);
      const socket=this.rigs.get(visual)?.eyeMount;
      if(socket)socket.getWorldPosition(this.camera.position);
      else this.camera.position.copy(eye).applyMatrix4(visual.matrixWorld);
      this.lookTarget.set(
        this.camera.position.x + Math.sin(r.yaw) * 24,
        this.camera.position.y - .3,
        this.camera.position.z + Math.cos(r.yaw) * 24
      );
    } else {
      this.camera.position.set(
        r.x - Math.sin(r.yaw) * (driver ? 0.1 : 7.8),
        (r.groundY||0)+(r.jumpHeight||0)+(driver ? 1.16 : 3.7 + Math.max(0,r.speed)*.009),
        r.z - Math.cos(r.yaw) * (driver ? 0.1 : 7.8)
      );
      this.lookTarget.set(
        r.x + Math.sin(r.yaw) * (driver ? 24 : 6),
        (r.groundY||0)+(r.jumpHeight||0)+(driver ? 1 : 1.25),
        r.z + Math.cos(r.yaw) * (driver ? 24 : 6)
      );
    }
    this.camera.near = driver && eye ? 0.04 : 0.15;
    this.camera.lookAt(this.lookTarget);
    this.camera.fov = this.raceFov(r.speed);
    this.camera.updateProjectionMatrix();
  }
  private raceFov(speed: number) {
    if (this.cameraMode === 'chase') return (this.camera.aspect < .85 ? 60 : 55) + (this.reducedMotion ? 0 : speed * .12);
    // Preserve useful horizontal sight in portrait without rotating the screen.
    return (
      T.MathUtils.clamp(
        T.MathUtils.radToDeg(
          2 * Math.atan(Math.tan(T.MathUtils.degToRad(28)) / this.camera.aspect)
        ),
        68,
        96
      ) + (this.reducedMotion?0:Math.min(3, speed * 0.065))
    );
  }

  private animate = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.animate);
    const dt = Math.max(0, Math.min((now - this.last) / 1000, 0.1));
    this.last = now;
    if (document.hidden || this.graphicsPaused || this.renderer.getContext().isContextLost()) return;
    const garage = this.state === 'garage';
    const resting = !this.network && !this.localReplay &&
      (this.paused || this.state === 'finished' || (garage && this.reducedMotion));
    const slowPan = garage && !this.showroom.children.some(o => o.position.lengthSq() > .00001);
    // While downloads are pending the loading overlay needs only a single
    // view of the chosen chassis. Avoid compiling/drawing an empty stage.
    const preview = garage && !this.ready;
    if (preview && !this.showroom.children.length) return;
    if (!this.presentation.paint(now,resting,slowPan,preview)) return;
    if (!garage && !resting) {
      this.frames++;
      if (now - this.fpsAt >= 1500) {
        this.fps = (this.frames * 1000) / (now - this.fpsAt);
        this.frames = 0;
        this.fpsAt = now;
        const ratio = this.presentation.ratio;
        const next = this.presentation.sample(this.fps);
        if (next !== ratio) this.renderer.setPixelRatio(next);
      }
    }
    if (this.state === 'garage') {
      for (const model of this.showroom.children)
        model.position.multiplyScalar(Math.exp(-dt * 14));
      this.showroom.rotation.y = this.reducedMotion ? -.35 : Math.sin(now * .00022) * .27 - .35;
      placeGarageCamera(this.camera,this.vector);
      this.camera.updateProjectionMatrix();
    } else {
      if (!this.paused && (this.state !== 'finished'||this.localReplay)) this.motionTime += dt;
      this.raceSky?.update(this.motionTime,this.presentation.battery,this.reducedMotion);
      this.wetRoad?.update(this.motionTime,!this.reducedMotion&&this.quality!=='performance');
      const beforePhysics=this.time;
      if (!this.paused) {
        if (this.state === 'countdown' && !this.network) {
          if(this.gridLaunch&&!this.practice){
            this.gridLaunch.step(this.countdown,dt,this.input);
            const me=this.racers.find(r=>r.id===this.me);
            if(me)me.throttle=this.gridLaunch.throttle;
          }
          this.countdown -= dt;
          if (this.countdown <= 0) this.state = 'racing';
        }
        if (this.state === 'racing') {
          this.accumulator += dt;
          while (this.accumulator >= STEP) {
            this.time += STEP;
            const me = this.racers.find((r) => r.id === this.me);
            if(this.canRecordLocalHighlights())this.localHighlights.sample(this.time,this.racers,this.me);
            // Preserve the other fingers' controls. A quick tap cannot be
            // overwritten by steering updates before the fixed step runs.
            const drivingInput=this.localRecovery?{...this.input,recover:true}:this.input;
            this.localRecovery=false;
            if(this.practice){
              const {run,done}=this.practice;
              this.accumulator-=STEP;
              if(run.step(drivingInput,STEP,this.time)){
                this.state='finished';this.clearInput();this.accumulator=0;
                done(run.status(this.time));
                break;
              }
              continue;
            }
            if(me&&this.gridLaunch&&this.gridLaunchApplied===undefined){
              const assist=this.gridLaunch.take(drivingInput,!!this.wetRoad);
              this.gridLaunchApplied=assist>0;
              if(assist)me.turbo=Math.max(me.turbo,assist);
            }
            if (me) {
              me.input = this.rush ? {...drivingInput, shield:this.rushShield, useItem:!!this.rushShot, shootBack:this.rushShot==='shootBack'} : drivingInput;
              this.clearRushTaps();
            }
            if(this.branchSprint){
              const {drivers,rivals}=this.branchSprint;
              const inputs=rivals.map((policy,i)=>{
                const driver=drivers[i+1],chosen=driver.timing.route,route=chosen??policy.profile.route;
                const gate=driver.gates.find(g=>!g.route||g.route===route);
                if(chosen)policy.adoptCourse(this.branchSprint!.plan.courses[route],route,driver.racer,gate);
                return Object.assign(neutral(),policy.next(driver.racer,this.time,this.racers,STEP,gate));
              });
              for(let i=0;i<drivers.length;i++){
                const racer=drivers[i].racer,control=i?inputs[i-1]:drivingInput;
                racer.input=control;drivers[i].step(control,STEP);
              }
              for(let i=0;i<this.racers.length;i++)for(let j=i+1;j<this.racers.length;j++){
                const a=this.racers[i],b=this.racers[j];
                if(!a.retired&&!b.retired&&!a.finished&&!b.finished)resolveKartContact(a,b,true);
              }
              if(drivers[0].timing.finished||me?.retired||this.time>=RACE_LIMIT){
                this.state='finished';this.clearInput();this.accumulator=0;this.finish();break;
              }
            } else if(this.openSprint){
              const state=this.openSprint.driver.step(drivingInput,STEP);
              if(state.finished||me?.retired||this.time>=RACE_LIMIT){
                this.state='finished';this.clearInput();this.accumulator=0;this.finish();break;
              }
            } else if(this.actionCareer?.mode==='onfoot'){
              // The parked kart remains exactly where it was left. Foot motion
              // owns a separate collider and cannot advance lap/vehicle state.
            } else if(this.freeDriving){
              if(me)stepRacer(me,drivingInput,this.track,STEP,this.time,this.difficulty,this.freeDriving,!this.network);
            } else if (this.network) {
              if (me) stepRacer(me, drivingInput, this.track, STEP, this.time);
            } else
              stepRace(
                this.racers,
                this.track,
                STEP,
                this.time,
                this.difficulty,
                this.battleCareerMission ? LOCAL_BATTLE_RIVALS
                  : !this.timeTrial&&!this.captainDuel&&!this.combat&&!this.actionCareer
                    ? this.rivalRun ? LOCAL_RIVAL_RUN
                      : this.circuitDrive ? LOCAL_CIRCUIT : LOCAL_TRACK_RIVALS
                    : LOCAL_POLISH
              );
            if(this.corners&&me&&!this.network&&!this.rivalRun)this.corners.step(me,STEP);
            if(this.rivalRun&&me){
              const energy=this.rivalRun.step(me,this.racers,STEP);
              if(energy)me.boost=Math.min(100,me.boost+energy);
            }
            if(this.nightShowdown&&!this.network&&me){
              const boost=this.nightShowdown.step(me);
              if(boost)me.boost=Math.min(100,me.boost+boost);
              if(this.nightShowdownCues)this.nightShowdownCues.visible=this.nightShowdown.status==='ahead';
            }
            this.battleDriftMeter?.step(me);
            if(this.combat&&!this.network){
              stepRaceCombat(this.combat,this.racers,this.track,{...this.input,reload:this.combatInput.reload||this.combatReloadPulse,pulse:this.combatEmpPulse},STEP,this.time);
              this.combatReloadPulse=false;
              this.combatEmpPulse=false;
            }
            if(this.actionCareer&&me){
              const previousMode=this.actionCareer.mode;
              stepActionCareer(this.actionCareer,me,{
                ...this.actionInput,jumpPressed:this.actionPulses.jump,
                interactPressed:this.actionPulses.interact,
                reload:this.actionInput.reload||this.actionPulses.reload
              },STEP,this.freeDriving!);
              Object.assign(this.actionPulses,{jump:false,interact:false,reload:false});
              if(previousMode!==this.actionCareer.mode){this.clearInput();this.snapCamera();}
              if(this.actionCareer.status!=='active'){
                this.state='finished';this.clearInput();this.accumulator=0;this.finish();break;
              }
            }
            if(me)this.circuitPace?.sample(me,this.time);
            if(this.ghostRecorder&&me){
              const recorder=this.ghostRecorder;recorder.update(me,this.time);
              if(!this.streetSupplies&&recorder.best&&this.ghostMemory.get(recorder.key)?.ghost!==recorder.best){
                if(!this.ghostMemory.has(recorder.key)&&this.ghostMemory.size>=8)this.ghostMemory.delete(this.ghostMemory.keys().next().value!);
                this.ghostMemory.set(recorder.key,{ghost:recorder.best,saved:recorder.saved});
              }
            }
            if(this.cityJob&&me){
              stepCityJob(this.cityJob,me,STEP);
              if(this.cityJob.status!=='active'){
                this.state='finished';this.clearInput();this.accumulator=0;this.finish();break;
              }
            }
            this.accumulator -= STEP;
          }
          if (
            !this.practice && !this.network && !this.freeDriving &&
            (this.racers.find((r) => r.id === this.me)?.finished ||
              this.racers.find((r) => r.id === this.me)?.retired ||
              this.time >= RACE_LIMIT)
          ) {
            this.state = 'finished';
            this.finish();
          }
        }
      }
      const replay=this.localReplay;
      if(replay)replay.offset+=dt;
      const replayFrame=replay&&replay.offset<replay.clip.duration?sampleLocalReplay(replay.clip,replay.offset):null;
      if(replay&&!replayFrame)this.stopLocalReplay();
      const visualRacers=replayFrame?this.racers.map(r=>{
        const pose=replayFrame.racers.find(p=>p.id===r.id);
        return pose?{...r,...pose,impactId:0,suspension:undefined,velocityYaw:pose.velocityYaw??pose.yaw}:r;
      }):this.racers;
      const traceEnabled=this.state==='racing' && !this.paused;
      const tracing=traceEnabled && now-this.skidAt>65;
      if(tracing)this.skidAt=now;
      this.contacts?.begin();
      for (const r of visualRacers) {
        let v = this.visuals.get(r.id);
        if (!v) continue;
        const id = r.kartId || v.userData.kartId;
        const changed = id !== v.userData.kartId;
        if (changed || (v.userData.waitingForDetail && this.kartModels.has(id))) {
          if (changed && r.id === this.me) this.requestDetail(id);
          const old = v;
          v = this.cloneKart(r.slot, r.id !== this.me, id, changed ? undefined : this.rigs.get(old));
          v.traverse((o) => {
            if (
              o instanceof T.Mesh &&
              (o.material as T.Material).name === 'paint'
            )
              (o.material as T.MeshStandardMaterial).color.set(
                r.id === this.me ? this.color : r.color
              );
          });
          v.position.copy(old.position);
          v.rotation.copy(old.rotation);
          this.world.remove(old);
          this.release(old, false);
          this.world.add(v);
          this.visuals.set(r.id, v);
        }
        // Knocked-out combat karts leave a bounded explosion effect. They are
        // absent from collision too, so no intact ghost wreck remains visible.
        v.visible = !r.disconnected && !(this.combat && r.retired);
        // Recovery is a discontinuity, even when several physics steps
        // run before this frame. Don't sweep the kart or camera through traffic.
        const rejoined=!this.network&&!replayFrame&&r.recoveryAt>beforePhysics&&r.recoveryAt<=this.time;
        if(rejoined&&r.id===this.me)this.chase.reset();
        const smooth = rejoined?1:1 - Math.exp(-dt * (this.network ? 16 : 22));
        this.vector.set(r.x, 0.13+(r.groundY||0)+(r.jumpHeight||0), r.z);
        v.position.lerp(this.vector, smooth);
        v.rotation.y += wrapAngle(r.yaw - v.rotation.y) * smooth;
        const staging=this.state==='countdown'&&this.gridLaunch&&!this.practice&&r.id===this.me;
        this.animateKart(
          v,
          r,
          replayFrame?dt:this.paused||this.state!=='racing'&&!staging?0:dt,
          now,visualRacers
        );
        const rig=this.rigs.get(v);
        if(rig)this.contacts?.add(r,v,rig.axles,rig.motion,tracing,this.quality==='performance',traceEnabled&&!rejoined,rig.stopSignal);
      }
      this.contacts?.end();
      const me = visualRacers.find((r) => r.id === this.me);
      if (me) {
        const lineActive=!this.rearView&&!this.localReplay&&!this.practice&&
          (this.state==='racing'||this.state==='countdown');
        const guide=this.branchSprint&&lineActive
          ?sprintGuidance(this.branchSprint.plan,this.branchSprint.drivers[0]):undefined;
        const drivingCue=this.drivingLine?.update(me,lineActive?this.lineMode:'off',guide);
        this.updateSprintMarker(me);this.updateBranchGuide(me);
        if(this.ghostVisual&&this.ghostMaterial){
          const pose=this.state==='racing'&&me.lap>0&&!me.finished&&!me.retired
            ? this.practice ? this.practice.run.pose(this.time) :
              sampleGhost(this.ghostRecorder?.reference||null,this.time-me.lapStartedAt) : null;
          const opacity=pose?ghostOpacity(pose,this.racers):0;
          this.ghostVisual.visible=opacity>0;
          if(pose&&opacity>0){
            this.ghostVisual.position.set(pose.x,.13+pose.y,pose.z);
            this.ghostVisual.rotation.y=pose.yaw;
            this.ghostMaterial.opacity=opacity;
          }
        }
        const v = this.visuals.get(me.id)!;
        const foot=this.actionCareer?.mode==='onfoot'?this.actionCareer.actor:null;
        const viewer=foot||me;
        if (now - this.cityAt > 180) {
          this.cityAt = now;
          this.scenery?.update(viewer.x, viewer.z, this.presentation.battery, this.camera);
        }
        if(this.cityJob)this.jobGuide?.update(this.cityJob,this.track,me);
        const running = this.state === 'racing' && !this.paused;
        if(this.itemEffects){
          this.itemEffects.group.visible=!this.practice&&!this.freeDriving&&!this.timeTrial&&!this.combat&&!this.rivalRun;
          if(this.itemEffects.group.visible)this.itemEffects.update(this.racers,me,this.track,this.time,this.reducedMotion);
        }
        if(this.combat)this.combatEffects?.update(this.combat,this.racers,this.track);
        if(this.actionCareer){
          this.actionWorld?.setFirstPerson(!!foot&&this.cameraMode==='driver');
          this.actionWorld?.update(this.actionCareer,me,running?dt:0);
        }
        const driver = this.cameraMode === 'driver'&&!this.rearView;
        if(this.rearView){
          if(this.rush)rushRearCamera(this.camera,this.lookTarget,v.position,me.yaw);
          else driverCamera(this.camera,this.lookTarget,v.position,v.rotation.y,me.kartId==='oopi');
        } else if (foot) {
          this.chase.reset();
          const height=(foot.groundY||0)+(foot.jumpHeight||0);
          this.camera.near=.06;
          if(driver){
            this.camera.position.set(foot.x,height+1.64,foot.z);
            this.lookTarget.set(foot.x+Math.sin(foot.yaw)*18,height+1.45,foot.z+Math.cos(foot.yaw)*18);
          }else{
            const distance=actionCameraDistance(this.freeDriving!,foot,foot.yaw,4.1);
            this.cameraTarget.set(foot.x-Math.sin(foot.yaw)*distance,height+2.6,foot.z-Math.cos(foot.yaw)*distance);
            // Snap inward at cover, avoiding interpolation through solid walls.
            if(distance<4.1)this.camera.position.copy(this.cameraTarget);
            else this.camera.position.lerp(this.cameraTarget,1-Math.exp(-dt*12));
            this.lookTarget.set(foot.x+Math.sin(foot.yaw)*5,height+1.25,foot.z+Math.cos(foot.yaw)*5);
          }
          this.camera.lookAt(this.lookTarget);
        } else if (driver) {
          const rig = this.rigs.get(v);
          const spring =
            rig && !this.reducedMotion
              ? Math.sin(rig.crashAge * 24) * Math.exp(-rig.crashAge * 8)
              : 0;
          const steerYaw = v.rotation.y;
          const bob = this.reducedMotion
            ? 0
            : Math.sin(this.motionTime * 27) *
              Math.min(0.004, me.speed * 0.0002);
          // Model-specific head mounts stay inside the left seat through turns.
          if(rig?.driver instanceof TuriKartDriver){
            rig.driver.eye(this.camera.position);
            this.camera.position.y+=bob+spring*.02;
            this.lookTarget.set(this.camera.position.x+Math.sin(steerYaw)*24,this.camera.position.y-.3,this.camera.position.z+Math.cos(steerYaw)*24);
            this.camera.near=.025;
          } else if(rig?.cockpit){
            rig.cockpit.eye(this.camera.position);
            this.camera.position.y += bob + spring * .02;
            this.lookTarget.copy(this.camera.position).addScaledVector(rig.cockpit.forward(this.cockpitForward),24);
            this.camera.near=.025;
          } else if (rig?.driverEye) {
            v.updateMatrixWorld(true);
            const socket=rig.eyeMount;
            if(socket)socket.getWorldPosition(this.camera.position);
            else this.camera.position.copy(rig.driverEye).applyMatrix4(v.matrixWorld);
            this.camera.position.y += bob + spring * 0.02;
            this.lookTarget.set(
              this.camera.position.x + Math.sin(steerYaw) * 24,
              this.camera.position.y - .3,
              this.camera.position.z + Math.cos(steerYaw) * 24
            );
            this.camera.near = 0.04;
          } else {
            this.camera.position.set(
              v.position.x - Math.sin(steerYaw) * 0.1,
              v.position.y+1.16 + bob + spring * 0.028,
              v.position.z - Math.cos(steerYaw) * 0.1
            );
            this.lookTarget.set(
              v.position.x + Math.sin(steerYaw) * 24,
              v.position.y+1 + spring * (rig?.kickPitch || 0) * 3,
              v.position.z + Math.cos(steerYaw) * 24
            );
            this.camera.near = 0.15;
          }
          // Keep the driver's horizon stable during a rollover.
          if(me.rollTime>0){
            const clear=Math.max(0,v.position.y+.48-this.camera.position.y);
            this.camera.position.y+=clear;
            this.lookTarget.y+=clear;
          }
          this.camera.lookAt(this.lookTarget);
          this.camera.rotateZ(spring * (rig?.kickRoll || 0) * 0.18);
        } else {
          this.camera.near = 0.15;
          this.chase.pose(this.camera.position,this.lookTarget,v.position,v.rotation.y,me,
            running||replayFrame?dt:0,this.rigs.get(v)?.motion.boost||0,this.reducedMotion,this.camera.aspect<.85,
            this.freeDriving || this.branchSprint ? undefined : this.track);
          this.camera.lookAt(this.lookTarget);
          this.camera.rotateZ(this.chase.bank);
        }
        const fov=this.rearView?this.camera.fov:foot?(driver?82:65):this.raceFov(me.speed)+(driver?0:this.chase.fovExtra);
        this.camera.fov += (fov-this.camera.fov) * (1 - Math.exp(-dt * 5));
        this.camera.updateProjectionMatrix();
        this.effects?.update(
          running ? dt : 0,
          this.racers,
          this.visuals,
          this.me,
          driver,
          this.wetRoad?.sampleWater
        );
        trackRaceSun(this.shadow,viewer.x,viewer.groundY||0,viewer.z);
        if (now - this.uiAt > 90) {
          this.uiAt = now;
          this.onFrame({
            circuitDrive:this.circuitDrive,drivingCue,openSprint:this.sprintStatus(guide?.cue),
            online:this.network,
            playerId:this.me,timeTrial:this.timeTrial,
            practice:this.practice?.run.status(this.time),
            pace:this.practice?undefined:this.circuitPace?.live,
            telemetry:me.telemetry?{...me.telemetry,sectors:[...me.telemetry.sectors]}:undefined,
            powertrain:me.powertrain?{...me.powertrain}:undefined,
            rivals:rivalIntervals(this.racers,this.me,this.track.length),
            personalBest:this.ghostRecorder?.best?.time,ghostSaved:this.ghostRecorder?.saved,
            lapGhost:!!this.ghostRecorder&&!this.timeTrial,
            // Circuit sectors still compare against the circuit book across karts.
            splitDelta:(this.timeTrial||this.streetSupplies&&!this.practice)?this.ghostRecorder?.split(me):undefined,
            airborne:me.airborne,landingImpact:me.landingImpact,
            wetRoad:!!this.wetRoad,
            tireSlip:Math.abs(wrapAngle(me.yaw-me.velocityYaw)),
            cityJob:this.cityJob?{...this.cityJob}:undefined,
            combat:this.combat?structuredClone(this.combat):undefined,
            actionCareer:this.actionCareer?structuredClone(this.actionCareer):undefined,
            freeRoam:!!this.freeDriving,
            reversing:!!me.reversing || me.speed<-.1,
            speed: me.speed,
            throttle: me.throttle || 0,
            lapTime: Math.max(0, this.time - (me.lapStartedAt || 0)),
            bestLap: me.telemetry?.bestLap || 0,
            boost: me.boost,
            lap: Math.min(this.track.lapLimit ?? 3, Math.max(1, me.lap)),
            position:
              (this.timeTrial && this.network ? trialStandings(this.racers) : standings(this.racers)).findIndex((r) => r.id === this.me) + 1,
            time: this.time,
            countdown:
              this.state === 'countdown' ? Math.ceil(this.countdown) : 0,
            gridLaunch:!this.gridLaunch||this.practice ? undefined : this.state==='countdown'
              ? this.countdown>1?'waiting':this.gridLaunch.staged?'staged':this.gridLaunch.early?'release':'press'
              : this.state==='racing'&&this.time<1.45&&this.gridLaunchApplied ? 'clean' : undefined,
            drifting: me.drifting,
            battleDriftPoints:this.battleDriftMeter?.points,
            battleDriftHint:this.battleDriftMeter?.hint,
            driftCharge: me.driftCharge,
            fps: Math.round(this.fps),
            racers: this.racers.map((r) => ({ ...r })),
            track: this.track,
            drawCalls: this.renderer.info.render.calls,
            health: me.health ?? 100,
            shield: me.shield ?? 0,
            ammunition: me.ammunition ?? 0,
            impactId: me.impactId ?? 0,
            impact: me.impact ?? 0,
            impactMaterial: me.impactMaterial,
            retired: me.retired ?? false,
            turbo: me.turbo,
            boostEvent: me.boostEvent || 0,
            nightShowdown: this.nightShowdown?.status,
            raceItem: me.raceItem, itemShield: me.itemShield, tireDamage: me.tireDamage,
            raceItemCues: !this.practice && !this.freeDriving && !this.timeTrial && !this.combat && !this.rivalRun ? getRaceItemCues(me,this.racers,this.time) : undefined,
            careerSupplies: !this.network&&this.streetSupplies?{...this.streetSupplies}:undefined,
            cornerCue:this.practice||this.network?undefined:this.corners?.cue(),
            rush:this.rush?rushStatus(me):undefined,
            rivalRun:this.rivalRun?.status(),
            slipstream: me.slipstream || 0
          });
        }
      }
    }
    try {
      if(this.world.visible) this.startGate?.update(this.state,this.countdown,this.time);
      if(this.world.visible && this.scenery) this.relief.draw(this.renderer,this.scene,this.camera,this.scenery.localLights);
      else this.renderer.render(this.scene, this.camera);
    } catch (error) {
      // Loss can occur during shader compilation before the DOM event arrives.
      // Surface real render failures, but let the context event own GPU recovery.
      if (!this.renderer.getContext().isContextLost()) throw error;
    }
  };
  private collectTextures(group: T.Object3D, target = this.textures) {
    group.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      for (const mat of Array.isArray(o.material) ? o.material : [o.material])
        for (const value of Object.values(mat))
          if (value instanceof T.Texture) target.add(value);
    });
  }
  private release(group: T.Object3D, geometry: boolean) {
    const mats = new Set<T.Material>(),
      geos = new Set<T.BufferGeometry>();
    group.traverse((o) => {
      o.userData.releaseKartDriver?.();
      if (o instanceof T.Mesh) {
        if (geometry || o.geometry.userData.kartOwned) geos.add(o.geometry);
        if (geometry && o instanceof T.InstancedMesh) o.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          mats.add(m);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => {
      const texture = (m as T.MeshStandardMaterial).map;
      if (texture?.userData.ephemeral) texture.dispose();
      m.dispose();
    });
  }
  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.loading.abort();
    this.detailRequest?.controller.abort();
    this.resetActionModes();
    this.ghostMemory.clear();
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.visibility);
    this.observer.disconnect();
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.contextLost
    );
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.contextRestored);
    this.itemEffects?.dispose();this.itemEffects=null;
    this.effects?.dispose();
    this.scenery?.dispose();
    this.raceSky?.dispose(this.scene);
    this.shadow.dispose();
    if (!this.world.parent) this.release(this.world,true);
    if (!this.garage.parent) this.release(this.garage,true);
    this.release(this.scene, true);
    this.raceGuest?.dispose();
    this.releaseTuriSurface?.();
    this.driverModels.forEach((model) => this.release(model, true));
    this.cockpitModels.forEach((model) => this.release(model, true));
    this.kartModels.forEach((model) => this.release(model, true));
    this.kartLowModels.forEach((model) => this.release(model, true));
    this.textures.forEach((t) => t.dispose());
    this.textures.clear();
    this.environment?.dispose();
    this.relief.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
