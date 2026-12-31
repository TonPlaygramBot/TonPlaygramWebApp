import {createMarchVisualTiming,type MarchVisualTiming} from './marchVisualTiming.mjs';
import {throwSeconds} from '../../revolucion/festivalIgnition.mjs';
import type { StreetRenderer } from '../StreetRenderer';
import type { StreetSimulation, StreetIntent } from '../StreetSimulation.mjs';
import type { Point } from '../../shared/engine.mjs';
import type { Kit } from '../../revolucion/arcade.mjs';
import type { MarchAudio } from '../../revolucion/sound';
import type { District } from '../../revolucion/districtLife.mjs';
import type { CareerMarch } from './careerMarch.mjs';
import {careerGuestRoster} from './marchRoster.mjs';
import type {GuestContext} from './CareerMarchGuests';
import type { CareerMarchView } from './CareerMarchView';
import { MARCH_BOUNDARY } from '../neighbourhoodWatch.mjs';
import { cityEvents, marchDistance, meters, streamedMarch } from './events.mjs';

type Site = ReturnType<typeof cityEvents>[number];
export type MarchStatus = {
  serial:number; district:number; name:string; phase:'gathering'|'riot'|'recovery'; distance:number;
  joined:boolean; escorted?:boolean; canJoin:boolean; loading:boolean; near:boolean; rounds:number;
  progress:number; targetDistance?:number; target?:Point & {id:string;name:string};
  protection?:{mask:string; goggles:string; gloves:string};
  hint?:string; kit:Kit; ammo:Record<string,number>; health:number; stamina:number; busy:boolean; throwSeconds?:number;
};

const load = async () => {
  const [{CareerMarch},{CareerMarchView},{MarchAudio}] = await Promise.all([
    import('./careerMarch.mjs'), import('./CareerMarchView'), import('../../revolucion/sound')
  ]);
  return {CareerMarch,CareerMarchView,MarchAudio};
};

// One cast, one camera and one interactive street. Adjacent streets borrow
// the same pose atlas and vehicle geometry. Offscreen districts sleep until disposal.
export class CareerDistricts {
  private flow?:ReturnType<CareerMarch['createFlow']>;
  private readonly patrolHits={rubber:0,canister:0};
  private visits = new Map<number,CareerMarch>();
  private readonly nearby:CareerMarch[] = [];
  private readonly frames:District[] = [];
  private March?:typeof CareerMarch;
  private loading?:{ events:Site[]; player:Point };
  private view?:CareerMarchView;
  private audio?:MarchAudio;
  private site?:Site;
  private generation=0;
  private visualTiming?:MarchVisualTiming;
  private get preparing() { return !!this.loading; }
  private failureUntil=0;
  private previous={x:0,z:0};
  private suppressed=false;
  private optedOut?:number;
  private reported?:number;
  private outwardSteps=0;
  private readonly guidedStep={travelX:0,travelZ:0};
  active?:CareerMarch;
  get joined() { return !!this.active?.joined; }

  private readonly guests:GuestContext;
  private readonly renderer:StreetRenderer;
  private readonly loadLayer:typeof load;
  constructor(renderer:StreetRenderer, loadLayer=load) {
    this.renderer=renderer;
    this.loadLayer=loadLayer;
    this.guests={
      roster:new Map(),reserved:new Set(),citizenAssets:new Set(),
      source:id=>renderer.humans.venueCitizen(id),
      budget:()=>renderer.quality==='battery'?2:renderer.quality==='high'?4:3
    };
  }

  private visit(site:Site, March:typeof CareerMarch) {
    let march=this.visits.get(site.district);
    if (!march) {
      march=new March(site,this.renderer.quality==='battery'?30:60,site.district===1 && site.phase==='riot');
      if (march.state.session?.field) march.state.session.field.patrolHits=this.patrolHits;
      if (this.renderer.simulation) march.fitStreet(this.renderer.simulation.world);
      this.visits.set(site.district,march);
    }
    march.updateEvent(site);
    return march;
  }

