import {OfficerAnnouncements} from './city/OfficerAnnouncements';
import type {CivicCaption} from './city/CivicDialogueRuntime';
import {assignCareerSlot,startCareerLoadout} from './careerLoadout.mjs';
import {CLUB_DOORS} from './city/clubDoors.mjs';
import type {CareerKit} from './city/CareerKit';
import {incomingRound,roundClock} from './city/rubberRoundPresentation.mjs';
import {CareerDistricts,type MarchStatus} from './city/CareerDistricts';
import {ECONOMY_PROPERTIES} from './cityEconomyCatalog.mjs';
import {CityMarkers} from './city/CityMarkers';
import {openCityEvents, enterPyramid, applyCityTraffic, updateHosts, meters} from './city/events.mjs';
import {actInCity, finishRallyDelivery, hosts, resolveEvent} from './city/careerCity.mjs';
import {CITY_VENUES, nearbyVenue, visitingVenue} from './city/venues.mjs';
import {applyRoyaleStarter,RoyaleGrenades} from '../battle-royale/royaleStarter.mjs';
import {newRoyaleWeeklyRun,settleRoyaleWeekly} from '../battle-royale/royaleWeekly.mjs';
import {RoyaleSupplySequence,type RoyaleSupplyView} from '../battle-royale/royaleSupply.mjs';
import {RoyaleReplay} from '../battle-royale/royaleReplay.mjs';
import {RoyaleMatch3D} from '../battle-royale/royaleMatch3D.mjs';
import {createRoyaleInsertion,sampleRoyaleInsertion,advanceRoyaleInsertion,releaseRoyaleInsertion,selectRoyaleDropTarget,type RoyaleInsertion,type RoyaleInsertionSample} from '../battle-royale/royaleInsertion.mjs';
import {ROYALE_HUMANS} from '../battle-royale/royaleHumanRoster.mjs';
import {assignCarriedSlot,carryEligible,canSelectCarriedItem} from '../shared/carriedLoadout.mjs';
import {reserveCapacity} from '../shared/ammunition.mjs';
import {arcadeActionCue} from './arcadeActionCue.mjs';
import {normalizeDispatch,type DispatchCommand} from './districtDispatch.mjs';
import {operationTarget} from './operationRoute.mjs';
import {StreetRouteRefresh} from './streetRouteRefresh.mjs';
import {mountS65Display, S65Trip} from './S65Display';
import {VehicleRadio, type RadioSnapshot} from '../radio/VehicleRadio';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {POLICE_STATION} from './ArrestSimulation.mjs';
import {
  createState,
  navigation,
  MISSIONS,
  FREE_ROAM,
  interact,
  type State,
  type Point,
  type NPC
} from '../shared/engine.mjs';
import { WEAPONS, WEAPON_BY_ID, STARTER_WEAPON, ensureStarterWeapons } from '../shared/weapons.mjs';
import {loadWeaponStoreAccount,type WeaponStoreAccount,type PackReceipt} from '../weaponStoreApi';
import {saveCareerPack} from './packDelivery.mjs';
import {careerStorage,matchesCareerAccount,selectedCareerAccount} from './careerStorage.mjs';
import { collideDetailPosts, STREET_DETAILS } from '../../tirana-street-detail/sharedRoadDetails.mjs';
import { CityAudio } from '../audio';
import { StreetRenderer } from './StreetRenderer';
import { StreetInput } from './StreetInput';
import type { CityEconomySimulation, EconomyAction } from './CityEconomySimulation.mjs';
import {
  StreetSimulation,
  type StreetAction,
  type BodyState
} from './StreetSimulation.mjs';
import { captureCheckpoint, restoreCheckpoint, capturePickupState, restorePickupState, rollbackPickupState } from './checkpointCore.mjs';
import { loadSettings, type StreetSettings } from './settings';
import {CAREER_FRAME_RATE_KEY,careerTargetFps,readCareerTargetFps} from './careerFrameBenchmark.mjs';
import {neutralDetailPairPartner} from './neutralDetailPairPolicy.mjs';
import {beginCityFrame,FramePacer} from '../renderSettings';
import {waitForInitialLocalDetail,type InitialLocalDetailOutcome} from './initialLocalDetail';
import {PausedRenderBudget} from './pausedRenderBudget.mjs';
import {FootPresentation} from './FootPresentation';
import {fixedStepBudget} from '../shared/frameBudget.mjs';
import {WORLD} from '../shared/world.mjs';
import {buildMapGraph,findMapRoute} from '../map/mapCore.mjs';
type Destination = Point & {name:string;id?:string;available?:boolean};
import {
  createCampaign,
  type StreetProfile,
  type StoragePort
} from './campaignCore.mjs';
export const campaign = createCampaign(MISSIONS, WEAPONS, STARTER_WEAPON);
export type StreetView = {
  march?: MarchStatus;
  civicDialogue?:CivicCaption;
  officerNotice?:CivicCaption;
  streetBag?:ReturnType<CareerKit['status']>;
  kitAvailable?:boolean;
  playerWeaponsBlocked?:boolean;
  economy: CityEconomySimulation;
  radio: RadioSnapshot;
  profile: StreetProfile;
  lastResult?:{title:string;message:string};
  state: State;
  paused: boolean;
  ready: boolean;
  graphicsError: string;
  route: Point[];
  destination: Destination | null;
  routeNotice: string;
  fps: number;
  storageOK: boolean;
  assetErrors: string[];
  actions: StreetAction[];
  body: BodyState;
  objective: ReturnType<StreetSimulation['objective']>;
  settings: StreetSettings;
  metrics: StreetRenderer['metrics'];
  insertion?: RoyaleInsertionSample;
  royaleWeather?: string;
  royaleGlide?: {altitude:number};
  royale?: ReturnType<RoyaleMatch3D['snapshot']>;
  royaleZone?: {x:number;z:number;radius:number;anchorX?:number;anchorZ?:number};
  royaleZoneBrief?: ReturnType<RoyaleMatch3D["zoneBrief"]>;
  royaleSupply?:RoyaleSupplyView;
  royaleReplay?: {impact:boolean};
  royaleCanReplay?: boolean;
  royaleGrenades?: {remaining:number;enabled:boolean};
  arcadeCue?: { kind: string; id: number };
};
/** Local-only career. The shared engine still owns cars, city AI and settlement;
 * its optional player adapter supplies this mode's full-body 3D rules. */
