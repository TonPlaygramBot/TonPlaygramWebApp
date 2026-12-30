import {DriverEncounters} from './driverEncounter.mjs';
import {inActiveProtest} from './neighbourhoodWatch.mjs';
import {equipCarriedItem} from '../shared/carriedLoadout.mjs';
import {MovableBins} from './city/movableBins.mjs';
import {pyramidVisitors,walkVisitor} from './pyramidWalk.mjs';
import {venueObstacles} from './city/venueSites.mjs';
import {planVault, vaultSample, occupiedLanding} from './wallTraversal.mjs';
import {LanaJetSki,LANA_JET_SKI_DOCKS} from './lanaJetSki.mjs';
import {LanaBridgeWalk} from './lanaBridgeWalk.mjs';
import {courierArrival} from './dispatchArrival.mjs';
import {DistrictDispatch} from './districtDispatch.mjs';
import {MarketDelivery} from './marketDelivery.mjs';
import {BuildingAccessSimulation} from './BuildingAccessSimulation.mjs';
import {CityEconomySimulation} from './CityEconomySimulation.mjs';
import {ReneaResponseSimulation} from './ReneaResponseSimulation.mjs';
import {PolicePursuit, isOfficer} from './PolicePursuit.mjs';
import {ArrestSimulation} from './ArrestSimulation.mjs';
import {createMissionDirector, extractionSeconds, operationEscapeSeconds, recoverOperationIntel, updateMissionDirector} from './missionDirectorCore.mjs';
import {operationTarget} from './operationRoute.mjs';
import {npcWeaponPose} from '../shared/npcWeaponPose.mjs';
import {rememberPedestrianThreat} from '../shared/pedestrianBehavior.mjs';
import {ThrowableSimulation} from './ThrowableSimulation.mjs';
import {EquipmentSimulation} from './EquipmentSimulation.mjs';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {vehicleSeparation} from '../shared/trafficSimulation.mjs';
import { collectWeapon } from '../shared/cityPopulation.mjs';
import { reserveCapacity } from '../shared/ammunition.mjs';
import { weaponPose } from './weaponPose.mjs';
import { traceShot, hitMultiplier, tankBetween } from './shotCore.mjs';
import { CrashSimulation } from './CrashSimulation.mjs';
import { CombatSimulation } from './CombatSimulation.mjs';
import { FlightSimulation } from './FlightSimulation.mjs';
import {
  advanceState,
  startSessionMission,
  control,
  collide,
  emptyInput,
  movePlayer,
  MISSIONS,
  FREE_ROAM,
  interact
} from '../shared/engine.mjs';
import { WEAPON_BY_ID } from '../shared/weapons.mjs';
import { completePlayerReload, harm, reportCrime } from '../shared/cityLife.mjs';
import { StreetWorld, direction3 } from './spatialCore.mjs';
import { createBody, stepMotor, cancelActions, jumpBlockedReason, MOTOR } from './playerCore.mjs';
import {
  carPoint,
  entryPoint,
  VEHICLE_ANCHORS,
  exitPoint,
  takeVehicle,
  vehicleAnchors
} from './vehicleCore.mjs';
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const REST_RADIUS = 1.25;
const restFootprint = Array.from({length:8}, (_,i) => [
  REST_RADIUS * Math.cos(i * Math.PI / 4), REST_RADIUS * Math.sin(i * Math.PI / 4)
]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const defaults = {
  x: 0,
  y: 0,
  yaw: 0,
  pitch: 0,
  fast: false,
  brake: false,
  fire: false,
  seq: 1
};
export const TUTORIAL = [
  ['move', 'Move with the left stick'],
  ['look-down', 'Drag to look around your character'],
  ['sprint', 'Toggle SPRINT, then move'],
  ['jump', 'Tap JUMP while moving'],
  ['crouch', 'Tap CROUCH, then stand'],
  ['aim', 'Toggle AIM'],
  ['fire', 'Hold FIRE · drag it to look'],
  ['reload', 'Tap RELOAD'],
  ['enter', 'Look at a nearby car and enter'],
  ['drive', 'Use the pedals and left stick'],
  ['exit', 'Brake to a stop, then exit']
];
/** Owns player intent, action timelines and adapters into the existing city loop.
 * All timers are simulation seconds; presentation never commits gameplay. */
export class StreetSimulation {
  constructor(state, world, {civicWalk=true, streetKitOnly=false}={}) {
    this.state = state;
    // Keep Career's civilian aircraft and unarmed police independent of the
    // local player's loadout. The latter follows the active street closures.
    this.streetKitOnly = streetKitOnly && state.mode === 'solo';
    this.weather = undefined;
    this.careerLawnAt = undefined;
    if (this.streetKitOnly) {
      for (const npc of state.npcs) if (isOfficer(npc)) npc.weapon = null;
    }
    if (world === undefined) {
      world = new StreetWorld(undefined,true,state.mode);
      if (civicWalk && state.mode === 'solo' && state.missionId === FREE_ROAM.id) {
        for (const fixture of venueObstacles(groundHeight)) world.indexSolid(fixture);
      }
    }
    this.world = world;
    if (civicWalk && state.mode==='solo' && state.missionId===FREE_ROAM.id) pyramidVisitors(state,world.pyramid);
    this.body = createBody(state.players.local.heading);
    this.body.y=groundHeight(state.players.local.x,state.players.local.z)+.08;
    this.intent = { ...defaults, yaw: this.body.yaw };
    this.events = [];
    this.eventSeq = 0;
    this.state.pickups ??= [];
    this.claimed = new Set();
    this.approved = -1;
    this.paused = false;
    this.settings = { aimAssist: false };
    this.mission = MISSIONS.find((m) => m.id === state.missionId) || FREE_ROAM;
    this.combat = new CombatSimulation(this);
    if(this.streetKitOnly)this.driverEncounters=new DriverEncounters(this);
    this.crashes = new CrashSimulation(this);
    this.flight = new FlightSimulation(this);
    if(state.mode==='royale-local-3d')this.flight.aircraft=[];
    this.access = new BuildingAccessSimulation(this);
    this.economy = new CityEconomySimulation(this);
    this.lanaSki = civicWalk ? new LanaJetSki(this) : null;
    this.lanaBridgeWalk = civicWalk ? new LanaBridgeWalk() : null;
    this.dispatch = civicWalk && state.mode==='solo' ? new DistrictDispatch() : null;
    this.marketDelivery = civicWalk ? new MarketDelivery() : null;
    this.reneaResponse = new ReneaResponseSimulation(this);
    this.arrest = new ArrestSimulation(this);
    if(this.streetKitOnly)this.bins=new MovableBins(this);
    this.throwables = new ThrowableSimulation(this);
    this.equipment = new EquipmentSimulation(this);
    this.syncPlayerWeapons();
    this.body.combat = this.player.weapon ? 'ready' : 'unarmed';
    this.job = {
      parcel: false,
      vehicleId: null,
      defend: 0,
      stage: 0,
      tutorial: [],
      director: createMissionDirector({lastHealth: this.player.health,lastDamageAt:this.player.lastDamage})
    };
    // This is a local-only report consumed by campaign settlement. Keep the
    // reference in sync after checkpoint restoration, without touching payouts.
    this.state.streetMission = {id: this.mission.id, director: this.job.director};
    this.placeMissionCrew();
    this.hooks = {
      movePlayer: (s, p, dt) => this.move(s, p, dt),
      afterLife: (s, dt) => this.afterLife(s, dt),
      canAdvanceObjective: (s, p, m) => this.canAdvance(p, m),
      life: {
        pursuit: state.mode==='solo' ? new PolicePursuit(this) : undefined,
        managedNPC: (n,dt) => !!n.airDeploying || (n.driverChallenge && this.driverEncounters?.respond(n)) || this.bins?.officer(n,dt) || walkVisitor(n,dt,this.state.elapsed,this.world.pyramid),
        clear: (a, c, cars, ignore) =>
          this.world.clear(
            {
              x: a.x,
              y:
                a.id === 'local'
                  ? this.body.y + this.body.eye
                  : (a.y ?? groundHeight(a.x,a.z)) + 1.55,
              z: a.z
            },
            {
              x: c.x,
              y:
                c.id === 'local'
                  ? this.body.y + this.body.eye
                  : (c.y ?? groundHeight(c.x,c.z)) + 1.55,
              z: c.z
            }, cars, ignore
          ),
        firePlayer: () => this.fire(),
        fireNPC: (n,p,scale) => this.fireNPC(n,p,scale),
        // The city hook runs after injury/traffic handling and before
        // ranged tactics for any hostile actor with an active target.
        officerAction: (n,p,dt,env) => this.streetKitOnly && n.kind==='gang'
          ? this.crewAction(n,p,dt,env) : this.arrest.officer(n,p,dt,env),
        damageAmount: (target, amount, attacker) =>
          this.guardDamage(target, amount, attacker),
        onDamage: (target, attacker) => this.damaged(target, attacker),
        recovering: (n) => state.elapsed < (n.hitUntil || 0),
        track: (n, p) => this.track(n, p)
      }
    };
  }
  get playerWeaponsBlocked() {
    return this.streetKitOnly && (this.marchJoined || !!this.streetKit?.active ||
      inActiveProtest(this.state,this.player));
  }
  // Persist the actual selection even while the protest kit hides it. Choosing
  // hands before visiting a march must leave the player unarmed afterwards.
  get loadoutPlayer() {
    return this.suspendedWeapon ? {...this.player,weapon:this.suspendedWeapon} : this.player;
  }
  syncPlayerWeapons(joined=this.marchJoined) {
    if (!this.streetKitOnly) return;
    this.marchJoined=!!joined;
    const p=this.player,b=this.body,blocked=this.playerWeaponsBlocked;
    if (this.weaponsSuspended!==blocked) {
      this.weaponsSuspended=blocked;
      this.waitForFireRelease ||= this.intent.fire;
      this.intent.fire=false;
      if (p.input) p.input.fire=false;
    }
    if (p.health<=0 || p.arrest && p.arrest.phase!=='pursuit') this.suspendedWeapon='';
    if (blocked) {
      if (p.weapon) this.suspendedWeapon=p.holsteredWeapon=p.weapon;
      p.weapon='';
      p.reloadAt=0;
      if (b.action?.kind==='reload' || b.action?.kind==='equip') b.action=null;
      b.aim=false;
      if (b.combat==='ready'||b.combat==='fire'||b.combat==='aim'||b.combat==='reload') b.combat='unarmed';
    } else if (this.suspendedWeapon && !b.action) {
      if (!p.weapon && equipCarriedItem(p,this.suspendedWeapon,WEAPON_BY_ID)) {
        b.guard=false;
        b.combat='ready';
      }
      this.suspendedWeapon='';
    }
  }
  placeMissionCrew() {
    if (this.streetKitOnly && this.mission.type==='combat') {
      for (const npc of this.state.npcs) if (npc.kind==='gang') npc.weapon=null;
    }
    if(!this.mission.operation)return;
    const center=this.mission.combatZone,placed=[];
    const clear=q=>this.world.clearance({...q,y:groundHeight(q.x,q.z)+.08},1.78,.36)&&placed.every(n=>dist(n,q)>1.4);
    for(const npc of this.state.npcs.filter(n=>/^gang-\d+$/.test(n.id))){
      if(!clear(npc)){
        let target=null;
        for(let radius=2;radius<=30&&!target;radius+=2)for(let i=0;i<16;i++){
          const a=i*Math.PI/8,q={x:center.x+Math.cos(a)*radius,z:center.z+Math.sin(a)*radius};
          if(clear(q)){target=q;break;}
        }
        if(target){npc.x=target.x;npc.z=target.z;}
      }
      placed.push(npc);
    }
  }
  beginMission(id,difficulty='normal',completedJob=false) {
    if(this.player.health<=0 || this.player.arrest || !startSessionMission(this.state,id,difficulty))return false;
    if (this.body.resting) this.body.resting = false;
    this.lanaSki?.returnToBank();
    this.mission=MISSIONS.find(m=>m.id===id)||FREE_ROAM;
    this.dispatch?.clearReadings();
    if(this.marketDelivery){
      this.marketDelivery.leg=null;
      const car=this.mission.type==='free'&&this.state.cars.find(c=>c.id===this.player.carId);
      if(car)this.marketDelivery.enter(car);
    }
    this.placeMissionCrew();
    this.syncPlayerWeapons();
    cancelActions(this.player,this.body);this.approved=-1;
    this.job={parcel:false,vehicleId:this.player.carId||null,defend:0,stage:0,tutorial:[...this.body.tutorial],director:createMissionDirector({lastHealth:this.player.health,lastDamageAt:this.player.lastDamage})};
    this.state.streetMission={id:this.mission.id,director:this.job.director};
    this.body.notice=this.mission.type==='free'
      ? (completedJob ? 'Job complete. The city is yours.' : 'Free roam. Explore Tirana or choose another job.')
      : this.mission.description;
    return true;
  }
  get loot() { return this.state.pickups || []; }
  get player() {
    return this.state.players.local;
  }
  cars() {
    return [...this.state.cars, ...this.state.traffic, ...this.state.units];
  }
  event(kind, data = {}) {
    if (kind === 'shot') this.job.director.shotsFired++;
    this.events.push({
      id: ++this.eventSeq,
      at: this.state.elapsed,
      kind,
      ...data
    });
    if (this.events.length > 64) this.events.shift();
    if (
      TUTORIAL.some((t) => t[0] === kind) &&
      !this.body.tutorial.includes(kind)
    ) {
      this.body.tutorial.push(kind);
      this.job.tutorial = [...this.body.tutorial];
    }
  }
  setIntent(raw) {
    if (!raw.fire) this.waitForFireRelease=false;
    this.intent = {
      ...defaults,
      ...raw,
      fire: !!raw.fire && !this.waitForFireRelease,
      x: clamp(Number(raw.x) || 0, -1, 1),
      y: clamp(Number(raw.y) || 0, -1, 1),
      yaw: Number.isFinite(raw.yaw) ? raw.yaw : 0,
      pitch: clamp(Number(raw.pitch) || 0, -1.48, 1.3)
    };
    if (this.body.resting && (this.intent.x || this.intent.y || this.intent.fire ||
      this.intent.yaw !== this.body.yaw || this.intent.pitch !== this.body.pitch)) this.body.resting = false;
    this.body.yaw = this.intent.yaw;
    this.body.pitch = this.intent.pitch;
    if (this.body.pitch < -0.95) this.eventOnce('look-down');
  }
  eventOnce(kind) {
    if (!this.body.tutorial.includes(kind)) this.event(kind);
  }
  pause() {
    this.paused = true;
    if (this.body.resting) this.body.resting = false;
    cancelActions(this.player, this.body);
    this.intent = { ...defaults, yaw: this.body.yaw, pitch: this.body.pitch };
    control(this.state, 'local', {
      ...emptyInput(),
      seq: this.player.input.seq + 1
    });
  }
  resume() {
    this.paused = false;
    this.intent = { ...defaults, yaw: this.body.yaw, pitch: this.body.pitch };
  }
  eye() {
    return {
      x: this.player.x,
      y: this.body.y + this.body.eye,
      z: this.player.z
    };
  }
  step(dt) {
    if (this.paused) return;
    this.syncPlayerWeapons();
    control(this.state, 'local', {
      ...this.intent,
      fire: !this.lanaSki?.current&&this.intent.fire,
      seq: this.player.input.seq + 1
    });
    advanceState(this.state, dt, this.hooks);
    if (this.body.resting && !this.canRest()) this.body.resting = false;
  }
  lawnSaturation(p) {
    const w=this.weather,b=this.body;
    if (!w || !this.careerLawnAt || !this.streetKitOnly || this.mission.type!=='free' ||
        !b.grounded || b.crouched || b.crouchWanted || b.aim || b.guard || b.action || b.resting ||
        b.interaction!=='free' || b.jumpUntil>=this.state.elapsed || this.intent.fire ||
        this.access.binoculars || this.access.parachute.open || this.marchJoined ||
        this.streetKit?.active || this.arrest.locked || this.arrest.resisting ||
        !(p.speed>MOTOR.run+.1 || (this.intent.fast || b.sprint) && p.speed>MOTOR.walk)) return 0;
    // Snow and hail give less purchase than a shower. A dry or elevated
    // route never queries polygons, even if a park exists below a bridge.
    const saturation=Math.min(1,Math.max(.8*(w.rain||0),w.snow||0,.9*(w.hail||0)));
    if (saturation<=.025 || Math.abs(b.y-groundHeight(p.x,p.z)-.08)>.08) return 0;
    return this.careerLawnAt(p.x,p.z) ? saturation : 0;
  }
  move(s, p, dt) {
    const b = this.body;
    if (p.id !== 'local') {
      movePlayer(s, p, dt);
      return;
    }
    if (b.lawnSkid && (this.arrest.movementLocked || this.lanaSki?.current || p.aircraftId ||
        p.carId || p.health<=0 || p.failed || p.finished || this.access.travel || this.access.parachute.open))
      b.lawnSkid=0;
    if (this.arrest.movementLocked) {p.speed=0;return;}
    if(this.lanaSki?.current){
      if(p.health<=0||p.failed||p.finished)this.lanaSki.returnToBank();
      else {this.lanaSki.step(dt);return;}
    }
    if (p.aircraftId) { this.flight.step(dt); return; }
    if (p.health <= 0 || p.failed || p.finished) {
        this.access.reset();
      if (b.interaction !== 'dead') {
        cancelActions(p, b);
        b.interaction = 'dead';
        this.event('dead');
      }
      return;
    }
    if (b.interaction === 'dead') {
      cancelActions(p, b);
      b.interaction = 'free';
      b.y = groundHeight(p.x,p.z)+0.08;
      b.vy = 0;
      b.grounded = true;
      this.event('respawn');
    }
    if (!this.arrest.locked && !this.arrest.resisting && this.access.step(dt)) return;
    if (p.carId) {
      b.interaction = b.action?.kind === 'exiting' ? 'exiting' : 'driving';
      const car=s.cars.find(c=>c.id===p.carId);
      const steps=Math.max(1,Math.ceil(Math.abs(car?.speed||0)*dt/.35));
      for(let i=0;i<steps&&p.carId;i++)movePlayer(s,p,dt/steps,(a,c,n)=>this.crashes.impact(a,c,n),s.mode==='solo'?this.world.impacts:undefined);
      if (Math.abs(p.speed) > 2) this.eventOnce('drive');
      b.y = groundHeight(p.x,p.z)+0.08;
      return;
    }
    this.bins?.push(dt);
    stepMotor(
      s,
      p,
      b,
      this.intent,
      dt,
      this.world,
      (k) => this.eventOnce(k),
      (amount) => this.damage(p, amount, p),
      this.lawnSaturation(p)
    );
    // Movement precedes the shared reload and fire hooks in this tick.
    this.syncPlayerWeapons();
    if (!this.arrest.locked && this.intent.fire && !p.weapon) this.startMelee('punch');
  }
  afterLife(s, dt) {
    this.combat.step(dt);
    this.driverEncounters?.cleanup();
    this.throwables.step(dt);
    this.equipment.step(dt);
    if(s.mode==='royale-local-3d'){
      // The city lifecycle is off in this mode, so drive only match equipment.
      s.effects=s.effects.filter(e=>s.elapsed-e.at<.7);
      const p=this.player;
      if(p.health>0 && !p.failed && !p.finished){
        completePlayerReload(p,s.elapsed);
        if(this.intent.fire && this.body.grounded && !p.aircraftId)this.fire();
      }
    }else{
      this.arrest.step(dt);
      this.bins?.step();
      this.economy.step(dt);
      if(this.mission.type==='free' && this.dispatch?.active?.stage) {
        const player=this.player;
        this.dispatch.tick(dt,player,player.carId ? s.cars.find(c=>c.id===player.carId) : null);
      }
      // Only the original ground roster responds. The helicopter would
      // otherwise keep replacing casualties with new armed crews.
      if (!this.streetKitOnly) this.reneaResponse.step(dt);
    }
    if(this.arrest.locked){this.lanaSki?.returnToBank();return;}
    const p = this.player,
      b = this.body;
    if (p.health <= 0 || p.failed) return;
    if (b.action) {
      const a = b.action,
        t = s.elapsed - a.start;
      if (a.kind === 'punch' || a.kind === 'kick') {
        if (t >= a.active && !a.committed) {
          a.committed = true;
          this.melee(a);
        }
      }
      if (a.kind === 'vault' && t < a.duration && a.from) {
        const next = vaultSample(a, t / a.duration);
        if (this.world.clearance(next, b.height) && !occupiedLanding(a.landing,this.cars())) {
          p.x = next.x;
          p.z = next.z;
          b.y = next.y;
        } else {
          this.abortTraversal(a);
        }
      }
      if (a.kind === 'entering' && t < a.duration) {
        const c = this.cars().find((c) => c.id === a.targetId);
        const door = c && this.boardingDoor(c, a.side ?? 0);
        if (!door) {
          b.action = null;
          b.interaction = 'free';
          b.notice = 'Car is no longer available';
        } else {
          const q = { x: p.x, y: b.y, z: p.z };
          this.world.move(
            q,
            (door.x - p.x) * Math.min(1, dt * 8),
            (door.z - p.z) * Math.min(1, dt * 8),
            b.height,
            MOTOR.step
          );
          p.x = q.x;
          p.z = q.z;
          b.y = q.y;
          if (a.occupied && t >= .42 && dist(p,door) <= MOTOR.radius+.2 &&
              !this.releaseDriver(a,c,door)) {
            b.action = null;
            b.interaction = 'free';
            b.notice = 'Door is blocked';
          }
        }
      }
      if (t >= a.duration) {
        b.action = null;
        if (a.kind === 'reload') this.event('reload-complete');
        if (a.kind === 'entering') this.finishEnter(a);
        else if (a.kind === 'exiting') this.finishExit(a);
        else if (a.kind === 'interacting') this.finishInteract(a);
        else if (a.kind === 'vault') {
          const q = a.landing;
          if (this.world.clearance(q, b.height) && !occupiedLanding(q,this.cars())) {
            p.x = q.x;
            p.z = q.z;
            b.y = q.y;
            b.vy = 0;
            b.grounded = true;
          } else {
            this.abortTraversal(a);
          }
          b.interaction = 'free';
        }
        b.combat = p.weapon ? (b.aim ? 'aim' : 'ready') : 'unarmed';
      }
    }
    if (b.combat === 'reload' && !p.reloadAt) {
      b.action = null;
      b.combat = b.aim ? 'aim' : 'ready';
      this.event('reload-complete');
    }
    if (b.combat === 'fire' && s.elapsed >= p.nextShot)
      b.combat = b.aim ? 'aim' : 'ready';
    if (b.guard) {
      b.stamina = Math.max(0, b.stamina - dt * 4);
      if (b.stamina < 1) b.guard = false;
    }
    b.wall = this.world.cast(
      this.eye(),
      direction3(b.yaw, b.pitch),
      1.1,
      this.cars(),
      p.carId || ''
    ).distance;
    this.updateObjective(dt);
    if (this.job.stage !== p.index) {
      this.job.stage = p.index;
      this.approved = -1;
      this.event('checkpoint', { stage: p.index });
    }
    this.body.lastHealth = p.health;
  }
  updateObjective(dt) {
    const p = this.player, m = this.mission, d = this.job.director;
    if (m.type === 'free' || p.finished || p.failed || p.health <= 0) return;
    const car = p.carId ? this.state.cars.find(c => c.id === p.carId) : null;
    const previousCar = this.job.vehicleId ? this.state.cars.find(c => c.id === this.job.vehicleId) : null;
    const observedCar = car || (d.wasDriving && previousCar?.destroyed ? previousCar : null);
    const aircraft = this.flight.current;
    updateMissionDirector(d, m, {
      health: p.health, damageAt: p.lastDamage, parcel: this.job.parcel,
      vehicleId: observedCar?.id, vehicleHealth: observedCar ? observedCar.health ?? 140 : undefined,
      // Checkpoints do not recreate abandoned wrecks. An active recovery
      // deadline therefore survives independently until a replacement is driven.
      vehicleDestroyed: !!previousCar?.destroyed || d.recovery > 0,
      remaining: this.state.objectiveRemaining ?? m.enemies,
      distance: m.stops[p.index] ? dist(p, m.stops[p.index]) : Infinity,
      approachDistance: m.approach ? dist(p, m.approach) : Infinity,
      driving: !!car, onFoot: !p.carId && !p.aircraftId,
      grounded: this.body.grounded, speed: p.speed, wanted: p.wanted,
      final: p.index === m.stops.length - 1, firing: this.intent.fire,
      correctAircraft: aircraft?.kind === m.aircraft,
      airborne: aircraft?.airborne, verticalSpeed: aircraft?.verticalSpeed ?? 0
    }, dt);
    this.job.defend = m.id === 'boulevard-defense' ? d.hold : this.job.defend;
    if (d.failure) {
      p.failed = true;
      this.state.message = d.failure;
      cancelActions(p, this.body);
      this.body.notice = d.failure;
      this.event('mission-failed');
    }
  }
  isRoyaleAlly(actor) {
    return this.state.mode==='royale-local-3d' && actor?.kind==='royale-opponent' && actor.role==='duo-ally';
  }
  damage(target, amount, attacker) {
    if(this.isRoyaleAlly(target)&&attacker?.id===this.player.id)return;
    harm(this.state, target, amount, attacker, { ...this.hooks.life });
  }
  guardDamage(target, amount, attacker) {
    if(this.isRoyaleAlly(target)&&attacker?.id===this.player.id)return 0;
    if(target===this.player&&this.arrest.locked)return 0;
    if (target !== this.player || !this.body.guard || !attacker) return amount;
    const d = direction3(this.body.yaw, 0),
      l = dist(target, attacker);
    if (
      l < 0.01 ||
      ((attacker.x - target.x) * d.x + (attacker.z - target.z) * d.z) / l <
        0.4 ||
      this.body.stamina < 12
    )
      return amount;
    this.body.stamina -= 12;
    this.event('block');
    return amount * 0.25;
  }
  damaged(target, attacker) {
    this.combat.actorHit(target, attacker);
    if (target === this.player) {
      if (this.body.resting) this.body.resting = false;
      if (this.body.action || target.health <= 0) {
        cancelActions(target, this.body);
        this.body.interaction = target.carId
          ? 'driving'
          : target.health <= 0
            ? 'dead'
            : 'free';
      }
      this.event('hurt');
    } else {
      if (this.state.mode==='royale-local-3d' && target.kind==='royale-opponent' &&
          !this.isRoyaleAlly(target) && attacker?.id===this.player.id) {
        // A hit identifies its source. Perception still owns visibility.
        target.royaleHitBy=attacker.id;
      }
      target.hitUntil = this.state.elapsed + 0.38;
      target.anim = 'hit';
      if (attacker) {
        const l = dist(target, attacker) || 1,
          q = { x: target.x, y: groundHeight(target.x,target.z)+0.08, z: target.z };
        this.world.move(
          q,
          ((target.x - attacker.x) / l) * 0.32,
          ((target.z - attacker.z) / l) * 0.32,
          1.75,
          0
        );
        target.x = q.x;
        target.z = q.z;
      }
    }
  }

  abortTraversal(a) {
    const p=this.player,b=this.body;
    cancelActions(p,b);
    b.grounded=false;
    b.vy=0;
    // A moving car can take the landing mid-animation. Restore the known
    // clear takeoff when possible, otherwise let the motor settle vertically.
    if(a.from && this.world.clearance(a.from,b.height) && !occupiedLanding(a.from,this.cars())){
      p.x=a.from.x;
      p.z=a.from.z;
      b.y=a.from.y;
      b.grounded=true;
      b.groundAt=this.state.elapsed;
    }
  }

  track(n, p) {
    const now = this.state.elapsed,
      key = n.id,
      old = this.body.seen[key],
      distance = dist(n, p);
    const clear =
      distance < 65 &&
      this.world.clear(
        { x: n.x, y: (n.y ?? groundHeight(n.x,n.z)) + 1.55, z: n.z },
        this.eye(),
        this.cars(),
        n.id
      );
    if (clear) {
      const toY=(p===this.player?this.body.y+this.body.eye*.72:(p.y??groundHeight(p.x,p.z))+1.15);
      n.aimPitch=Math.atan2(toY-(groundHeight(n.x,n.z)+1.4),Math.max(.1,distance));
      if (!old || !old.visible) {
        this.body.seen[key] = {
          x: p.x,
          z: p.z,
          at: now,
          ready: now + 0.45,
          visible: true
        };
        return null;
      }
      Object.assign(old, { x: p.x, z: p.z, at: now });
      return now >= old.ready ? p : null;
    }
    if (old) {
      old.visible = false;
      if (now - old.at < 12) return { ...p, x: old.x, z: old.z };
    }
    const reports=[...this.state.npcs,...this.state.units].filter(o=>o.id!==key&&o.squadId&&o.squadId===n.squadId)
      .map(o=>this.body.seen[o.id]).filter(r=>r&&now-r.at<10).sort((a,b)=>b.at-a.at);
    if(reports[0]){
      const r=reports[0];this.body.seen[key]={...r,visible:false};
      return {...p,x:r.x,z:r.z};
    }
    // Hearing stores the incident position, never the player's future location.
    if (distance < 35 && now - p.lastCrime < 0.15) {
      this.body.seen[key] = {
        x: p.x,
        z: p.z,
        at: now,
        ready: now + 0.6,
        visible: false
      };
      return null;
    }
    return null;
  }
  civicWalkTask() {
    return this.mission.type==='free' ? this.lanaBridgeWalk?.mapTask() : undefined;
  }
  dispatchTask() {
    return this.mission.type==='free' ? this.dispatch?.task() : undefined;
  }
  marketDeliveryTask() {
    if(this.mission.type!=='free'||!this.marketDelivery)return undefined;
    const p=this.player;
    let nearest=null;
    if(this.marketDelivery.phase==='park'&&!p.carId){
      for(const car of this.state.cars)
        if(!car.driver&&(car.health??140)>0&&(!nearest||dist(p,car)<dist(p,nearest)))nearest=car;
    }
    return this.marketDelivery.mapTask(nearest);
  }
  lanaSkiMapTask() {
    const dock=LANA_JET_SKI_DOCKS[1];
    return this.lanaSki&&this.mission.type==='free'&&dock?{name:'Jet ski në Lanë',
      detail:'Ndiq pikën në breg, hip në jet ski dhe kthehu këtu për të zbritur.',
      point:{id:dock.id,x:dock.x,z:dock.z,name:'Jet ski në Lanë'},followStopId:dock.id}:undefined;
  }
  candidates() {
    this.dispatchArrival=this.dispatch?.active?courierArrival(this):undefined;
    if(this.lanaSki?.current){
      const reason=this.lanaSki.exitReason();
      return [{id:'interact',label:'ZBRIT NGA JET SKI',kind:'lana-ski-exit',targetId:this.lanaSki.current.dock.id,
        visible:true,enabled:!reason,disabledReason:reason,priority:100,score:100,mode:'tap'}];
    }
    if(this.player.aircraftId)return [{id:'interact',label:'EXIT',kind:'air-exit',targetId:this.player.aircraftId,
      visible:true,enabled:this.flight.canExit(),disabledReason:this.flight.canExit()?'':'Land and stop before exiting',priority:100,score:100,mode:'tap'}];
    const p = this.player,
      b = this.body,
      eye = this.eye(),
      forward = direction3(b.yaw, b.pitch),
      out = this.access.candidates();
    // Reuse one snapshot for the door search and every line of sight
    // in this query. Boarding or traffic changes are visible on the next call.
    let cars;
    const add = (id, label, target, range, priority, kind, extra = {}) => {
      const point = { x: target.x, y: target.y ?? 1, z: target.z },
        l = Math.hypot(point.x - eye.x, point.y - eye.y, point.z - eye.z),
        dot =
          ((point.x - eye.x) * forward.x +
            (point.y - eye.y) * forward.y +
            (point.z - eye.z) * forward.z) /
          (l || 1);
      if (
        l > range ||
        dot < 0.05 ||
        !this.world.clear(
          eye,
          point,
          cars ??= this.cars(),
          kind === 'vehicle' ? target.id : ''
        )
      )
        return;
      out.push({
        id: 'interact',
        label,
        visible: true,
        enabled: true,
        disabledReason: '',
        targetId: id,
        priority,
        mode: 'tap',
        kind,
        score: priority + dot * 5 - l,
        ...extra
      });
    };
    if (p.carId) {
      const car = this.state.cars.find((c) => c.id === p.carId);
      const reason = !car
        ? 'Vehicle unavailable'
        : Math.abs(car.speed) > VEHICLE_ANCHORS.maxSpeed
          ? 'Brake before exiting'
          : !exitPoint(this.state, car, this.world)
            ? 'Both exits are blocked'
            : '';
      return [
        {
          id: 'interact',
          label: 'DIL',
          visible: true,
          enabled: !reason,
          disabledReason: reason,
          targetId: p.carId,
          priority: 100,
          mode: 'tap',
          kind: 'exit',
          score: 100
        }
      ];
    }
    const target = this.mission.approach
      ? this.job.director.operationStage === 'secure' ? this.mission.combatZone : null
      : this.mission.stops[p.index];
    if (
      target &&
      this.mission.type !== 'race' &&
      this.mission.type !== 'pursuit'
    )
      add(
        'objective:' + p.index,
        this.mission.approach ? (this.mission.intel?.label || 'RECOVER DISPATCH') : this.mission.type === 'delivery'
          ? p.index === 0
            ? 'MERR PAKON'
            : 'DORËZO'
          : 'NXJERRJE',
        { ...target, y: groundHeight(target.x, target.z) + 0.8 },
        7,
        90,
        'objective'
      );
    if (!this.playerWeaponsBlocked) for (const l of this.loot || [])
      if (!l.collected && !this.claimed.has(l.id) && (!l.expiresAt || l.expiresAt > this.state.elapsed)) {
        const w = WEAPON_BY_ID.get(l.weapon);
        const ammoOnly = l.kind === 'ammo', inventory = p.inventory[l.weapon];
        const reason = ammoOnly && !inventory ? 'Find this weapon first' : ammoOnly && inventory.reserve >= reserveCapacity(w) ? 'Reserve is full' : '';
        add(l.id, ammoOnly ? `AMMO · ${w?.label || 'WEAPON'} · ${l.ammo}` : `PICK UP ${w?.label || 'WEAPON'}`, l, 3.2, 80, 'loot', {
          enabled: !!w && !reason,
          disabledReason: reason
        });
      }
    for (const aircraft of this.flight.aircraft) {
      if (aircraft.pilot || aircraft.health <= 0) continue;
      const access = this.flight.access(aircraft);
      add(aircraft.id, aircraft.kind === 'jet' ? 'FLY JET' : aircraft.civilian ? 'HELIKOPTER CIVIL' : 'FLY HELI',
        {...access,y:access.y+1},10,75,'aircraft');
    }
    for (const car of (cars ??= this.cars())) {
      if (car.destroyed || car.burning) continue;
      if (car.driver && car.driver !== 'npc') continue;
      const reach = car.model === 'tirana-bus' ? 13 : 5.5;
      if (Math.abs(p.x-car.x) > reach || Math.abs(p.z-car.z) > reach || dist(p, car) > reach) continue;
      const doors = vehicleAnchors(car).doors.map((d) => carPoint(car, d));
      const side = dist(p, doors[0]) < dist(p, doors[1]) ? 0 : 1;
      const occupied =
        this.state.traffic.includes(car) ||
        this.state.units.includes(car) ||
        car.npcDriver ||
        car.driver === 'npc';
      const reason = b.crouched
        ? 'Stand before entering'
        : !b.grounded
          ? 'Land before entering'
          : Math.abs(car.speed) > VEHICLE_ANCHORS.maxSpeed
            ? 'Wait for the car to stop'
            : !this.boardingDoor(car, side)
              ? 'Door is blocked'
              : '';
      add(
        car.id,
        occupied ? 'MERR MAKINËN' : 'HYR',
        { ...doors[side], y: doors[side].y + .9, id: car.id },
        3.5,
        60,
        'vehicle',
        { enabled: !reason, disabledReason: reason, side, occupied }
      );
    }
    if (!this.playerWeaponsBlocked) for(const shop of this.state.shops || [this.state.shop]){
      if(!shop || dist(p,shop)>9)continue;
      const inside = dist(p,shop)<4;
      const entrance = {x:shop.x,z:shop.z+(inside?0:3),y:inside?(shop.y??groundHeight(shop.x,shop.z))+.9:groundHeight(shop.x,shop.z+3)+.9};
      add(shop.id || 'arsenal', 'SHOP · WEAPONS & AMMO', entrance, 6, 50, 'arsenal');
    }
    const arrival=this.dispatchArrival;
    if(arrival&&!arrival.blocked&&!b.aim&&b.grounded&&dist(p,this.dispatch.target)<4) {
      add(arrival.id,arrival.desk==='return'?'KTHE FATURAT':this.dispatch.active.stage ? 'DORËZO PAKON' : 'MERR PAKOT',
        arrival.point,4,92,'courier');
    }
    // Civic observation never takes priority over a car, store or job.
    const walkStop=this.mission.type==='free'?this.lanaBridgeWalk?.stop:null;
    if(walkStop&&!b.aim&&b.grounded&&p.health>0&&!p.arrest&&
      Math.abs(b.y-walkStop.y)<1.5&&dist(p,walkStop)<3.9){
      add(walkStop.id,walkStop.label,{...walkStop,y:walkStop.y+1.25},4,30,'civic-lana');
    }
    const parcelStop=this.mission.type==='free'?this.marketDelivery?.footStop():null;
    if(parcelStop&&!b.aim&&b.grounded&&p.health>0&&!p.arrest&&dist(p,parcelStop)<3.9){
      const y=this.world.surface(parcelStop.x,parcelStop.z);
      if(Math.abs(b.y-y)<1.5)
        add(parcelStop.id,this.marketDelivery.phase==='pickup'?'MERR POROSINË':'DORËZO POROSINË',
          {...parcelStop,y:y+1.25},4,29,'civic-market');
    }
    if(this.lanaSki&&!b.aim&&this.mission.type==='free')for(const dock of LANA_JET_SKI_DOCKS){
      if(this.lanaSki.boardable(dock))out.push({
        id:'interact',label:'HIP NË JET SKI',kind:'lana-ski-board',targetId:dock.id,
        visible:true,enabled:true,disabledReason:'',priority:55,score:55-dist(p,dock),mode:'tap'
      });
    }
    out.push(...this.economy.candidates());
    return out;
  }
  focus() {
    const candidates = this.candidates().sort((a, b) => b.score - a.score),
      old = candidates.find((c) => c.targetId === this.body.focus),
      best = candidates[0];
    const next = old && best && old.score + 3 >= best.score ? old : best;
    this.body.focus = next?.targetId || null;
    return next;
  }
  // Cosmetic only. The motor, action timeline and hit capsule remain crouched.
  canRest() {
    const {state:s, body:b, player:p, intent:i, world} = this;
    if (s.mode !== 'solo' || s.phase !== 'active' || this.paused ||
        this.mission.type === 'combat' || this.mission.type === 'pursuit' ||
        !b.crouched || !b.crouchWanted || !b.grounded || b.landUntil > s.elapsed || b.jumpUntil >= s.elapsed ||
        b.action || b.interaction !== 'free' || b.guard || b.aim || p.reloadAt ||
        (p.weapon && p.weapon !== 'punch') || (b.combat !== 'unarmed' && !(p.weapon === 'punch' && b.combat === 'ready')) ||
        i.x || i.y || i.fire || i.fast || p.speed || b.vx || b.vy || b.vz || b.travelX || b.travelZ ||
        p.health <= 0 || p.failed || p.finished || p.wanted || p.arrest || s.elapsed - p.lastDamage < 1 ||
        p.carId || p.aircraftId || this.lanaSki?.current || this.access.travel || this.access.binoculars ||
        this.access.parachute.open || this.economy.robbery) return false;
    if (b.resting && (p.x !== this.restOrigin?.x || p.z !== this.restOrigin.z || b.y !== this.restOrigin.y ||
        b.yaw !== this.restOrigin.yaw)) return false;
    // Query a copy since the city bank/boundary solver can move its argument.
    const point = {x:p.x, y:b.y, z:p.z, heading:b.yaw, w:2*REST_RADIUS, d:2*REST_RADIUS};
    if (collide(point, REST_RADIUS, false) || !world.clearance(point, MOTOR.standing, REST_RADIUS)) return false;
    for (const [dx,dz] of restFootprint) {
      const floor = world.surface(p.x + dx, p.z + dz, b.y + MOTOR.step);
      if (Math.abs(floor - b.y) > .04) return false;
    }
    if ((s.rival && vehicleSeparation(point,s.rival)) ||
        s.npcs.some(n => dist(n,p) < REST_RADIUS + MOTOR.radius) ||
        this.flight.aircraft.some(a => Math.abs(a.y - b.y) < 4 && dist(a,p) < 10)) return false;
    for (const vehicles of [s.cars,s.traffic,s.units]) for (const car of vehicles)
      if (Math.abs(car.x-p.x) < 12 && Math.abs(car.z-p.z) < 12 && vehicleSeparation(point,car)) return false;
    return true;
  }
  resolve(allowRest = false) {
    const p = this.player,
      b = this.body,
      driving = !!p.carId || !!p.aircraftId || !!this.lanaSki?.current,
      dead = p.health <= 0 || p.failed || p.finished,
      busy =
        this.arrest.locked || !!b.action ||
        b.interaction === 'entering' ||
        b.interaction === 'exiting' || !!this.access.travel;
    // A timed upper-body animation can coexist with locomotion. Do not
    // bypass pause, interaction or movement-specific restrictions.
    const canMoveDuringAction = !dead && !this.paused && !driving && !this.arrest.locked &&
      !this.arrest.resisting && !this.access.travel && b.interaction === 'free' &&
      b.action?.kind === 'reload';
    const reason = dead
      ? 'Run ended'
      : this.paused
        ? 'Paused'
        : busy
          ? b.combat === 'reload'
            ? 'Reloading…'
            : 'Finish the current action'
          : '';
    const a = (
      id,
      label,
      visible = true,
      blocked = '',
      mode = 'tap',
      priority = 10
    ) => {
      const moving = canMoveDuringAction && (id === 'sprint' || id === 'crouch');
      const disabledReason = (!moving && reason) || (this.arrest.resisting && !['sprint','punch','kick'].includes(id) ? 'Përballja po vazhdon' : '') || blocked;
      return {
      id,
      label,
      visible,
      enabled: !disabledReason,
      disabledReason,
      targetId: null,
      priority,
      mode
      };
    };
    const list = [];
    if(this.arrest.current?.reason==='unarmed'&&this.arrest.current.phase==='pursuit'){
      list.push(a('surrender','DORËZOHU',!driving,this.arrest.canSurrender()?'':'Afrohu te një polic', 'tap',90));
    }
    if (!driving) {
      const jump = a('jump', 'JUMP', true,
        jumpBlockedReason(b, this.state.elapsed, b.grounded ? 0 : b.y - this.world.surface(p.x, p.z, b.y)));
      list.push(
        jump,
        a('crouch', b.crouched ? 'STAND' : 'CROUCH', true, '', 'toggle'),
        a(
          'sprint',
          'SPRINT',
          true,
          b.crouched
            ? 'Stand to sprint'
            : b.stamina < 5
              ? 'Recover stamina'
              : '',
          'toggle'
        )
      );
      if (allowRest && !jump.enabled && !reason && this.canRest())
        list.push(b.resting ? a('rise', 'RISE') : a('rest', 'LIE DOWN'));
      if (!this.playerWeaponsBlocked && p.weapon && p.weapon!=='punch') {
        const w = WEAPON_BY_ID.get(p.weapon),
          inv = p.inventory[p.weapon];
        list.push(
          a('fire', p.weapon==='punch'?'PUNCH':w?.category==='melee'?'SLASH':w?.category==='throwable'?'THROW':'FIRE', true, !inv?.ammo ? 'Reload first' : '', 'hold'),
          a('aim', w?.category==='throwable'?'AIM THROW':'AIM', w?.category!=='melee', '', 'toggle'),
          a(
            'reload',
            'RELOAD',
            !!w && w.category!=='melee' && !!inv && (inv.ammo < w.magazine || !!p.reloadAt),
            !inv?.reserve ? 'No spare ammo' : ''
          )
        );
      } else
        list.push(
          a('punch', 'PUNCH', true, '', 'hold'),
          a(
            'kick',
            'KICK',
            true,
            b.stamina < MOTOR.kickCost ? 'Recover stamina' : ''
          ),
          a(
            'guard',
            'GUARD',
            true,
            b.stamina < 12 ? 'Recover stamina' : '',
            'toggle'
          )
        );
      if (!this.playerWeaponsBlocked) list.push(
        a('holster', p.weapon ? 'HOLSTER' : 'DRAW', true, '', 'toggle'),
        a('detonate','DETONATE',this.equipment.charges.length>0)
      );
      const vault = planVault(this.world, {x:p.x,y:b.y,z:p.z}, b.yaw, b.height, () => this.cars());
      if (vault)
        list.push(a('vault', vault.climb ? 'CLIMB' : 'VAULT', true, !b.grounded ? 'Land first' : ''));
    }
    if(!this.lanaSki?.current)list.push(...this.access.actions().map(action=>({...action,enabled:!reason,disabledReason:reason})));
    const focus = this.focus();
    const arrival=this.dispatchArrival;
    if(arrival&&focus?.targetId===arrival.id){
      arrival.ready=!!focus.enabled&&!reason;
      if(!arrival.ready)arrival.hint='Wait';
    }
    if (focus)
      list.push({
        ...focus,
        enabled: focus.enabled && !reason,
        disabledReason: reason || focus.disabledReason
      });
    return list;
  }
  execute(id, targetId, allowRest = false) {
    const descriptor = this.resolve(allowRest).find((a) => a.id === id && a.visible);
    if (this.body.resting && id !== 'rest') this.body.resting = false;
    if (
      !descriptor ||
      !descriptor.enabled ||
      (targetId && descriptor.targetId !== targetId)
    ) {
      if(!this.arrest.locked&&!this.arrest.resisting)this.body.notice =
        descriptor?.disabledReason || 'Target is no longer available';
      return false;
    }
    const p = this.player,
      b = this.body,
      now = this.state.elapsed;
    if (id === 'rise') return true;
    if (id === 'rest') {
      this.restOrigin = {x:p.x, y:b.y, z:p.z, yaw:b.yaw};
      b.resting = true;
      return true;
    }
    b.notice = '';
    if(id==='detonate')return this.equipment.detonate();
    if(id==='surrender')return this.arrest.surrender();
    if (descriptor.kind === 'economy') return this.economy.execute(descriptor);
    if (descriptor.kind?.startsWith('access-')) return this.access.execute(descriptor);
    if (descriptor.kind === 'lana-ski-board') return this.lanaSki?.board(descriptor.targetId)??false;
    if (descriptor.kind === 'lana-ski-exit') return this.lanaSki?.exit()??false;
    if (descriptor.kind === 'aircraft') return this.flight.board(descriptor.targetId);
    if (descriptor.kind === 'air-exit') return this.flight.exit();
    if (id === 'jump') {
      b.jumpUntil = now + MOTOR.buffer;
      return true;
    }
    if (id === 'crouch') {
      b.crouchWanted = !b.crouchWanted;
      return true;
    }
    if (id === 'sprint') {
      b.sprint = !b.sprint;
      return true;
    }
    if (id === 'aim') {
      b.aim = !b.aim;
      b.combat = b.aim ? 'aim' : 'ready';
      if (b.aim) this.eventOnce('aim');
      return true;
    }
    if (id === 'guard') {
      b.guard = !b.guard;
      return true;
    }
    if (id === 'punch' || id === 'kick') return this.startMelee(id);
    if (id === 'fire') {
      this.fire();
      return true;
    }
    if (id === 'holster') {
      cancelActions(p, b);
      interact(this.state, 'local', 'holster');
      b.combat = p.weapon ? 'ready' : 'unarmed';
      b.action = { kind: 'equip', start: now, duration: 0.28 };
      if (p.weapon) this.eventOnce('equip');
      return true;
    }
    if (id === 'reload') {
      interact(this.state, 'local', 'reload');
      if (p.reloadAt) {
        b.combat = 'reload';
        b.action = {
          kind: 'reload',
          start: now,
          duration: p.reloadAt - now,
          weapon: p.weapon
        };
        this.eventOnce('reload');
        return true;
      }
      return false;
    }
    if (id === 'vault') {
      const plan = planVault(this.world, {x:p.x,y:b.y,z:p.z}, b.yaw, b.height, () => this.cars());
      if (!plan) return false;
      b.jumpUntil = -1;
      b.interaction = 'interacting';
      b.action = { kind:'vault', start:now, ...plan };
      this.event('vault');
      return true;
    }
    if (id !== 'interact') return false;
    if (descriptor.kind === 'arsenal') {
      this.event('arsenal');
      return true;
    }
    if (descriptor.kind === 'vehicle') {
      cancelActions(p, b);
      b.interaction = 'entering';
      b.action = {
        kind: 'entering',
        start: now,
        duration: 1.1,
        targetId: descriptor.targetId,
        side: descriptor.side,
        occupied: descriptor.occupied
      };
      this.event('door');
      return true;
    }
    if (descriptor.kind === 'exit') {
      cancelActions(p, b);
      b.interaction = 'exiting';
      b.action = {
        kind: 'exiting',
        start: now,
        duration: 0.7,
        targetId: p.carId
      };
      this.event('door');
      return true;
    }
    b.interaction = 'interacting';
    b.action = {
      kind: 'interacting',
      start: now,
      duration: 0.45,
      targetId: descriptor.targetId
    };
    return true;
  }
  startMelee(kind) {
    const p = this.player,
      b = this.body;
    if (
      this.paused ||
      this.arrest.locked ||
      (p.weapon && WEAPON_BY_ID.get(p.weapon)?.category !== 'melee') ||
      p.health <= 0 ||
      b.interaction !== 'free' ||
      b.action ||
      (kind === 'kick' && b.stamina < MOTOR.kickCost)
    )
      return false;
    b.guard = false;
    b.combat = 'melee';
    b.combo = (b.combo + 1) % 2;
    b.action = {
      kind,
      start: this.state.elapsed,
      duration: kind === 'kick' ? 0.68 : 0.42,
      active: kind === 'kick' ? 0.27 : 0.16,
      committed: false,
      hand: b.combo
    };
    if (kind === 'kick') b.stamina -= MOTOR.kickCost;
    this.event(kind);
    return true;
  }
  melee(a) {
    const p = this.player,
      b = this.body,
      d = direction3(b.yaw, b.pitch * 0.35),
      range = a.kind === 'kick' ? 2.05 : WEAPON_BY_ID.get(p.weapon)?.range || 1.5,
      origin = { x: p.x, y: b.y + (a.kind === 'kick' ? 0.85 : 1.3), z: p.z };
    let target = null,
      best = range;
    for (const n of this.state.npcs) {
      if (n.health <= 0 || n.kind === 'dealer' || this.isRoyaleAlly(n) || n.motion === 'drive')
        continue;
      const v = { x: n.x - p.x, z: n.z - p.z },
        l = Math.hypot(v.x, v.z);
      if (
        l >= best ||
        l < 0.01 ||
        (v.x * d.x + v.z * d.z) / l < 0.65 ||
        !this.world.clear(origin, { x: n.x, y: groundHeight(n.x,n.z)+0.9, z: n.z }, this.cars())
      )
        continue;
      best = l;
      target = n;
    }
    if (target) {
      // A valid unarmed contact opens the existing non-lethal custody flow
      // before ordinary wanted-state reactions run. Merely carrying another
      // inventory item is not the same as using it.
      if(!p.weapon||p.weapon==='punch')this.arrest.provoke(target,'unarmed');
      this.damage(target, a.kind === 'kick' ? 30 : WEAPON_BY_ID.get(p.weapon)?.damage || 16, p);
      reportCrime(this.state, p, target.kind === 'gang' ? 4 : 55);
      this.event('melee-hit');
      if(!p.weapon||p.weapon==='punch')this.arrest.resistHit(target);
    }
  }
  crewAction(n,p,dt,env) {
    const now=this.state.elapsed;
    const goal=this.track(n,p);
    if (!goal || p.arrest || p.carId || p.aircraftId) {
      n.anim='idle';n.speed=0;
      return true;
    }
    if (goal!==p || dist(n,p)>1.6 ||
        Math.abs(this.body.y-groundHeight(n.x,n.z))>1 || !env.pursuit.canReach(n,p)) {
      env.pursuit.move(n,goal,Math.min(3.8,Math.max(0,dist(n,goal)-1.1)*3),dt,env);
      return true;
    }
    // Match the existing humanoid jab/cross cadence. A sidestep, cover or
    // stagger interrupts the windup before the contact frame.
    if (n.anim!=='fight') {
      n.defenseStartedAt=now;
      n.nextCounterAt=now+.3;
    }
    n.anim='fight';n.speed=0;
    n.heading=Math.atan2(n.x-p.x,n.z-p.z);
    if (now>=n.nextCounterAt) {
      n.nextCounterAt+=.9;
      n.punchedAt=now;
      this.damage(p,6,n);
    }
    return true;
  }
  fireNPC(n,p,scale=1) {
    if (this.streetKitOnly && !this.driverEncounters?.canFire(n,p)) return;
    const now=this.state.elapsed,w=WEAPON_BY_ID.get(n.weapon);
    if(this.paused||this.player.arrest||!w||w.category==='melee'||n.health<=0||p.health<=0||now<(n.nextShot||0)||now<(n.hitUntil||0))return;
    if(n.loadedWeapon!==w.id){n.loadedWeapon=w.id;n.rounds=w.magazine;n.reloadUntil=0;}
    if(n.reloadUntil){
      if(now<n.reloadUntil){n.anim='reload';return;}
      n.rounds=w.magazine;n.reloadUntil=0;
    }
    if(n.rounds<=0){n.reloadUntil=now+w.reload;n.anim='reload';return;}
    const from=npcWeaponPose({...n,y:n.y??groundHeight(n.x,n.z)}).worldMuzzle;
    const to={x:p.x,y:(p===this.player?this.body.y:p.y??groundHeight(p.x,p.z))+(p===this.player?this.body.eye*.72:1.15),z:p.z};
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,length=Math.hypot(dx,dy,dz);
    if(!length||length>w.range)return;
    const yaw=Math.atan2(-dx,-dz);
    if(Math.abs(Math.atan2(Math.sin(yaw-n.heading),Math.cos(yaw-n.heading)))>.055)return;
    // Deterministic burst spread: moving targets and distance matter, no random frame dependence.
    const spread=Math.sin((n.shotsFired||0)*2.399+n.x)* (n.kind==='soldier'?.006:.012);
    const direction={x:dx/length+spread,y:dy/length,z:dz/length-spread};
    const norm=Math.hypot(direction.x,direction.y,direction.z);for(const axis of ['x','y','z'])direction[axis]/=norm;
    const proxy={...p,y:p===this.player?this.body.y:p.y,height:p===this.player?this.body.eye+.15:1.76};
    const cars=this.cars();
    let {hit,target}=traceShot(this.world,from,direction,w.range,cars,[proxy]);
    const eye={x:n.x,y:from.y+.17,z:n.z};
    const travel={x:from.x-eye.x,y:from.y-eye.y,z:from.z-eye.z},travelLength=Math.hypot(travel.x,travel.y,travel.z);
    const muzzleTravel=this.world.cast(eye,{x:travel.x/travelLength,y:travel.y/travelLength,z:travel.z/travelLength},travelLength,cars);
    if(muzzleTravel.distance<travelLength-1e-5){hit=muzzleTravel;target=null;}
    n.rounds--;n.shotsFired=(n.shotsFired||0)+1;n.firedAt=now;
    n.nextShot=now+Math.max(w.interval,n.kind==='soldier'?.22:.42)/Math.max(.5,scale);
    this.combat.emit('shot',from,{toX:hit.point.x,toY:hit.point.y,toZ:hit.point.z,owner:n.id,weapon:w.id});
    if(target&&now-(p.lastDamage??-Infinity)>.35)this.damage(p,Math.min(w.damage,n.kind==='soldier'?8:5)*scale,n);
    else if(hit.kind!=='air'){this.combat.emit('hit',hit.point,{objectId:hit.objectId,hitKind:hit.kind,nx:hit.normal?.x,ny:hit.normal?.y,nz:hit.normal?.z,weapon:w.id,owner:n.id});const car=cars.find(c=>c.id===hit.objectId);if(car)this.combat.damageVehicle(car,w.damage,n,'bullet');}
  }
  fire() {
    if (this.playerWeaponsBlocked) return;
    const p = this.player,
      b = this.body,
      w = WEAPON_BY_ID.get(p.weapon),
      inv = p.inventory[p.weapon];
    if (
      this.paused || this.access.binoculars || this.access.parachute.open ||
      !w ||
      !inv ||
      p.health <= 0 ||
      p.carId ||
      b.interaction !== 'free' ||
      b.action ||
      p.reloadAt ||
      this.state.elapsed < p.nextShot ||
      !inv.ammo
    )
      return;
    if(this.equipment.fire())return;
    if(w.category==='melee'){this.startMelee('punch');p.nextShot=this.state.elapsed+w.interval;return;}
    if(w.category==='throwable'){this.throwables.throw(w);return;}
    inv.ammo--;
    p.nextShot = this.state.elapsed + w.interval;
    b.combat = 'fire';
    b.recoil = 0.035;
    // A short recoil transient can fit entirely between two rendered frames.
    b.gripShotAt = this.state.elapsed;
    b.gripShotItem = w.id;
    this.eventOnce('fire');
    this.event('shot', { weapon: w.id });
    const eye = this.eye();
    let d = direction3(b.yaw, b.pitch),
      max = Math.min(250, w.range),
      cars = this.cars();
    if (this.settings.aimAssist && !b.aim) {
      let score = 0.018,
        assist = null;
      for (const n of this.state.npcs) {
        if (n.health <= 0 || n.kind === 'dealer' || this.isRoyaleAlly(n) || n.motion === 'drive')
          continue;
        const to = { x: n.x, y: (n.y ?? groundHeight(n.x,n.z)+0.08) + 1.2, z: n.z },
          dx = to.x - eye.x,
          dy = to.y - eye.y,
          dz = to.z - eye.z,
          l = Math.hypot(dx, dy, dz),
          angle = Math.acos(
            clamp((dx * d.x + dy * d.y + dz * d.z) / (l || 1), -1, 1)
          );
        if (l < max && angle < score && this.world.clear(eye, to, cars)) {
          score = angle;
          assist = { x: dx / l, y: dy / l, z: dz / l };
        }
      }
      if (assist) {
        d = {
          x: d.x * 0.85 + assist.x * 0.15,
          y: d.y * 0.85 + assist.y * 0.15,
          z: d.z * 0.85 + assist.z * 0.15
        };
        const l = Math.hypot(d.x, d.y, d.z);
        d = { x: d.x / l, y: d.y / l, z: d.z / l };
      }
    }
    const participants = this.state.mode==='royale-local-3d'
      ? this.state.npcs.filter(n=>!this.isRoyaleAlly(n)) : this.state.npcs;
    let {hit,target}=traceShot(this.world,eye,d,max,cars,participants);
    // Camera defines intent; the offset muzzle must ALSO have a clear trajectory.
    const {muzzle,ejection} = weaponPose(p,b);
    const travel={x:muzzle.x-eye.x,y:muzzle.y-eye.y,z:muzzle.z-eye.z};
    const travelLength=Math.hypot(travel.x,travel.y,travel.z);
    const muzzleTravel=this.world.cast(eye,{x:travel.x/travelLength,y:travel.y/travelLength,z:travel.z/travelLength},travelLength,cars);
    if (muzzleTravel.distance < travelLength-1e-5) {
      hit = muzzleTravel;
      target = null;
    } else if (!this.world.clear(muzzle, hit.point, cars)) {
      const v = {
          x: hit.point.x - muzzle.x,
          y: hit.point.y - muzzle.y,
          z: hit.point.z - muzzle.z
        },
        l = Math.hypot(v.x, v.y, v.z);
      hit = this.world.cast(
        muzzle,
        { x: v.x / l, y: v.y / l, z: v.z / l },
        l,
        cars
      );
      target = null;
    }
    // An offset muzzle can cross a tank even with an unobstructed eye ray.
    const blocked=tankBetween(this.world,eye,muzzleTravel.point)??
      (muzzleTravel.distance>=travelLength-1e-5&&tankBetween(this.world,muzzle,hit.point));
    if(blocked){hit=blocked;target=null;}
    const state = this.state;
    state.effects.push({
      id: ++state.effectSeq,
      at: state.elapsed,
      kind: w.radius ? 'launch' : 'shot',
      x: muzzle.x,
      y: muzzle.y,
      z: muzzle.z,
      ejectX:ejection.x, ejectY:ejection.y, ejectZ:ejection.z,
      toX: hit.point.x,
      toY: hit.point.y,
      toZ: hit.point.z,
      owner: p.id,
      weapon: w.id
    });
    if (w.radius) this.combat.impact(hit, w.damage, true);
    else if (target) this.damage(target, w.damage*hitMultiplier(target,hit.point), p);
    else this.combat.impact(hit, w.damage, false, muzzle);
    if (hit.kind !== 'air' && hit.kind !== 'actor')
      state.effects.push({
        id: ++state.effectSeq,
        at: state.elapsed,
        kind: 'hit',
        objectId:hit.objectId,
        hitKind:hit.kind,
        // The physics hull can sit outside sloped glazing. Project along
        // this shot, rather than perpendicular to the rectangular hull.
        ...(hit.kind==='car'?{incident:{
          x:hit.point.x-muzzle.x,y:hit.point.y-muzzle.y,z:hit.point.z-muzzle.z
        }}:{}),
        nx:hit.normal?.x,
        ny:hit.normal?.y,
        nz:hit.normal?.z,
        x: hit.point.x,
        y: hit.point.y,
        z: hit.point.z,
        toX: hit.point.x,
        toY: hit.point.y,
        toZ: hit.point.z,
        owner: p.id,
        weapon: w.id
      });
    reportCrime(
      state,
      p,
      target?.kind === 'gang'
        ? 4
        : target?.kind === 'civilian'
          ? 85
          : target
            ? 60
            : 12
    );
    for (const n of state.npcs)
      if (n.kind === 'civilian' && dist(p, n) < 55)
        rememberPedestrianThreat(n,p,state.elapsed);
  }
  // A vehicle can pull away or have its door obstructed during the 1.1 s
  // transition. Revalidate the chosen side before moving or changing driver.
  boardingDoor(car, side) {
    if (car.burning || car.destroyed || Math.abs(car.speed) > VEHICLE_ANCHORS.maxSpeed ||
        (car.driver && car.driver !== 'npc')) return null;
    const door = entryPoint(this.state, car, this.world, side);
    if (!door || dist(this.player, door) > 3.5 || Math.abs(this.body.y - door.y) > .55) return null;
    return door;
  }
  releaseDriver(a,car,door) {
    if(!this.driverEncounters || !a.occupied)return true;
    const p=this.player;
    if(!this.world.clear({x:p.x,z:p.z,y:this.body.y+.6},{...door,y:door.y+.6}))return false;
    const released=this.driverEncounters.displace(car,door);
    if(released){
      a.occupied=false;
      reportCrime(this.state,p,65);
    }
    return released!==false;
  }
  finishEnter(a) {
    const p = this.player,
      b = this.body,
      c = this.cars().find(
        (c) => c.id === a.targetId
      );
    b.interaction = 'free';
    const door = c && this.boardingDoor(c, a.side ?? 0);
    if (
      !door ||
      dist(p, door) > MOTOR.radius + .2 ||
      !this.world.clear({ x: p.x, z: p.z, y: b.y + .6 }, { ...door, y: door.y + .6 }) ||
      !this.releaseDriver(a,c,door) ||
      !takeVehicle(this.state, p, c)
    ) {
      b.notice = 'Car is no longer available';
      return;
    }
    b.interaction = 'driving';
    b.yaw = c.heading;
    b.pitch = 0;
    // A catch-up frame can run more physics steps before reading the driver
    // controls again. Never reuse the walking joystick/held key as a pedal.
    this.intent = { ...defaults, yaw:c.heading, pitch:0, seq:this.intent.seq };
    control(this.state, 'local', { ...emptyInput(), yaw:c.heading, seq:p.input.seq + 1 });
    b.crouched = b.crouchWanted = false;
    b.height = MOTOR.standing;
    b.eye = MOTOR.eye;
    this.job.vehicleId = c.id;
    if (a.occupied) reportCrime(this.state, p, 65);
    if(this.mission.type==='free')this.marketDelivery?.enter(c);
    this.event('enter', { vehicleId: c.id });
  }
  finishExit(a) {
    const p = this.player,
      b = this.body,
      c = this.state.cars.find((c) => c.id === a.targetId),
      point =
        c && Math.abs(c.speed) <= VEHICLE_ANCHORS.maxSpeed && exitPoint(this.state, c, this.world);
    b.interaction = 'driving';
    if (!c || !point) {
      b.notice = 'Brake and leave room beside the car';
      return;
    }
    c.driver = null;
    p.carId = null;
    p.x = point.x;
    p.z = point.z;
    p.speed = 0;
    b.y = point.y;
    b.vy = 0;
    b.grounded = true;
    b.interaction = 'free';
    const parcelNotice=this.mission.type==='free'&&!p.arrest&&p.health>0?this.marketDelivery?.exit(c):null;
    if(parcelNotice)b.notice=parcelNotice;
    this.event('exit');
  }
  finishInteract(a) {
    this.body.interaction = 'free';
    const live = this.candidates().find(
      (c) => c.targetId === a.targetId && c.enabled
    );
    if (!live) {
      this.body.notice = 'Move closer and try again';
      return;
    }
    if (live.kind === 'courier') {
      const notice=this.dispatch?.visit(live.targetId,this.player,this.state.elapsed);
      if(notice) {
        this.body.notice=this.dispatch.active?notice:'';
        this.dispatchArrival=undefined;
        this.event('checkpoint',{targetId:live.targetId});
      }
      return;
    }
    if (live.kind === 'civic-market') {
      const notice=this.marketDelivery?.visit(live.targetId);
      if(notice)this.body.notice=notice;
      return;
    }
    if (live.kind === 'civic-lana') {
      // A stale or duplicate action cannot advance the next point.
      const notice=this.lanaBridgeWalk?.visit(live.targetId);
      if(notice)this.body.notice=notice;
      return;
    }
    if (live.kind === 'loot') {
      const l = this.loot.find((l) => l.id === a.targetId);
      if (!l || this.claimed.has(l.id)) return;
      const priorWeapon=this.player.weapon,priorReload=this.player.reloadAt;
      if(!collectWeapon(this.state,this.player,l.id)){this.body.notice=this.player.shopMessage;return;}
      if(l.kind !== 'ammo'&&(this.player.weapon!==priorWeapon||this.player.reloadAt!==priorReload))
        this.body.combat=this.player.weapon?'ready':'unarmed';
      if(l.collected)this.claimed.add(l.id);
      this.body.notice=this.player.shopMessage;
      this.event('loot', { targetId: l.id });
    } else if (live.kind === 'objective') {
      if (this.mission.approach) {
        if (this.job.director.operationStage !== 'secure' || this.state.objectiveRemaining !== 0 || !this.body.grounded || this.player.carId || this.player.aircraftId) {
          this.body.notice = `Clear the crew, then recover the ${this.mission.intel?.item || 'dispatch'} on foot.`;
          return;
        }
        if (!recoverOperationIntel(this.mission, this.job.director)) return;
        this.body.notice = this.mission.intel
          ? `Recovered: ${this.mission.intel.item}. ${this.job.director.alarmRaised ? 'Alarm active: extraction takes longer. ' : ''}Enter a car and follow the route to the safe point.`
          : 'Dispatch recovered. Enter a car and follow the route to the safe point.';
        if (this.mission.intel?.cue) this.event(this.mission.intel.cue);
        this.event('checkpoint', {stage: 'escape'});
        return;
      }
      if (this.mission.type === 'delivery') {
        if (this.player.index > 0 && !this.job.parcel) {
          this.body.notice = 'Collect the parcel first';
          return;
        }
        this.job.parcel = true;
        // An action can be delivered more than once by stale input; only a
        // newly accepted stage may consume one entry in the manifest.
        if (this.player.index > 0 && this.approved !== this.player.index)
          this.job.director.delivered++;
      }
      if (
        this.mission.type === 'combat' &&
        this.state.objectiveRemaining > 0
      ) {
        this.body.notice = 'Secure the area first';
        return;
      }
      if (this.mission.type === 'combat') {
        this.job.director.extracting = true;
        this.body.notice = 'Hold the extraction area. Damage or movement interrupts the countdown.';
      }
      this.approved = this.player.index;
      this.event('objective', { stage: this.player.index });
    }
  }
  canAdvance(p, m) {
    if(p.arrest)return false;
    if (m.approach)
      return this.job.director.operationStage === 'escape' && !!p.carId && this.job.director.hold >= operationEscapeSeconds(m, this.job.director) - 1e-7;
    if (m.type === 'flight') {
      const a = this.flight.current;
      if (!a || a.kind !== m.aircraft) return false;
      return p.index === m.stops.length-1 ? this.job.director.hold >= 2 - 1e-7 : a.y-groundHeight(a.x,a.z)>20;
    }
    if (m.type === 'combat')
      return this.approved === p.index && this.job.director.hold >= extractionSeconds(m) - 1e-7;
    if (m.type === 'delivery')
      return this.approved === p.index;
    if (m.type === 'race') return !!p.carId && p.carId === this.job.vehicleId;
    if (m.type === 'pursuit')
      return (
        !!p.carId &&
        p.carId === this.job.vehicleId &&
        (p.index < m.stops.length - 1 || this.job.director.hold >= 3 - 1e-7)
      );
    return true;
  }
  objective() {
    const accessObjective=this.access.objective();if(accessObjective)return accessObjective;
    const economyObjective=this.economy.objective();if(economyObjective)return economyObjective;
    const p = this.player;
    if (this.mission.type === 'flight') {
      const a=this.flight.aircraft.find(a=>a.kind===this.mission.aircraft);
      const stop=this.mission.stops[p.index];
      return {title:p.aircraftId?`${p.index===this.mission.stops.length-1?'Land at':'Fly above'} ${stop?.name||'beacon'}`:`Board the ${this.mission.aircraft}`,
        detail:p.aircraftId?'Pass markers above 20 m. Land and hold still for 2 seconds at the final beacon.':`${Math.round(dist(p,this.flight.access(a)))} m to aircraft · follow the route`,training:false,
        phase:p.index===this.mission.stops.length-1?'land':'approach',
        progress:p.index===this.mission.stops.length-1?this.job.director.hold/2:p.index/this.mission.stops.length,
        remaining:p.index===this.mission.stops.length-1?Math.max(0,2-this.job.director.hold):undefined};
    }
    if (this.flight.current) return this.flight.objective();
    if (this.mission.id === 'first-shift') {
      const stop = this.mission.stops[p.index];
      const atStop = !!stop && dist(p, stop) < 7;
      // Training is only a hint, never a gate. Prefer the next usable control
      // over a global checklist that can show walking controls inside a car.
      if (p.carId) {
        if (atStop) return {
          title: Math.abs(p.speed) > .6 ? 'Brake at the stop' : 'Exit and approach the marker',
          detail: stop.name,
          training: true
        };
        if (!this.body.tutorial.includes('drive')) return {
          title: 'Use the pedals and left stick',
          detail: stop ? `Follow the route to ${stop.name}` : 'Follow the route',
          training: true
        };
      } else if (!atStop && !this.body.tutorial.includes('enter')) {
        return {
          title: this.body.tutorial.includes('move') ? 'Find your ride' : 'Move with the left stick',
          detail: 'Drag to look around · look at a nearby car and tap HYR',
          training: true
        };
      }
    }
    const stop = this.mission.stops[p.index];
    const d = this.job.director;
    if (this.mission.approach) {
      const remaining = this.state.objectiveRemaining ?? this.mission.enemies;
      const stage = d.operationStage;
      const target = operationTarget(this.mission, d, remaining);
      if (stage === 'approach') return {
        title: p.carId ? `Drive to ${target.name}` : `Find a car for ${this.mission.title}`,
        detail: 'Follow the road route. Brake inside the staging marker and hold still for one second.',
        training:false,phase:'drive',progress:d.hold/3,stage:1,stages:3,
        optionalObjective:'Keep your vehicle intact for the escape'
      };
      if (stage === 'secure') return {
        title: remaining > 0 ? `Dismount and secure ${target.name}` : `Recover the ${this.mission.intel?.item || 'dispatch case'}`,
        detail: remaining > 0 ? `${remaining} opponents remaining` : `Approach the marker on foot and tap ${this.mission.intel?.label || 'RECOVER DISPATCH'}.`,
        training:false,phase:'secure',progress:(1 + 1 - remaining / this.mission.enemies)/3,stage:2,stages:3
      };
      const escapeSeconds = operationEscapeSeconds(this.mission, d);
      return {
        title:p.wanted > 0 ? 'Break contact and reach the safe point' : p.carId ? `Drive to ${target.name}` : 'Find a getaway car',
        detail: `${d.alarmRaised ? 'Alarm active · ' : ''}Follow the route, lose any pursuit and park inside the marker for ${escapeSeconds} seconds.`,
        training:false,phase:'escape',progress:(2+d.hold/escapeSeconds)/3,remaining:Math.max(0,escapeSeconds-d.hold),stage:3,stages:3,
        optionalObjective:'Clean operation: take no more than 20 damage'
      };
    }
    if (this.mission.type === 'combat') {
      const remaining = this.state.objectiveRemaining ?? this.mission.enemies;
      const duration = extractionSeconds(this.mission);
      return {title:remaining ? `Secure ${this.mission.combatZone?.name || stop?.name || 'the area'}` : d.extracting ? 'Hold the extraction area' : 'Signal extraction',
        detail:remaining ? `${remaining} opponents remaining · use cover and control the approach` : d.extracting ? `${Math.ceil(Math.max(0,duration-d.hold))} s · stay on foot and still; damage interrupts` : 'Look at the cleared marker and tap INTERACT',
        training:false,phase:remaining?'secure':'extract',progress:remaining?1-remaining/this.mission.enemies:d.hold/duration,
        remaining:remaining?undefined:Math.max(0,duration-d.hold),optionalObjective:'Clean operation: take no more than 20 damage'};
    }
    if (d.recovery>0)
      return {title:'Find a replacement vehicle',detail:'Your vehicle is destroyed. Enter another car to continue the route.',training:false,phase:'recover',progress:1-d.recovery/20,remaining:Math.max(0,20-d.recovery)};
    if (this.mission.type === 'pursuit' && p.index === this.mission.stops.length - 1)
      return {title:p.wanted>0?'Break contact with the patrol':'Park at the safe point',detail:p.wanted>0?'Lose your wanted level before approaching the hideout':'Stop inside the marker for 3 seconds without firing',training:false,
        phase:p.wanted>0?'escape':'hideout',progress:d.hold/3,remaining:Math.max(0,3-d.hold)};
    return {
      title: stop
        ? `${this.mission.type === 'delivery' ? (p.index ? 'Deliver at' : 'Collect at') : this.mission.type === 'combat' ? 'Secure' : 'Reach'} ${stop.name}`
        : 'Explore Tirana',
      detail:
        this.mission.type === 'delivery'
          ? `${p.index ? `${Math.max(0,this.mission.stops.length-1-d.delivered)} deliveries remaining · ` : ''}Stop, look at the marker and tap INTERACT`
          : this.mission.type === 'pursuit'
            ? 'Lose the pursuit before the final checkpoint'
            : this.mission.type === 'race'
              ? 'Enter a car and follow the route'
              : this.mission.type === 'combat'
                ? `${this.state.objectiveRemaining ?? this.mission.enemies} opponents · secure extraction`
                : 'Walk, drive, meet Arben',
      training: false,
      phase:this.mission.type==='delivery'?(p.index?'deliver':'collect'):this.mission.type==='race'?'race':'travel',
      progress:this.mission.stops.length?p.index/this.mission.stops.length:0,
      integrity:this.mission.type==='delivery'&&this.mission.id!=='first-shift'&&this.job.parcel?d.integrity:undefined,
      optionalObjective:this.mission.type==='delivery'?'Keep the cargo intact and avoid collisions':this.mission.type==='race'?'Finish with minimal vehicle damage':undefined
    };
  }
}