  // Only called on the host's district refresh, never per render. Rank by
  // distance to the full road segment, even if approaching its unmarked end.
  private refresh(events:Site[], player:Point, March:typeof CareerMarch) {
    const site=this.site!;
    const battery=this.renderer.quality==='battery';
    this.guests.roster=careerGuestRoster(events,this.renderer.careerCharacterId);
    this.renderer.marchGuestIds=this.guests.reserved;
    this.renderer.marchCitizenAssets=this.guests.citizenAssets;
    this.active=this.visit(site,March);
    this.flow??=this.active.createFlow();
    this.flow.events=events;
    const candidates=events.filter(e=>e.district!==site.district)
      .map(event=>({event,distance:marchDistance(event,player)}))
      .filter(({distance,event})=>distance <= (battery?130:185) +
        (this.nearby.some(m=>m.event.serial===event.serial)?15:0))
      .sort((a,b)=>a.distance-b.distance || a.event.district-b.event.district);
    this.nearby.length=this.frames.length=0;
    for (const {event,distance} of candidates.slice(0,battery?1:2)) {
      const other=this.visit(event,March);
      this.nearby.push(other);
      this.frames.push(other.inFrame(site.district,distance));
    }
  }

  sync(events:Site[], player:Point) {
    // The timetable can award a result and rotate the other six streets.
    // Keep this participant's cast, pickups and traffic until they leave.
    const current=this.site;
    const keep=this.joined && current && marchDistance(current,player)<=145 &&
      events.some(e=>e.district===current.district);
    const visible=keep ? events.map(e=>e.district===current.district?current:e) : events;
    const site=keep?current:streamedMarch(visible,player,current);
    // Keep the shared pose atlas available between distant gatherings
    // when the camera is following a group through a quiet block.
    const following=!site && this.flow?.near(player);
    const frame=following ? visible.find(e=>e.district===current?.district) ??
      visible.find(e=>e.district===this.flow?.walkers.find(w=>meters(w,player)<95)?.dest) : undefined;
    this.syncStreet(visible,player,site ?? frame);
    return visible;
  }

  private syncStreet(events:Site[], player:Point, site?:Site) {
    if (!site) {
      if (this.site) this.clear();
      return;
    }
    if (this.site?.serial!==site.serial || site.phase!=='riot') {
      this.leave();
      if (this.site?.district!==site.district) this.optedOut=undefined;
    }
    this.site=site;
    // A handoff must not hide a frame or reload the same GLBs. A driver
    // crossing a district boundary during decode uses the latest position.
    if (this.March) {
      this.refresh(events,player,this.March);
      return;
    }
    if (Date.now()<this.failureUntil) return;
    const inFlight=this.preparing;
    this.loading={events,player};
    if (inFlight) return;
    const token=++this.generation;
    this.failureUntil=0;
    const timing=this.visualTiming=createMarchVisualTiming();
    if(this.renderer.scene?.userData)this.renderer.scene.userData.careerVisualStartup=timing.record;
    void this.loadLayer().then(async layer=>{
      if (token!==this.generation) return;
      timing.mark('importsReady');
      const view=new layer.CareerMarchView(this.renderer.scene,this.renderer.camera,this.guests,timing);
      this.view=view;
      const ready=await view.ready;
      if (token!==this.generation || !this.loading) return;
      if (!ready) throw new Error('Revolucion actors unavailable');
      this.audio=new layer.MarchAudio();
      this.refresh(this.loading.events,this.loading.player,layer.CareerMarch);
      this.March=layer.CareerMarch;
      this.loading=undefined;
      timing.mark('sceneReady');timing.finish('ready');
    }).catch(error=>{
      if (token!==this.generation) return;
      const failedSite=this.site;
      timing.finish('failed');
      this.clear();
      this.site=failedSite;
      this.failureUntil=Date.now()+30000;
      console.warn('[tirana:revolucion] Career remains available',error);
    });
  }
  private eligible(player:Point) {
    return !!this.active && this.site?.phase==='riot' && !this.active.owner &&
      Date.now()<this.site.until && marchDistance(this.site,player)<=12;
  }
  join(serial:number, player:Point, paused:boolean, volume:number) {
    if (!this.active || this.site?.serial!==serial || !this.eligible(player)) return false;
    if (!this.active.join(player,this.renderer.yaw,this.renderer.pitch)) return false;
    this.optedOut=undefined;
    this.outwardSteps=0;
    this.guidedStep.travelX=this.guidedStep.travelZ=0;
    if (!paused) this.resume(volume);
    return true;
  }
  leave(manual=false) {
    if (!this.joined) return;
    if (manual) this.optedOut=this.site?.district;
    this.active!.leave();
    this.audio?.enable(false);
    this.renderer.marchPose=undefined;
    this.suppressed=true;
  }
  pause() {
    if (!this.joined) return;
    this.active!.pause();
    this.audio?.enable(false);
  }
  resume(volume:number) {
    if (this.joined) this.audio?.enable(volume>0,volume);
  }