export class StreetCareerRuntime {
  private royaleQueueMode:'solo'|'duo'='solo';
  private weeklyRoyaleRun?:ReturnType<typeof newRoyaleWeeklyRun>;
  private readonly royaleSupply=new RoyaleSupplySequence();
  private readonly royaleReplay=new RoyaleReplay();
  private readonly royaleGrenades = new RoyaleGrenades();
  private royaleMatch?:RoyaleMatch3D;
  private royaleAnchor?:Point;
  private royaleInsertion?:RoyaleInsertion;
  private renderPacer = new FramePacer();
  private pausedRenderBudget = new PausedRenderBudget();
  private renderDelta = 0;
  private clubDraw?: (renderer:StreetRenderer['renderer'], dt:number)=>void;
  showClub(draw:NonNullable<StreetCareerRuntime['clubDraw']>) {
    this.clubDraw=draw;
    return ()=>{
      if(this.clubDraw!==draw)return;
      this.clubDraw=undefined;
      this.pausedRenderBudget.invalidate(performance.now());
    };
  }
  private arcadeCue?: { kind: string; id: number; until: number };
  private arcadeCueSequence = 0;
  readonly renderer: StreetRenderer;
  readonly input: StreetInput;
  readonly audio = new CityAudio();
  private readonly officerAnnouncements=new OfficerAnnouncements();
  readonly radio: VehicleRadio;
  private readonly s65Trip?: S65Trip;
  state: State;
  simulation: StreetSimulation;
  settings: StreetSettings;
  profile: StreetProfile;
  lastResult?:{title:string;message:string};
  paused = true;
  ready = false;
  graphicsError = '';
  route: Point[] = [];
  destination: Destination | null = null;
  routeNotice = '';
  private mapGraphs = new Map<string, ReturnType<typeof buildMapGraph>>();
  private routeRefresh = new StreetRouteRefresh();
  private followedStop?:{activity:'lana'|'market'|'courier';id:string};
  private trackDispatch() {
    const task=this.simulation.dispatchTask();
    if (!task) return;
    this.destination={...task.point};
    this.followedStop={activity:'courier',id:task.followStopId};
    this.routeAt=-Infinity;
    this.routeRefresh.clear();
  }
  dispatchAction(command:DispatchCommand) {
    const sim=this.simulation, board=sim.dispatch, p=sim.player;
    if(!board || !this.ready || !this.paused || this.disposed || this.graphicsError ||
       this.profile.active || this.state.missionId!==FREE_ROAM.id || this.state.phase!=='active' ||
       p.health<=0 || p.arrest || sim.economy.robbery) return false;
    if(command==='cancel') {
      if(!board.cancel()) return false;
      if(this.followedStop?.activity==='courier') this.setDestination(null);
      sim.body.notice='Dispatch cancelled';
      this.persist();
      this.emit();
      return true;
    }
    const accepted=command==='track' ? !!board.active
      : command==='swap' ? board.swap()
      : command.startsWith('next:') ? board.chooseNext(command.slice(5))
      : board.start(command,p);
    if(!accepted) return false;
    this.trackDispatch();
    this.updateNavigation();
    sim.body.notice='Approach the marked stop on foot';
    this.persist();
    this.resume();
    return true;
  }
  setDestination(place: Destination | null, followStopId?:string) {
    this.destination = place;
    this.followedStop = undefined;
    if(followStopId && place?.id===followStopId){
      if(this.simulation.dispatchTask()?.followStopId===followStopId)
        this.followedStop={activity:'courier',id:followStopId};
      else if(this.simulation.civicWalkTask()?.point?.id===followStopId)
        this.followedStop={activity:'lana',id:followStopId};
      else if(this.simulation.marketDeliveryTask()?.point?.id===followStopId)
        this.followedStop={activity:'market',id:followStopId};
    }
    this.routeRefresh.clear();
    this.updateNavigation();
    this.routeAt = performance.now();
    this.emit();
  }
  private updateNavigation() {
    const follow=this.followedStop;
    if(follow&&this.destination?.id===follow.id){
      const task=follow.activity==='courier'?this.simulation.dispatchTask():
        follow.activity==='market'?this.simulation.marketDeliveryTask():this.simulation.civicWalkTask();
      if(task?.point?.id!==follow.id){
        this.destination=task?.point?{...task.point,name:task.name}:null;
        this.followedStop=task?.point?{activity:follow.activity,id:task.point.id}:undefined;
        this.routeRefresh.clear();
      }
    }
    const p = this.state.players.local;
    const mission = MISSIONS.find(m => m.id === this.state.missionId);
    const target = this.destination || operationTarget(mission, this.simulation.job.director,
      this.state.objectiveRemaining ?? mission?.enemies ?? 0);
    if(this.simulation.lanaSki?.current){
      this.routeRefresh.clear();
      this.route=[]; // Ground navigation ribbons are not projected onto the water.
      this.routeNotice='Ndiq Lanën deri te jet ski-të e ankoruara për të zbritur.';
    } else if (this.destination && p.aircraftId) {
      // Flight follows the current position rather than a mapped road graph.
      this.routeRefresh.clear();
      this.route = [p, this.destination];
      this.routeNotice = 'Direct flight to destination.';
    } else if (target) {
      const mode = p.carId ? 'drive' : 'walk';
      if (!this.routeRefresh.request(mode, p, target)) return;
      let graph = this.mapGraphs.get(mode);
      if (!graph) {
        graph = buildMapGraph(WORLD, mode);
        this.mapGraphs.set(mode, graph);
      }
      // The final walk follows the surveyed clear approach. Keep cars on roads.
      const pin = this.destination === target ? this.destination?.id : undefined;
      const door = mode === 'walk' && pin?.startsWith('club-') ? CLUB_DOORS[pin.slice(5)] : undefined;
      const result = findMapRoute(graph, p, door ? {x:door.routeX,z:door.routeZ} : target);
      if (door && result.reachable && result.accessDistance < .1) {
        this.route = [...result.points, {x:target.x,z:target.z}];
        this.routeNotice = 'Ndiq tabelën TonPlayGram dhe hyr në klub në këmbë.';
        return;
      }
      // The authored pull-off is six metres to the side of the road graph.
      // Show the verified curb approach only while following the delivery.
      const parkApproach=mode==='drive'&&follow?.activity==='market'&&
        this.destination===target&&this.simulation.marketDeliveryTask()?.phase==='park'&&
        result.reachable&&result.accessDistance<=8;
      this.route=parkApproach?[...result.points,{x:target.x,z:target.z}]:result.points;
      this.routeNotice=parkApproach?'Parko anash rrugës te pika e shënuar.':result.message;
    } else {
      this.routeRefresh.clear();
      const aircraft = mission?.aircraft && this.simulation.flight.aircraft.find(a => a.kind === mission.aircraft);
      this.route = aircraft && !p.aircraftId ? [p, this.simulation.flight.access(aircraft)] : navigation(this.state, 'local');
      this.routeNotice = '';
    }
    this.renderer.setRoute(this.route,!p.carId&&!p.aircraftId);
  }
  readonly owner?:string;
  private ownedWeapons = new Set<string>();
  private disposed = false;
  private initialDetailAbort?:AbortController;
  initialLocalDetailOutcome:InitialLocalDetailOutcome='not-needed';
  private raf = 0;
  private last = 0;
  private readonly foot = new FootPresentation();
  private readonly trafficSeed?: number;
  private accumulator = 0;
  private uiAt = 0;
  private routeAt = -Infinity;
  private saveAt = 0;
  private storageOK = true;
  private eventAt = 0;
  constructor(
    root: HTMLDivElement,
    private publish: (view: StreetView) => void,
    private storage?: StoragePort,
    private openPanel: (panel: 'journal' | 'arsenal' | 'economy') => void = () => {},
    private storyPreview = false,
    private royalePreview = false,
    careerAppearance = false,
    characterId?:string
  ) {
    const careerDetail = careerAppearance && !storyPreview && !royalePreview;
    // One independent draw on entry, never during movement or mission changes.
    if (careerDetail) this.trafficSeed = globalThis.crypto?.getRandomValues?.(new Uint32Array(1))[0] ?? (Date.now() >>> 0);
    this.state=createState([{id:'local',name:'You'}],FREE_ROAM.id,royalePreview?'royale-local-3d':'solo',false,'normal',this.trafficSeed);
    this.radio = new VehicleRadio(royalePreview?undefined:storage);
    this.simulation = this.createSimulation();
    if(!storyPreview&&!royalePreview){
      this.owner=selectedCareerAccount(storage);
      this.storage=careerStorage(storage,this.owner);
    }
    this.profile = royalePreview?campaign.fresh():campaign.load(this.storage);
    this.simulation.dispatch?.restore(this.profile.dispatch);
    this.settings = loadSettings(storage);
    if(!storyPreview&&!royalePreview)this.settings.targetFps=readCareerTargetFps(storage,this.settings.targetFps);
    this.audio.volume = this.settings.volume;
    this.audio.enabled = this.settings.volume > 0;
    this.renderer = new StreetRenderer(root, {careerDetail});
    this.renderer.careerBenchmarkEnabled=!storyPreview&&!royalePreview;
    this.renderer.initCivicCaptions();
    if (careerDetail && characterId) this.renderer.selectCareerCharacter(characterId);
    if (careerDetail) {
      const trip = this.s65Trip = new S65Trip();
      this.renderer.driverInterior.mountS65Display = cabin => mountS65Display(cabin, () => ({
        player: this.state.players.local, route: this.route, destination: this.destination,
        radio: this.radio.snapshot(), trip: trip.snapshot(), night: this.renderer.atmosphere.current.night
      }));
    }
    // High graphics can reserve a source on the first active frame. Restore
    // the user's visual preference before that frame, without starting a load.
    if(!storyPreview&&!royalePreview){
      const partner=neutralDetailPairPartner(this.settings.neutralDetailPreference);
      const pair=this.settings.neutralDetailPair&&this.settings.quality==='high'&&this.settings.neutralDetailPreference&&partner&&this.renderer.humans.setNeutralDetailPair(this.settings.neutralDetailPreference,partner);
      if(!pair)this.renderer.humans.setNeutralDetailPreference(this.settings.neutralDetailPreference);
    }
    this.renderer.settings = this.settings;
    this.renderer.vehicleView = this.settings.drivingView;
    this.renderer.setQuality(this.settings.quality);
    this.renderer.targetFps = this.settings.targetFps;
    this.input = new StreetInput(
      (action) => {
        if (action === 'pause') {
          this.pause();
          this.openPanel('journal');
        } else if (this.simulation.streetKitOnly && (action==='arsenal'||action==='holster' && this.simulation.playerWeaponsBlocked)) {
          this.toggleStreetKit();
        } else if (action === 'arsenal') {
          this.pause();
          this.openPanel('arsenal');
        } else this.action(action);
      },
      (dx, dy) => this.renderer.orbit(dx, dy),
      edge => this.marches?.joined ? this.marches.fireEdge(edge) : this.streetKit?.fireEdge(edge)
    );
    this.input.setEnabled(false);
    if(!royalePreview){
      campaign.apply(this.state.players.local, this.profile.loadout);
      ensureStarterWeapons(this.state.players.local);
    }
    if (this.simulation.streetKitOnly) startCareerLoadout(this.simulation.player,this.profile);
    this.profile.loadout=campaign.saveExplore(this.profile,this.state.players.local).loadout;
    this.simulation.body.combat = this.state.players.local.weapon?'ready':'unarmed';
    if (this.profile.active && !this.storyPreview)
      this.newRun(this.profile.active.id, this.profile.active.difficulty, true);
    else {
      this.simulation.economy.restore(this.profile.economy);
      restorePickupState(this.simulation,this.profile.worldPickups);
      restoreCheckpoint(this.simulation,this.profile.explore,campaign.apply);
      if (careerDetail) enterPyramid(this.simulation,this.profile,Date.now(),groundHeight);
      this.refreshCareerWeapons();
      this.trackDispatch();
      this.renderer.simulation=this.simulation;
      this.renderer.yaw=this.simulation.body.yaw;
    }
    this.simulation.pause();
    window.addEventListener('blur', this.blur);
    window.addEventListener('pagehide', this.blur);
    document.addEventListener('visibilitychange', this.visibility);
    this.renderer.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.contextLost
    );
    this.emit();
    this.raf = requestAnimationFrame(this.loop);
  }
  async load(progress: (message: string) => void, careerAppearance = false) {
    const loadStartedAt=performance.now();
    if (this.owner) {
      window.addEventListener('tpgBalanceUpdated',this.refreshWallet);
      window.addEventListener('focus',this.refreshWallet);
      document.addEventListener('visibilitychange',this.refreshWallet);
      this.refreshWallet();
    }
    const prepareDetails=!this.storyPreview&&!this.royalePreview;
    const rendererProgress=prepareDetails?(message:string)=>progress(message==='City ready'?'Preparing local visuals':message):progress;
    await Promise.all([this.renderer.load(rendererProgress, careerAppearance), this.renderer.bodyRig.prepare(this.state.players.local.weapon)]);
    if (this.disposed || this.graphicsError) return;
    if (this.renderer.bodyRig.errors.length)
      throw Error('Your weapon could not load. Reload to retry.');
    if(prepareDetails){
      progress('Preparing nearby building details');
      const controller=new AbortController(),pacer=new FramePacer();
      this.initialDetailAbort=controller;
      try{
        this.initialLocalDetailOutcome=await waitForInitialLocalDetail({
          signal:controller.signal,
          shouldAbort:()=>this.disposed||!!this.graphicsError||document.hidden||this.renderer.renderer.getContext().isContextLost(),
          step:()=>{
            if(!pacer.shouldRender(performance.now(),this.renderer.targetFps))return 'pending';
            beginCityFrame(this.renderer.targetFps);
            return this.renderer.details.neighbourhood.mapped.prepareInitialLocalDetail(this.state.players.local,this.renderer.quality==='battery');
          }
        });
      }finally{
        if(this.initialDetailAbort===controller)this.initialDetailAbort=undefined;
      }
      if(this.disposed||this.graphicsError)return;
      progress(this.initialLocalDetailOutcome==='ready'||this.initialLocalDetailOutcome==='not-needed'
        ?'City ready':'Nearby details will continue loading');
    }
    this.ready = true;
    if(!this.storyPreview&&!this.royalePreview)this.renderer.recordCareerReady(performance.now()-loadStartedAt);
    this.emit();
  }
  private blur = () => {
    this.initialDetailAbort?.abort();
    this.pause();
    this.openPanel('journal');
  };
  private visibility = () => {
    if (document.hidden) this.blur();
    else this.pausedRenderBudget.invalidate(performance.now());
  };
  private contextLost = (e: Event) => {
    e.preventDefault();
    this.initialDetailAbort?.abort();
    this.pause();
    this.ready = false;
    this.graphicsError = this.royalePreview?'The graphics connection was interrupted. Return to loadout to start a fresh match.':'The graphics connection was interrupted. Retry to continue from your saved progress.';
    this.emit();
  };
  private snapshot() {
    if(this.simulation.dispatch)
      this.profile.dispatch=normalizeDispatch(this.simulation.dispatch.data);
    this.profile.economy = this.simulation.economy.snapshot();
    this.profile.worldPickups = capturePickupState(this.simulation);
    if (this.state.missionId === FREE_ROAM.id) {
      this.profile = campaign.saveExplore(
        this.profile,
        this.simulation.loadoutPlayer
      );
      this.profile.explore=captureCheckpoint(this.simulation);
    } else if (this.profile.active) {
      const phase = captureCheckpoint(this.simulation);
      if (phase)
        this.profile = {
          ...this.profile,
          active: { ...this.profile.active, phase }
        };
    }
  }
  private persist() {
    // An attempt that has not loaded the playable renderer must not replace
    // a checkpoint. WebGL loss explicitly flushes via pause() before clearing ready.
    if (!this.ready||this.royalePreview) return;
    this.snapshot();
    this.storageOK = campaign.save(this.storage, this.profile);
  }
  /** Construction and full world resets share the preview activity gate. */
  private createSimulation() {
    const career=!this.storyPreview&&!this.royalePreview;
    return new StreetSimulation(this.state,undefined,{civicWalk:career,streetKitOnly:career});
  }
  // Install the current closures before publishing restored gear. The normal
  // district loop will refresh the same calendar as streets reopen.
  private refreshCareerWeapons() {
    if (!this.simulation.streetKitOnly) return;
    if (this.state.missionId===FREE_ROAM.id)
      applyCityTraffic(this.state,openCityEvents(Date.now(),this.profile.city));
    this.simulation.body.combat=this.simulation.player.weapon?'ready':'unarmed';
    this.simulation.syncPlayerWeapons(false);
  }
  private newRun(id: string, difficulty: string, restore = false) {
    this.renderer.civicDialogueAllowed=false;this.renderer.civicDialogue?.stop();this.renderer.civicChorus?.stop();this.officerAnnouncements.stop();
    this.s65Trip?.reset();
    this.marches?.dispose();
    this.pendingKit=undefined;
    this.streetKit?.dispose();
    this.streetKit=undefined;
    this.arcadeCue=undefined;
    this.state = createState(
      [{ id: 'local', name: 'You' }],
      id,
      'solo',
      this.profile.completed.length >= 3,
      difficulty,
      this.trafficSeed
    );
    campaign.apply(
      this.state.players.local,
      this.profile.active?.checkpoint || this.profile.loadout
    );
    this.simulation = this.createSimulation();
    this.simulation.dispatch?.restore(this.profile.dispatch);
    this.simulation.economy.restore(this.profile.economy);
    restorePickupState(this.simulation,this.profile.worldPickups);
    if (restore && this.profile.active) {
      const phase = this.profile.active.phase;
      const restored = restoreCheckpoint(this.simulation,phase,campaign.apply);
      rollbackPickupState(this.simulation,restored ? phase : this.profile.active.worldPickups);
    }
    if(this.owner)this.grantWeapons([...this.ownedWeapons],this.owner);
    if (!restore) {
      ensureStarterWeapons(this.state.players.local);
      this.simulation.body.combat = this.state.players.local.weapon ? 'ready' : 'unarmed';
    }
    this.refreshCareerWeapons();
    this.simulation.settings.aimAssist = this.settings.aimAssist;
    this.renderer.simulation = this.simulation;
    this.route = [];
    this.destination=null;this.followedStop=undefined;this.routeNotice='';
    this.renderer.setRoute([]);
    this.renderer.yaw = this.simulation.body.yaw;
    this.renderer.pitch = 0;
    this.routeAt = -Infinity;
    this.routeRefresh.clear();
    this.eventAt = 0;
    this.foot.reset();
    this.accumulator = 0;
    this.trackDispatch();
  }
  private switchMission(id:string,difficulty='normal',completedJob=false) {
    this.renderer.civicDialogueAllowed=false;this.renderer.civicDialogue?.stop();this.renderer.civicChorus?.stop();this.officerAnnouncements.stop();
    if(!this.simulation.beginMission(id,difficulty,completedJob))return false;
    this.pendingKit=undefined;
    this.streetKit?.leave(this.marches?.joined ? this.marches.active : undefined);
    this.marches?.clear();
    this.refreshCareerWeapons();
    this.cityAt=-Infinity;
    this.route=[];this.destination=null;this.followedStop=undefined;this.routeNotice='';this.renderer.setRoute([]);
    this.routeAt=-Infinity;this.routeRefresh.clear();this.input.releaseAll();this.foot.reset();this.accumulator=0;
    this.trackDispatch();
    return true;
  }
  start(id: string, difficulty = 'normal') {
    if (this.storyPreview) return false;
    if (!this.ready || this.disposed) return false;
    this.snapshot();
    const next = campaign.begin(this.profile, id, difficulty);
    if (!next || !this.switchMission(id,difficulty)) return false;
    this.profile = next;
    this.lastResult=undefined;
    this.persist();
    this.resume();
    return true;
  }
  retry() {
    if (this.storyPreview) return false;
    const active = this.profile.active;
    if (!active || !this.ready) return false;
    this.profile.economy = this.simulation.economy.snapshot();
    this.profile.worldPickups = capturePickupState(this.simulation);
    this.newRun(active.id, active.difficulty, true);
    this.resume();
    return true;
  }
  explore() {
    if (!this.ready) return;
    this.snapshot();
    this.profile = campaign.abandon(this.profile);
    if(this.state.players.local.health<=0 || this.state.players.local.arrest)this.newRun(FREE_ROAM.id,'normal');
    else this.switchMission(FREE_ROAM.id,'normal');
    campaign.apply(this.state.players.local,this.profile.loadout);
    this.refreshCareerWeapons();
    if(this.owner)this.grantWeapons([...this.ownedWeapons],this.owner);
    rollbackPickupState(this.simulation,this.profile.worldPickups);
    this.persist();
    this.resume();
  }
  beginRoyaleInsertion(loadout:readonly string[],weatherRound=0,mode:'solo'|'duo'='solo',buildingId?:string){
    if(!this.royalePreview||!this.ready||this.disposed||this.royaleMatch||this.royaleInsertion||this.royaleAnchor)return false;
    const route=createRoyaleInsertion(this.simulation.world,buildingId);if(!route)return false;
    if(!applyRoyaleStarter(this.simulation.player,loadout))return false;
    // The picker commits after preview loading, and insertion skips body updates.
    // Start just the active model now so its transfer can overlap the flight.
    void this.renderer.bodyRig.prepare(this.simulation.player.weapon);
    this.renderer.setRoyaleWeather(weatherRound);
    this.royaleQueueMode=mode==='duo'?'duo':'solo';
    this.weeklyRoyaleRun=this.royaleQueueMode==='solo'?newRoyaleWeeklyRun('vs-ai'):undefined;
    this.simulation.body.combat='ready';
    this.royaleInsertion=route;
    const shot=sampleRoyaleInsertion(route);
    Object.assign(this.simulation.player,{x:shot.x,z:shot.z});
    this.simulation.body.y=shot.y;
    this.renderer.royaleInsertion=shot;
    this.emit();return true;
  }
  selectRoyaleDropTarget(u:number,v:number){
    if(!this.royaleInsertion||!selectRoyaleDropTarget(this.royaleInsertion,u,v))return false;
    this.emit();return true;
  }
  clearRoyaleDropTarget(){
    if(!this.royaleInsertion||this.royaleInsertion.suspended)return;
    delete this.royaleInsertion.target;delete this.royaleInsertion.releaseAt;
    this.emit();
  }
  jumpRoyaleInsertion(){
    const route=this.royaleInsertion;
    if(!route||!this.ready||this.disposed||document.hidden||this.graphicsError)return false;
    if(!releaseRoyaleInsertion(route,this.simulation))return false;
    this.royaleAnchor={x:this.simulation.player.x,z:this.simulation.player.z};
    this.renderer.yaw=this.simulation.body.yaw;
    this.renderer.pitch=-.22;
    this.royaleInsertion=undefined;this.renderer.royaleInsertion=undefined;
    this.resume();return true;
  }
  resume() {
    if (!this.ready || this.disposed || this.graphicsError || document.hidden || this.state.phase === 'finished'||this.royaleMatch?.snapshot().result||this.royaleMatch?.snapshot().playerEliminated) return;
    if (this.royaleInsertion) {
      if (!this.royaleInsertion.suspended) return;
      // The player motor remains paused until the chute actually opens.
      this.royaleInsertion.suspended = false;
      this.last = 0;
      this.emit();
      return;
    }
    this.paused = false;
    this.input.setEnabled(true);
    this.simulation.resume();
    this.marches?.resume(this.settings.volume);
    this.streetKit?.resume(this.settings.volume);
    this.foot.reset();
    this.accumulator = 0;
    this.last = 0;
    void this.audio.unlock().catch(() => {});
    this.radio.setContext(!!this.state.players.local.carId, this.settings.volume);
    this.emit();
  }
  pause() {
    if (this.disposed) return;
    if (!this.paused || (this.royaleInsertion && !this.royaleInsertion.suspended))
      this.pausedRenderBudget.invalidate(performance.now());
    if (this.royaleInsertion) this.royaleInsertion.suspended = true;
    this.paused = true;
    this.renderer.civicDialogueAllowed=false;this.renderer.civicDialogue?.stop();this.renderer.civicChorus?.stop();this.officerAnnouncements.stop();
    this.renderer.suspendGameplayTiming();
    this.input.setEnabled(false);
    this.pendingKit=undefined;
    this.marches?.pause();
    this.streetKit?.pause();
    this.simulation.pause();
    this.foot.reset();
    this.accumulator = 0;
    this.audio.suspend();
    this.radio.setContext(false, this.settings.volume);
    this.persist();
    this.emit();
  }
  setSettings(patch: Partial<StreetSettings>) {
    if (this.paused) this.pausedRenderBudget.invalidate(performance.now());
    if (this.simulation.body.resting && patch.walkingView && patch.walkingView !== this.settings.walkingView)
      this.simulation.body.resting = false;
    const career=!this.storyPreview&&!this.royalePreview;
    this.settings = loadSettings({getItem:()=>JSON.stringify({...this.settings,...patch})});
    if(career)this.settings.targetFps=careerTargetFps(this.settings.targetFps);
    if (!this.storyPreview&&!this.royalePreview&&Object.hasOwn(patch,'neutralDetailPreference'))
      this.renderer.humans.setNeutralDetailPreference(this.settings.neutralDetailPreference);
    if (patch.quality) this.renderer.setQuality(this.settings.quality);
    if (patch.showPerformance === false) { this.renderer.stopGpuTiming(); this.renderer.suspendCareerBenchmark(); }
    this.renderer.targetFps = this.settings.targetFps;
    this.renderer.settings = this.settings;
    this.renderer.vehicleView = this.settings.drivingView;
    this.simulation.settings.aimAssist = this.settings.aimAssist;
    this.audio.enabled = this.settings.volume > 0;
    this.audio.volume = this.settings.volume;
    try {
      // Keep shared legacy settings intact for story/royale hosts. Career owns
      // its own 50/60 selection; unrelated games' render limits stay unchanged.
      const shared=career?{...this.settings,targetFps:loadSettings(this.storage).targetFps}:this.settings;
      this.storage?.setItem('tirana-streets:street-settings:v1',JSON.stringify(shared));
      if(career&&Object.hasOwn(patch,'targetFps'))this.storage?.setItem(CAREER_FRAME_RATE_KEY,String(this.settings.targetFps));
    } catch {
      this.storageOK = false;
    }
    this.emit();
  }
  receivePack(pack:PackReceipt,accountId:string) {
    // An active mission can be abandoned back to a pre-purchase checkpoint.
    if (this.profile.active || this.state.missionId!==FREE_ROAM.id ||
        !matchesCareerAccount(this.storage,this.owner,accountId)) return false;
    if (this.disposed || this.storyPreview || this.royalePreview || !this.ready ||
        !this.storage || this.state.phase!=='active' || !this.paused) return false;
    const previous=this.profile;
    const success=saveCareerPack(this.state.players.local,previous,pack,()=>{
      this.persist();
      return this.storageOK;
    });
    if (!success) this.profile=previous;
    this.emit();
    return success;
  }
  grantWeapons(ids: string[],accountId:string) {
    if (this.disposed || !matchesCareerAccount(this.storage,this.owner,accountId)) return;
    for (const id of ids) {
      const w=WEAPON_BY_ID.get(id);if(!w||id==='fpsGunAttack')continue;
      this.ownedWeapons.add(id);
      this.state.players.local.inventory[id] ||= {ammo:w.category==='equipment'?0:w.magazine,reserve:Math.min(reserveCapacity(w),w.magazine*6)};
    }
    this.emit();
  }
  radioAction(action: string) {
    if(this.disposed || this.paused || !this.state.players.local.carId) return;
    this.radio.setContext(true, this.settings.volume);
    if(action==='next')this.radio.next();
    else if(action==='previous')this.radio.next(-1);
    else if(action==='toggle')this.radio.toggle();
    else this.radio.select(action);
    this.emit();
  }
  setRadioVolume(volume: number) {
    this.radio.setVolume(volume);
    this.emit();
  }
  economyAction(action: EconomyAction, id: string, amount?: number, weapon?: string) {
    if (this.storyPreview) return false;
    if (this.disposed || !this.ready) return false;
    const success = this.simulation.economy.transact(action,id,amount,weapon);
    this.persist();
    this.emit();
    return success;
  }
  openWallet() {
    if (this.storyPreview) return;
    this.pause();
    window.location.assign('/wallet');
  }
  levelCamera() {
    if(!this.ready || this.paused || this.disposed || this.graphicsError) return;
    this.renderer.pitch=0;
  }
  cycleCamera() {
    if(this.state.players.local.aircraftId){
      this.simulation.flight.view=this.simulation.flight.view==='pilot'?'chase':'pilot';
      this.emit();return;
    }
    const key=this.state.players.local.carId?'drivingView':'walkingView';
    if(key==='drivingView'){
      const modes=['chase','wide','cockpit'] as const;
      this.setSettings({drivingView:modes[(modes.indexOf(this.settings.drivingView)+1)%modes.length]});
    }else{
      const modes=['shoulder','wide','eyes'] as const;
      this.setSettings({walkingView:modes[(modes.indexOf(this.settings.walkingView)+1)%modes.length]});
    }
  }
  // A valid Career swap can interrupt reload or a previous equip animation.
  // Vaults, car doors and other committed actions keep ownership of the hands.
  private get blocksGearSwap() {
    const {body,streetKitOnly}=this.simulation;
    return !!body.action && (!streetKitOnly || (body.action.kind!=='reload' && body.action.kind!=='equip'));
  }
  carryWeapon(index:number,id:string) {
    const p=this.state.players.local;
    if(this.simulation.playerWeaponsBlocked||this.storyPreview||this.disposed||!this.ready||this.paused||p.health<=0||p.finished||p.failed||
       this.simulation.lanaSki?.current||this.simulation.arrest.locked||this.simulation.arrest.resisting||
       this.blocksGearSwap||p.carId||p.aircraftId)return false;
    const assigned=this.simulation.streetKitOnly ? assignCareerSlot(p,index,id) : assignCarriedSlot(p,index,id,WEAPON_BY_ID);
    if (!assigned) return false;
    return this.action(`equip:${id}`);
  }
  private get allowRest() {
    return !this.storyPreview && !this.royalePreview && this.renderer.thirdPersonOnFoot;
  }
  action(action: string, targetId?: string | null) {
    if (this.marches?.active?.escorted) return false;
    if (this.marches?.joined && /^(?:equip:|buy:|aim$|guard$|punch$|kick$|reload$|holster$|fire$)/.test(action)) return false;
    if (this.simulation.streetKitOnly && action==='flight-lock') return false;
    if (this.simulation.playerWeaponsBlocked && /^(?:equip:|buy:|aim$|reload$|holster$|fire$|detonate$)/.test(action)) return false;
    if (this.storyPreview && /^(buy:|equip:)/.test(action)) return false;
    if (this.disposed || !this.ready) return false;
    if(action==='royale-cue-ally'){
      if(!this.royaleMatch||this.paused||this.renderer.royaleReplay)return false;
      if(!this.royaleMatch.cueAlly())return false;
      this.emit();return true;
    }
    if(action==='royale-supply'){
      if(!this.royaleMatch||this.royaleMatch.snapshot().result||this.paused)return false;
      if(!this.royaleSupply.claim(this.simulation.player,this.simulation.body))return false;
      this.renderer.noteRoyalePickup(this.state,this.state.elapsed);
      this.renderer.setRoyaleSupply(undefined);this.emit();return true;
    }
    if(action==='royale-grenade'){
      if(!this.royaleMatch||this.royaleMatch.snapshot().result||this.paused)return false;
      const accepted=this.royaleGrenades.use(this.simulation);
      if(accepted)this.emit();
      return accepted;
    }
    if (
      /^(buy:|equip:)/.test(action) ||
      (this.paused && action === 'holster')
    ) {
      if (this.simulation.lanaSki?.current || this.simulation.arrest.locked || this.simulation.arrest.resisting ||
          (action.startsWith('equip:') ? this.blocksGearSwap : this.simulation.body.action) || this.state.players.local.carId || this.state.players.local.aircraftId)
        return false;
      const p=this.state.players.local;
      if(p.health<=0||p.finished||p.failed)return false;
      if(action.startsWith('equip:')){
        const id=action.slice(6);
        // The arsenal may select owned gear outside the quick rail. This
        // deliberately replaces one slot, never creates a fourth carry item.
        if(id&&!carryEligible(id,p.inventory,WEAPON_BY_ID))return false;
        if(id&&!canSelectCarriedItem(p,id,WEAPON_BY_ID)){
          const slots=p.carriedSlots||[];
          const empty=slots.indexOf(null), selected=slots.indexOf(p.weapon);
          if(!assignCarriedSlot(p,empty>=0?empty:selected>=0?selected:slots.length-1,id,WEAPON_BY_ID))return false;
        }
      }
      const item=action.startsWith('buy:')?action.slice(4):'';
      if(WEAPON_BY_ID.has(item)&&!this.state.players.local.inventory[item])return false;
      if(this.simulation.body.resting)this.simulation.body.resting=false;
      interact(this.state, 'local', action);
      if (this.simulation.streetKitOnly && action.startsWith('equip:')) {
        this.simulation.body.action=null;
        this.simulation.body.guard=this.simulation.body.aim=false;
      }
      if (this.paused) this.pausedRenderBudget.invalidate(performance.now());
      this.simulation.body.combat = this.state.players.local.weapon
        ? 'ready'
        : 'unarmed';
      this.persist();
      this.emit();
      return true;
    }
    if (this.paused) return false;
    if(action==='camera'){this.cycleCamera();return true;}
    if(action==='flight-lock'){const result=this.simulation.flight.toggleLock();this.emit();return result;}
    if(action==='radio-next'||action==='radio-previous'||action==='radio-toggle'){this.radioAction(action.slice(6));return true;}
    const priorCraft=this.simulation.lanaSki?.current;
    const result = this.simulation.execute(
      action === 'vehicle' ? 'interact' : action,
      targetId, this.allowRest
    );
    if(result&&priorCraft!==this.simulation.lanaSki?.current){
      this.input.releaseAll();
      this.renderer.yaw=this.simulation.lanaSki?.current?.heading??this.simulation.body.yaw;
      this.renderer.pitch=0;
      this.routeAt=-Infinity;this.updateNavigation();
    }
    this.emit();
    return result;
  }
  replayRoyaleElimination(){
    if(!this.royalePreview||!this.paused||!this.ready||this.disposed||document.hidden||this.graphicsError||!this.royaleMatch?.snapshot().playerEliminated)return false;
    if(!this.royaleReplay.replayOnce())return false;
    this.renderer.royaleReplay=this.royaleReplay.frame();
    this.pausedRenderBudget.invalidate(performance.now());
    this.emit();return true;
  }
  stopRoyaleReplay() {
    if(!this.royaleReplay.frame())return;
    this.royaleReplay.stop();
    this.renderer.royaleReplay=undefined;
    this.pausedRenderBudget.invalidate(performance.now());
    this.emit();
  }
  private walletVersion=0;
  wallet?:WeaponStoreAccount;
  private refreshWallet = () => {
    if (this.disposed || document.hidden) return;
    const version=++this.walletVersion;
    if (this.owner) void loadWeaponStoreAccount().then(account=>{
      if (version===this.walletVersion) this.syncWallet(account);
    }).catch(()=>{
      if (!this.disposed && version===this.walletVersion) {
        this.wallet=undefined;
        this.emit();
      }
    });
  };
  syncWallet(account:WeaponStoreAccount) {
    if (this.disposed || !matchesCareerAccount(this.storage,this.owner,account.accountId)) return;
    this.walletVersion++;
    this.wallet=account;
    const data=this.simulation.economy.data;
    for (const site of ECONOMY_PROPERTIES) {
      if (account.cityBusinesses?.[site.id]===1 && !data.owned.includes(site.id)) {
        data.owned.push(site.id);
        data.stash[site.id]={};
      }
    }
    this.grantWeapons(account.ownedWeaponIds,account.accountId);
  }
  private marches?:CareerDistricts;
  private streetKit?:CareerKit;
  private loadingKit=false;
  private retryKitAt=0;
  // Only free roam loads item physics. The Three.js layer is deferred until
  // actual use, and no microphone, account inventory or wallet is involved.
  private prepareStreetKit() {
    if (this.streetKit || this.loadingKit || Date.now()<this.retryKitAt) return;
    this.loadingKit=true;
    void import('./city/CareerKit').then(({CareerKit})=>{
      if (this.disposed || !this.simulation.streetKitOnly) return;
      const bag=this.streetKit=new CareerKit(this.renderer);
      this.simulation.streetKit=bag;
      if (this.marches?.joined && this.marches.active) {
        const m=this.marches.active;
        bag.kit=m.kit;
        Object.assign(bag.ammo,m.state.duel.player.ammo);
        m.state.duel.player.ammo=bag.ammo;
      }
      if (!this.paused) bag.resume(this.settings.volume);
    }).catch(error=>{
      this.retryKitAt=Date.now()+30000;
      console.warn('[tirana] Street items unavailable',error);
    }).finally(()=>{this.loadingKit=false;});
  }
  toggleStreetKit() {
    const bag=this.streetKit;
    if (!bag || this.paused || this.disposed || this.marches?.joined) return;
    if (bag.active) this.holsterStreetKit();
    else if (this.selectMarchKit(bag.kit)) {
      this.input.releaseButton('fire');
      this.simulation.intent.fire=false;
      this.simulation.body.aim=this.simulation.body.guard=false;
    }
    this.emit();
  }
  private holsterStreetKit() {
    this.pendingKit=undefined;
    this.streetKit?.holster();
    this.simulation.syncPlayerWeapons();
    this.input.releaseButton('fire');
    this.simulation.intent.fire=false;
  }
  private cityMarkers?:CityMarkers;
  private cityAt = -Infinity;
  private cityState?:State;
  private updateDistricts() {
    if (this.royalePreview || this.storyPreview) return;
    this.prepareStreetKit();
    if (this.state.missionId !== FREE_ROAM.id) {
      if (this.cityMarkers) this.cityMarkers.group.visible = false;
      if (this.cityState) applyCityTraffic(this.cityState, []);
      this.cityState = undefined;
      return;
    }
    if (this.cityState === this.state && this.state.elapsed < this.cityAt) return;
    this.cityAt = this.state.elapsed + .75;
    this.cityState = this.state;
    const now = Date.now();
    this.marches ??= new CareerDistricts(this.renderer);
    const events=this.marches.sync(openCityEvents(now,this.profile.city),this.state.players.local);
    if (this.destination?.id?.startsWith('march-')) {
      const target=this.marches.joined ? this.marches.active?.target() : undefined;
      if (this.destination.id===target?.id && target) {
        if (meters(target,this.destination)>1) Object.assign(this.destination,target);
      } else if (!events.some(event=>event.id===this.destination?.id)) {
        this.destination=null;
        this.routeRefresh.clear();
        this.routeAt=-Infinity;
      }
    }
    applyCityTraffic(this.state, events);
    updateHosts(this.state, CITY_VENUES, now, events, hosts);
    if (!this.cityMarkers) {
      this.cityMarkers = new CityMarkers();
      this.renderer.scene.add(this.cityMarkers.group);
    }
    this.cityMarkers.group.visible = true;
    this.cityMarkers.update(this.state.players.local,events);
  }
  /** Automatic, fictional civic/casual dialogue is presentation-only and
   * never speaks during combat, custody, a mission or an active march. */
  private canPresentCivicDialogue(){
    const sim=this.simulation,p=this.state.players.local;
    return this.ready&&!this.disposed&&!this.paused&&!this.graphicsError&&!document.hidden&&
      this.state.mode==='solo'&&!this.storyPreview&&!this.royalePreview&&!this.profile.active&&
      this.state.missionId===FREE_ROAM.id&&this.state.phase==='active'&&p.health>0&&!p.finished&&!p.failed&&
      !p.wanted&&!p.arrest&&!this.marches?.active&&!sim.economy.robbery&&!sim.economy.blockedReason&&
      sim.body.interaction==='free'&&!sim.body.action&&!sim.body.aim&&!sim.intent.fire&&
      !p.carId&&!p.aircraftId&&!sim.lanaSki?.current&&sim.body.grounded&&(!p.weapon||p.weapon==='punch');
  }
  get canSaveCity() { return this.storageOK; }
  get canVisit() {
    const sim = this.simulation, p = this.state.players.local;
    return this.ready && !this.disposed && !this.storyPreview && !this.royalePreview &&
      !this.profile.active && this.state.missionId === FREE_ROAM.id && this.state.phase === 'active' &&
      !sim.economy.blockedReason && !sim.economy.robbery && !sim.lanaSki?.current &&
      sim.body.grounded && Math.abs(sim.body.y-groundHeight(p.x,p.z)) < 1.5 &&
      selectedCareerAccount(this.storage)===this.owner;
  }
  saveVisit(id:string) {
    if (!this.canVisit || !this.paused || visitingVenue(this.state.players.local)?.id !== id) return false;
    this.persist();
    return !!this.profile.explore && this.storageOK;
  }
  cityAction(id:string, action:string) {
    if (!this.canVisit || !this.paused) return false;
    const p=this.state.players.local, venue=nearbyVenue(p);
    if (!venue || venue.id!==id) return false;
    const host=this.state.npcs.find(n=>n.id==='city-host-'+id);
    if (host && host.health<=0) return false;
    if (!actInCity(this.profile.city,p,venue,CITY_VENUES,action,Date.now(),this.wallet?.cityBusinesses)) return false;
    this.persist();
    this.emit();
    return true;
  }
  rallyDelivery(action:'deliver'|'cancel') {
    if (!this.paused || !this.canMarch ||
        !finishRallyDelivery(this.profile.city,this.state.players.local,this.marches?.active,action,Date.now())) return false;
    if (this.destination?.id==='parcel') this.setDestination(null);
    this.persist();
    this.emit();
    return true;
  }
  private get canCarryKit() {
    const sim=this.simulation,p=sim.player;
    // Kit selection is an on-foot action, including during city jobs and
    // inside buildings. District participation keeps its own stricter gate.
    return this.ready && !this.disposed && sim.streetKitOnly && this.state.phase==='active' &&
      p.health>0 && !p.failed && !p.finished && !p.carId && !p.aircraftId && !sim.lanaSki?.current &&
      (!p.arrest || p.arrest.phase==='pursuit') && sim.body.interaction==='free' &&
      !sim.body.resting && !sim.access.travel && !sim.access.binoculars && !sim.access.parachute.open;
  }
  private get canMarch() {
    const p=this.state.players.local;
    return this.canVisit && !p.carId && !p.aircraftId && (!p.arrest || p.arrest.phase==='pursuit') && p.health>0 &&
      !this.simulation.body.resting && !this.simulation.access.binoculars;
  }
  joinDistrict(serial:number) {
    const p=this.state.players.local;
    if (!this.canMarch ||
        !this.marches || this.marches.joined ||
        !openCityEvents(Date.now(),this.profile.city).some(e=>e.serial===serial && e.phase==='riot') ||
        !this.marches.join(serial,p,this.paused,this.settings.volume)) return false;
    this.pendingKit=undefined;
    this.streetKit?.join(this.marches.active!);
    this.simulation.syncPlayerWeapons(true);
    this.input.releaseButton('fire');
    this.simulation.intent.fire=false;
    this.simulation.body.aim=this.simulation.body.guard=false;
    if (this.destination?.id===this.marches.active?.event.id && this.destination)
      this.setDestination(this.marches.active!.target());
    this.persist();
    this.emit();
    return true;
  }
  leaveDistrict() {
    if (!this.marches?.joined) return;
    this.pendingKit=undefined;
    this.streetKit?.leave(this.marches.active);
    this.marches.leave(true);
    this.afterDistrict();
  }
  private afterDistrict() {
    this.refreshCareerWeapons();
    this.cityAt=-Infinity;
    this.input.releaseButton('fire');
    if (this.destination?.id?.startsWith('march-target-')) this.setDestination(null);
    this.persist();
    this.emit();
  }
  marchInput(key:'action'|'guard', held:boolean) {
    if (!this.paused && !this.disposed) this.marches?.active?.input(key,held);
  }
  // Keep just the last thumb press through a committed throw or recovery.
  // A request belongs to this exact bag and cannot follow a district change.
  private pendingKit?:{owner:object;kind:string};
  private finishKitSwap() {
    const pending=this.pendingKit;
    if (!pending) return;
    const march=this.marches?.joined ? this.marches.active : undefined;
    const owner=march ?? (this.streetKit?.active ? this.streetKit : undefined);
    if (owner!==pending.owner || march?.escorted || march?.state.session?.field?.player.rescue) {
      this.pendingKit=undefined;
      return;
    }
    if (!(march ? march.state.duel : this.streetKit?.duel)?.player.action)
      this.selectMarchKit(pending.kind);
  }
  selectMarchKit(kind:string) {
    this.pendingKit=undefined;
    if (this.paused || this.disposed) return false;
    if (this.marches?.joined) {
      const march=this.marches.active;
      if (!march || march.escorted || march.state.session?.field?.player.rescue) return false;
      const action=march.state.duel.player.action;
      if (!action || action.phase==='wind') return !!march.select(kind);
      this.pendingKit={owner:march,kind};
      return true;
    }
    if (!this.canCarryKit || !this.streetKit) return false;
    if (this.streetKit.active && this.streetKit.duel.player.action?.spent) {
      this.pendingKit={owner:this.streetKit,kind};
      return true;
    }
    if (!this.streetKit.select(kind)) return false;
    this.simulation.syncPlayerWeapons();
    return true;
  }
  private stepSimulation(dt: number) {
    const p = this.state.players.local;
    const joined=this.marches?.joined ? this.marches.active : undefined;
    this.updateDistricts();
    const marches=this.marches;
    if (marches?.active) marches.before(p);
    // Read one immutable frame snapshot for movement and civilian traffic.
    // Only the existing solo Career owns a local climate.
    if(this.trafficSeed!==undefined && this.state.mode==='solo'){
      this.state.careerWeather=this.simulation.weather=this.renderer.atmosphere.current;
      this.simulation.careerLawnAt=this.renderer.details.ground.careerLawnAt;
    }
    this.simulation.step(dt);
    if (marches?.active) {
      const height=Math.abs(this.simulation.body.y-groundHeight(p.x,p.z));
      const entering=marches.walkIn(this.simulation,height);
      if (entering!==undefined) this.joinDistrict(entering);
      const result=marches.step(this.simulation,dt,height);
      if (result && this.owner===selectedCareerAccount(this.storage) &&
          resolveEvent(this.profile.city,result)) {
        this.persist();
        this.cityAt=-Infinity;
        this.updateDistricts();
      }
    }
    if (!marches?.active && this.cityState===this.state) marches?.step(this.simulation,dt,0);
    if (joined && !marches?.joined) {
      this.streetKit?.leave(joined);
      this.afterDistrict();
    }
    this.streetKit?.step(this.simulation,dt);
    if (this.pendingKit) this.finishKitSwap();
    if(this.royalePreview){
      if(!this.royaleMatch&&this.royaleAnchor&&this.simulation.body.grounded&&!this.simulation.access.parachute.open){
        this.input.releaseChute();
        this.royaleMatch=new RoyaleMatch3D(this.simulation,{x:p.x,z:p.z},{avatars:ROYALE_HUMANS.map(a=>a.id),mode:this.royaleQueueMode});
        this.royaleMatch.onPlayerEliminatedBy=(bot:NPC)=>{
          this.royaleReplay.start(this.state.elapsed,{x:p.x,y:this.simulation.body.y,z:p.z},bot);
          this.renderer.royaleReplay=this.royaleReplay.frame();
        };
      }
      if(this.royaleMatch){
        this.royaleReplay.capture(this.state.elapsed,{x:p.x,y:this.simulation.body.y,z:p.z},this.state.npcs);
        this.royaleGrenades.step(this.simulation);
        this.royaleMatch.step(dt);
        const snapshot=this.royaleMatch.snapshot();
        const {elapsed,result}=snapshot;
        if(!result)this.royaleSupply.step(elapsed,this.royaleMatch.zone(),WORLD.roads,this.simulation.world,groundHeight,p);
        this.renderer.setRoyaleRelay(result||p.health<=0?null:snapshot.relay);
        this.renderer.setRoyaleSupply(result||p.health<=0?undefined:this.royaleSupply.view(elapsed,p,this.simulation.body));
        if(snapshot.playerEliminated||result){
          const receipt=this.weeklyRoyaleRun;
          this.weeklyRoyaleRun=undefined;
          if(receipt)settleRoyaleWeekly(receipt,{source:'match-end',landed:true,playerId:p.id,snapshot});
          this.pause();return;
        }
      }
    }
    const car = p.carId
      ? this.state.cars.find((c) => c.id === p.carId)
      : undefined;
    this.s65Trip?.step(car, dt);
    if (STREET_DETAILS.posts.length) {
      if (!p.aircraftId && !car && collideDetailPosts(p,.34)) p.speed=0;
      for (const n of this.state.npcs)
        if (n.motion !== 'drive') collideDetailPosts(n, 0.34);
    }
    for (const event of this.simulation.events) {
      if (event.id <= this.eventAt) continue;
      this.eventAt = event.id;
      if(event.kind==='loot')this.renderer.noteRoyalePickup(this.state,event.at);
      const cue=arcadeActionCue(event,p.weapon,WEAPON_BY_ID.get(event.weapon??p.weapon)?.category);
      if(cue)this.arcadeCue={kind:cue,id:++this.arcadeCueSequence,until:this.state.elapsed+.44};
      if(event.kind==='arrest-complete'){
        if(this.simulation.dispatch)
          this.profile.dispatch=normalizeDispatch(this.simulation.dispatch.data);
        this.profile.economy = this.simulation.economy.snapshot();
        this.profile.worldPickups = capturePickupState(this.simulation);
        this.profile=campaign.saveExplore({...this.profile,active:null},p);
        this.newRun(FREE_ROAM.id,'normal');
        const station=event.station??POLICE_STATION;
        const released=this.state.players.local;released.x=station.x;released.z=station.z;released.weapon='';released.wanted=0;
        this.simulation.body.y=this.simulation.world.surface(released.x,released.z)+.08;
        this.simulation.body.combat='unarmed';this.simulation.body.notice=station.name+' · Je liruar';
        this.input.releaseAll();this.persist();this.emit();return;
      }
      if (event.kind === 'checkpoint') {
        if(event.targetId?.startsWith('dispatch:')) {
          this.routeAt=-Infinity;
          this.audio.cue(true);
        }
        this.persist();
      }
      if (event.kind === 'enter') {
        this.renderer.yaw = this.simulation.body.yaw;
        this.renderer.pitch = 0;
        this.input.releaseAll();
      }
      if (event.kind === 'shot' && !this.simulation.body.aim)
        this.renderer.pitch = Math.min(
          1.3,
          this.renderer.pitch + 0.012 * this.settings.shake
        );
      if (event.kind === 'dead' || event.kind === 'arrest-down')
        this.input.releaseAll();
      if (event.kind === 'arsenal' && !this.simulation.playerWeaponsBlocked) {
        this.pause();
        this.openPanel('arsenal');
      }
      if (event.kind === 'economy') {
        this.pause();
        this.openPanel('economy');
      }
      this.audio.street(event.kind,event.at);
    }
  }
  private rubberFocus() {
    const p=this.state.players.local;
    if (!this.marches?.joined || this.royalePreview || this.storyPreview ||
        this.paused || !this.ready || document.hidden || this.graphicsError ||
        p.carId || p.aircraftId || p.health<=0) return null;
    return incomingRound(this.marches.active,this.state.mode,this.renderer.calmRoundView);
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    const delta = this.last
      ? Math.min(0.15, Math.max(0, (now - this.last) / 1000))
      : 0;
    this.last = now;
    const dt=roundClock(this.rubberFocus(),delta);
    const p = this.state.players.local;
    if (!this.paused && this.ready) {
      if (this.simulation.body.resting && !this.allowRest) this.simulation.body.resting = false;
      const intent=this.input.readStreet(this.renderer.yaw, this.renderer.pitch, !!p.carId,
          this.royalePreview&&this.simulation.access.parachute.royale===true&&this.simulation.access.parachute.open);
      this.streetKit?.filter(intent);
      this.marches?.filter(intent);
      this.simulation.setIntent(intent);
      const budget = fixedStepBudget(this.accumulator, dt);
      this.accumulator = budget.remainder;
      // A high cap alone is not evidence of a high-refresh display. Keep
      // direct presentation at 60 Hz and on stalls, menus and replays.
      const eligible = this.settings.targetFps>60 && dt===delta &&
        this.state.mode==='solo' && this.state.phase==='active' &&
        !this.storyPreview && !this.royalePreview && !this.marches?.joined && !document.hidden;
      if (!eligible) this.foot.reset();
      const smooth = eligible && this.foot.pace(delta);
      for (let step = 0; step < budget.steps && !this.paused; step++) {
        if (smooth && step===budget.steps-1)
          this.foot.begin(this.simulation,this.settings.walkingView,budget.step);
        this.stepSimulation(budget.step);
      }
      if (this.state.phase === 'finished'&&!this.royalePreview) {
        const complete = campaign.resolve(this.profile, this.state, 'local');
        if (complete) {
          this.profile = complete;
          campaign.apply(p, this.profile.loadout);
          this.audio.cue(true);
          this.lastResult={title:MISSIONS.find(m=>m.id===this.state.missionId)?.title||'Job',message:this.state.message};
          this.switchMission(FREE_ROAM.id,'normal',true);
        }
        this.pause();
        this.openPanel('journal');
      }
      if (!this.paused) {
        this.radio.setContext(!!p.carId && p.health>0, this.settings.volume);
        const audibleCar=p.health>0&&p.carId ? this.state.cars.find(c=>c.id===p.carId) : undefined;
        this.audio.updateSoloVehicle(audibleCar);
        this.audio.updateSoloAmbience(this.state, p, this.simulation.body.y, this.renderer.atmosphere.current);
        this.audio.city(this.state, p, dt, this.renderer.yaw, this.simulation.body.grounded, this.simulation.body.y);
      }
      if (!this.royalePreview && now - this.routeAt > 750) {
        this.updateNavigation();
        this.routeAt = now;
      }
    }
    if(this.royaleInsertion&&!this.royaleInsertion.suspended&&this.ready&&!document.hidden&&!this.graphicsError){
      const shot=advanceRoyaleInsertion(this.royaleInsertion,dt);
      this.renderer.royaleInsertion=shot;
      // Keep nearby scene content loaded under the aircraft, without running the motor.
      Object.assign(p,{x:shot.x,z:shot.z});
      this.simulation.body.y=shot.y;
      if(shot.autoJump)this.jumpRoyaleInsertion();
    }
    if(this.renderer.royaleReplay&&this.ready&&!document.hidden&&!this.graphicsError){
      this.royaleReplay.step(dt);
      this.renderer.royaleReplay=this.royaleReplay.frame();
      if(!this.renderer.royaleReplay){
        this.pausedRenderBudget.invalidate(now);
        this.emit();
      }
    }
    // Text-only notices follow simulation phases, without scanning every
    // NPC for an audio source during a pursuit or a march.
    const arrest=p.arrest,showOfficerNotice=this.ready&&!this.paused&&!this.disposed&&!this.graphicsError&&!document.hidden&&
      this.state.mode==='solo'&&!this.storyPreview&&!this.royalePreview&&this.state.phase==='active'&&p.health>0;
    const officerPhase=showOfficerNotice&&(arrest?.phase==='escort'||arrest?.phase==='transport')?'custody':
      showOfficerNotice&&(arrest?.phase==='pursuit'||this.marches?.joined)?'warning':null;
    this.officerAnnouncements.update(officerPhase,this.state.elapsed);
    this.renderer.civicDialogueAllowed=this.canPresentCivicDialogue();
    if(!this.renderer.civicDialogueAllowed){if(this.renderer.civicDialogue?.caption)this.renderer.civicDialogue.stop();this.renderer.civicChorus?.stop();}
    this.renderDelta = Math.min(.15, this.renderDelta + dt);
    if (this.ready && !document.hidden && !this.graphicsError) {
      const canvas = this.renderer.renderer.domElement;
      const fps = this.clubDraw ? 30 : this.paused&&(!this.royaleInsertion||this.royaleInsertion.suspended)&&!this.renderer.royaleReplay
        ? this.pausedRenderBudget.rate(now, canvas.width, canvas.height)
        : this.settings.targetFps;
      if(!this.storyPreview&&!this.royalePreview&&!this.paused&&!this.clubDraw&&this.settings.showPerformance&&fps===60)
        this.renderer.recordCareerBenchmarkCallback(now);
      if (this.renderPacer.shouldRender(now, fps, this.storyPreview || this.royalePreview ? 'timer' : 'raf')) {
        if(this.clubDraw && this.paused) this.clubDraw(this.renderer.renderer, this.renderDelta);
        else {
          const dt=this.paused ? 0 : this.renderDelta;
          // Resample after simulation so a dodge, impact or exit takes
          // effect on the very next visible frame.
          this.renderer.incomingRound=this.rubberFocus();
          this.marches?.draw(dt);
          this.streetKit?.draw();
          this.renderer.footPose = dt>0 && this.settings.targetFps>60 && !this.marches?.joined
            ? this.foot.sample(this.simulation,this.settings.walkingView,this.accumulator) : undefined;
          this.renderer.render(this.state,'local',dt,false);
        }
        this.renderDelta = 0;
      }
    }
    // Pause, pagehide, context loss and explicit actions already flush progress.
    // Do not clone the checkpoint or write synchronous storage behind menus.
    if (this.ready && !this.paused && !document.hidden && now - this.saveAt > 5000) {
      this.persist();
      this.saveAt = now;
    }
    if (now - this.uiAt > 100) {
      this.emit();
      this.uiAt = now;
    }
    this.raf = requestAnimationFrame(this.loop);
  };
  private emit() {
    const actions=this.simulation.resolve(this.allowRest);
    const match=this.royaleMatch,royale=match?.snapshot();
    this.publish({
      civicDialogue:this.renderer.civicChorus?.caption??this.renderer.civicDialogue?.caption,
      officerNotice:this.officerAnnouncements.caption,
      streetBag:this.streetKit?.status(),
      kitAvailable:!!this.streetKit && this.canCarryKit,
      playerWeaponsBlocked:this.simulation.playerWeaponsBlocked,
      march:this.marches?.status(this.state.players.local,this.canMarch),
      economy: this.simulation.economy,
      radio: this.radio.snapshot(),
      profile: this.profile,
      lastResult:this.lastResult,
      state: this.state,
      paused: this.paused,
      ready: this.ready,
      royaleWeather:this.renderer.royaleWeatherName,
      insertion:this.royaleInsertion?sampleRoyaleInsertion(this.royaleInsertion):undefined,
      royaleGlide:this.royalePreview&&this.simulation.access.parachute.royale&&this.simulation.access.parachute.open
        ?{altitude:Math.max(0,Math.round(this.simulation.body.y-this.simulation.world.surface(this.simulation.player.x,this.simulation.player.z,this.simulation.body.y)))}:undefined,
      royale,
      royaleZone:match?.zone(),
      royaleZoneBrief:match?.zoneBrief(),
      royaleSupply:royale?this.royaleSupply.view(royale.elapsed,this.simulation.player,this.simulation.body):undefined,
      royaleReplay:this.renderer.royaleReplay?{impact:this.renderer.royaleReplay.impact}:undefined,
      royaleCanReplay:this.royaleReplay.canReplay(),
      royaleGrenades:royale?{remaining:this.royaleGrenades.remaining,
        enabled:!this.paused&&!royale.result&&this.royaleGrenades.canUse(this.simulation)}:undefined,
      graphicsError: this.graphicsError,
      route: this.simulation.lanaSki?.current?this.simulation.lanaSki.returnRoute():this.route,
      destination: this.destination,
      routeNotice: this.routeNotice,
      fps: this.renderer.observedFps,
      storageOK: this.storageOK,
      assetErrors: [
        ...this.renderer.residentialAssetErrors,
        ...this.renderer.collectionFleet.errors.values(),
        ...this.renderer.humans.errors,
        ...this.renderer.bodyRig.errors,
        ...this.renderer.details.civic.errors,
        ...this.renderer.details.dajti.errors
      ],
      actions,
      body: { ...this.simulation.body },
      objective: this.simulation.objective(),
      settings: { ...this.settings },
      metrics: { ...this.renderer.metrics },
      arcadeCue: !this.paused&&this.arcadeCue&&this.state.elapsed<this.arcadeCue.until?this.arcadeCue:undefined
    });
  }
  dispose() {
    this.renderer.civicDialogue?.dispose();this.renderer.civicChorus?.dispose();this.officerAnnouncements.dispose();
    if (this.disposed) return;
    this.persist();
    this.disposed = true;
    this.initialDetailAbort?.abort();
    cancelAnimationFrame(this.raf);
    window.removeEventListener('blur', this.blur);
    window.removeEventListener('pagehide', this.blur);
    document.removeEventListener('visibilitychange', this.visibility);
    this.renderer.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.contextLost
    );
    window.removeEventListener('tpgBalanceUpdated',this.refreshWallet);
    window.removeEventListener('focus',this.refreshWallet);
    document.removeEventListener('visibilitychange',this.refreshWallet);
    this.input.destroy();
    this.audio.destroy();
    this.radio.dispose();
    this.marches?.dispose();
    this.pendingKit=undefined;
    this.streetKit?.dispose();
    this.streetKit=undefined;
    this.cityMarkers?.dispose();
    this.renderer.destroy();
  }
}