  fireEdge(edge:'down'|'cancel') {
    if (!this.active?.joined || this.suppressed) return;
    if (edge==='cancel') this.active.cancelFire();
    else this.active.input('fire',true);
  }
  // A held control must be lifted before firing the Career weapon again.
  filter(intent:StreetIntent) {
    if (!intent.fire) this.suppressed=false;
    else if (this.active?.joined && this.active.state.session?.field?.player.rescue) this.suppressed=true;
    if (this.suppressed) intent.fire=false;
    const m=this.active;
    if (!m?.joined) return;
    m.input('fire',intent.fire);
    intent.fire=false;
    const pace=m.pace;
    intent.x*=pace;
    intent.y*=pace;
    if (pace<1) intent.fast=false;
  }
  before(position:Point) {
    this.previous.x=position.x;
    this.previous.z=position.z;
  }

  // Walking through the centre is enough. Keep the outer pavement available
  // to bystanders, and never take over on spawn, a camera turn or a teleport.
  walkIn(sim:StreetSimulation, elevation:number) {
    const m=this.active, site=this.site;
    if (!m || !site || m.joined || site.phase!=='riot' || m.owner) return;
    const p=sim.player, distance=marchDistance(site,p);
    if (distance>17) this.optedOut=undefined;
    if (this.optedOut===site.district || distance>12 || elevation>=1.5 ||
        !sim.body.grounded || sim.body.resting || sim.access.travel || sim.access.binoculars ||
        sim.lanaSki?.current || p.carId || p.aircraftId || p.arrest && p.arrest.phase!=='pursuit' || p.health<=0 ||
        !(sim.intent.x || sim.intent.y)) return;
    // The line can move to the edge of the march. Walking right past
    // a reachable officer there must use the same encounter as the centre.
    if ((distance>8 || sim.intent.fire) && !m.atCordon(p)) return;
    const moved=meters(this.previous,p);
    if (moved>.0001 && moved<1 && this.eligible(p)) return site.serial;
  }

  step(sim:StreetSimulation, dt:number, elevation:number) {
    const m=this.active, site=this.site;
    const pursued=sim.streetKitOnly && (sim.player.wanted || sim.player.arrest) && !sim.arrest?.locked;
    sim.arrest?.protectInCrowd?.(!!pursued && (!!m?.inCrowd(sim.player) ||
      this.nearby.some(other=>other.inCrowd(sim.player))));
    if (!m || !site) {
      this.flow?.step(sim,dt,undefined,this.nearby);
      return;
    }
    const p=sim.player, b=sim.body, s=m.state;
    for (const other of this.nearby) other.observe(dt,p,!!p.carId,true);
    const distance=marchDistance(site,p);
    const walking=!p.carId && !p.aircraftId && !sim.lanaSki?.current && (!p.arrest || p.arrest.phase==='pursuit') && p.health>0 &&
      !b.resting && !sim.access.travel && elevation<2.4;
    if (m.joined) {
      // Side streets, knockback, jumps, waiting and an idle joystick are
      // not exits. Count deliberate outward steps beyond the pavement.
      const moved=meters(this.previous,p);
      if (distance<=MARCH_BOUNDARY || moved>=1 || m.escorted || s.session?.field?.player.rescue || !m.pace) {
        this.outwardSteps=0;
      } else if (walking && (sim.intent.x || sim.intent.y)) {
        // Track net travel outside the edge. Pacing back and forth must not
        // slowly build up an exit. Contact impulses run after this check.
        const prior=Math.max(MARCH_BOUNDARY,marchDistance(site,this.previous));
        this.outwardSteps=Math.max(0,this.outwardSteps+distance-prior);
      }
      if (p.carId || p.aircraftId || sim.lanaSki?.current || p.arrest && p.arrest.phase!=='pursuit' || p.health<=0 ||
          this.outwardSteps>=2) this.leave();
    }
    const fromDoor=m.boarding ? m.escortPose()?.door : undefined;
    if (m.joined) {
      const escorting=m.escorted;
      m.play(dt,p,sim.intent,!this.renderer.thirdPersonOnFoot,sim);
      if (escorting!==m.escorted) this.suppressed=true;
      this.audio?.arcade(s);
      this.audio?.tick(s.elapsed,s.session!.tension/100,s.clash.active);
      for (const cue of s.events) this.audio?.cue(cue);
      s.events.length=0;
    } else m.observe(dt,p,!!p.carId);
    this.flow?.step(sim,dt,m,this.nearby);
    this.collide(sim,dt,distance,walking);
    // The joystick motor stops during assisted travel. Measure the movement
    // which survived wall collision, or the visible step through the van door.
    // Never feed this presentation velocity back into the player motor.
    if (m.joined && (m.escorted || s.session?.field?.player.rescue==='retreat')) {
      const from=fromDoor ?? this.previous;
      const to=m.boarding ? m.escortPose()?.door ?? p : p;
      const dx=to.x-from.x,dz=to.z-from.z;
      const rate=dt>0 && Math.hypot(dx,dz)<1 ? 1/dt : 0;
      this.guidedStep.travelX=dx*rate;
      this.guidedStep.travelZ=dz*rate;
    }
    if (m.joined && m.owner && this.reported!==site.serial) {
      this.reported=site.serial;
      return {serial:site.serial,district:site.district,owner:m.owner};
    }
  }

  private collide(sim:StreetSimulation,dt:number,distance:number,walking:boolean) {
    const m=this.active!, p=sim.player, b=sim.body;

    // Never displace visitors across floors, through an existing building,
    // or back onto the protest axis. Ignore spawns inside a vehicle.
    if (m.boarding || distance>80 || (!walking && !p.carId) || meters(p,this.previous)>2) return;
    const contact=m.contact(this.previous,p,p.carId?1.05:.34);
    const gap=meters(contact,p);
    if (!(gap>1e-6 && gap<2)) return;
    if (p.carId) {
      const car=sim.state.cars.find(c=>c.id===p.carId);
      if (car) {
        car.x=p.x=this.previous.x;
        car.z=p.z=this.previous.z;
        car.speed=p.speed=0;
      }
    } else {
      const q={x:p.x,y:b.y,z:p.z};
      const scale=Math.min(1,(meters(p,this.previous)+dt*8)/gap);
      sim.world.move(q,(contact.x-p.x)*scale,(contact.z-p.z)*scale,b.height);
      // The visibility graph knows the police fleet. The Career motor
      // additionally knows street geometry, fences and buildings.
      if (m.escorted) m.escortBlocked=meters(q,p)<gap*.25 ? m.escortBlocked+dt : 0;
      p.x=q.x;
      p.z=q.z;
      if (b.grounded) b.y=q.y;
    }
  }

  draw(dt:number) {
    const m=this.active;
    if (!this.view || !m) return;
    const v=m.state.duel.player;
    const escort=m.escortPose();
    const retreating=m.state.session?.field?.player.rescue==='retreat';
    const travel=escort || retreating ? this.guidedStep : undefined;
    const speed=travel ? Math.hypot(travel.travelX,travel.travelZ) : 0;
    const retreat=retreating && travel && speed>.01 ?
      {speed,yaw:Math.atan2(-travel.travelX,-travel.travelZ)} : undefined;
    this.renderer.marchPose=m.joined ? {travel,retreat,hands:m.hands(),escort,guard:!!v.guard,fall:m.fall,health:v.health} : undefined;
    if (this.flow?.walkers.length) this.view.update(m.state,dt,m.joined,this.frames,this.flow.walkers);
    else this.view.update(m.state,dt,m.joined,this.frames);
  }

  status(player:Point, canVisit:boolean):MarchStatus|undefined {
    const e=this.site, m=this.active;
    if (!e || (!m?.joined && marchDistance(e,player)>52)) return;
    const s=m?.state, u=s?.session, v=s?.duel.player;
    const target=m?.target();
    const hint=this.failureUntil ? 'Crowd unavailable · retrying shortly' :
      e.phase==='recovery' ? (m?.owner==='marchers'?'Rally complete':'Streets reopening') :
      e.phase==='gathering' ? 'The crowd is gathering' :
      !m?.joined ? (!canVisit?'Approach on foot':this.optedOut===e.district?'Watching · Join to return':'Walk into the crowd to take part') :
      m.escorted ? 'Escorted to the van' :
      u?.field?.player.rescue==='retreat' ? 'Moving to the ambulance' :
      u?.field?.player.rescue==='treatment' ? 'Receiving first aid' :
      u?.field?.player.rescue==='aboard' ? 'In the ambulance' :
      u?.field?.player.rescue ? 'Waiting for medical assistance' :
      v?.gloveBusy ? 'Dorashkat · Kthim automatik' :
      s?.contact.risk ? 'Hold Guard · break contact' :
      s?.gearNoticeTime ? s.gearNotice :
      s?.duel.messageTime ? s.duel.message :
      u?.crowd.line?.notice ? u.crowd.line.notice :
      u?.calling ? 'Rally in progress' :
      m.owner ? (m.owner==='marchers'?'Rally won':'Regroup')+' · Stay or walk away' :
      'Rallies '+(u?.rounds??0)+'/2 · '+(u?.near?'Tap Rally':'Reach the marker');
    return {serial:e.serial,district:e.district,name:e.name,phase:e.phase as MarchStatus['phase'],
      distance:m?.joined && target ? meters(player,target) : marchDistance(e,player),joined:!!m?.joined,escorted:!!m?.escorted,loading:this.preparing,
      canJoin:!m?.joined && canVisit && this.eligible(player),rounds:u?.rounds??0,progress:u?.progress??0,
      near:!!u?.near,target,targetDistance:target?meters(player,target):undefined,hint,
      protection:m?.joined && !m.escorted && !u?.field?.player.rescue ? m.protection() : undefined,
      kit:(m?.kit??'chalk') as Kit,ammo:{...v?.ammo},health:v?.health??100,stamina:s?.stamina??100,busy:!!(v?.action || v?.gloveBusy),throwSeconds:throwSeconds(v?.action)};
  }

  clear() {
    this.visualTiming?.finish('cancelled');this.visualTiming=undefined;
    ++this.generation;
    this.optedOut=undefined;
    this.leave();
    this.loading=undefined;
    this.March=undefined;
    this.nearby.length=this.frames.length=0;
    this.site=undefined;
    this.active=undefined;
    this.view?.dispose();
    this.view=undefined;
    this.guests.reserved.clear();
    this.guests.roster.clear();
    this.renderer.marchGuestIds=undefined;
    this.renderer.marchCitizenAssets=undefined;
    this.audio?.dispose();
    this.audio=undefined;
  }
  dispose() {
    this.clear();
    this.visits.clear();
    this.flow=undefined;
  }
}
