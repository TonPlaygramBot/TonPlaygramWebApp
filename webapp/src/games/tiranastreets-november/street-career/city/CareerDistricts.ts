import type { StreetRenderer } from '../StreetRenderer';
import type { StreetSimulation, StreetIntent } from '../StreetSimulation.mjs';
import type { Point } from '../../shared/engine.mjs';
import type { Kit } from '../../revolucion/arcade.mjs';
import type { MarchAudio } from '../../revolucion/sound';
import type { CareerMarch } from './careerMarch.mjs';
import type { CareerMarchView } from './CareerMarchView';
import { cityEvents, marchDistance, meters, streamedMarch } from './events.mjs';

type Site = ReturnType<typeof cityEvents>[number];
export type MarchStatus = {
  serial:number; name:string; phase:'gathering'|'riot'|'recovery'; distance:number;
  joined:boolean; canJoin:boolean; loading:boolean; near:boolean; rounds:number;
  progress:number; targetDistance?:number; target?:Point & {id:string;name:string};
  hint?:string; kit:Kit; ammo:Record<string,number>; health:number; stamina:number; busy:boolean;
};

const load = async () => {
  const [{CareerMarch},{CareerMarchView},{MarchAudio}] = await Promise.all([
    import('./careerMarch.mjs'), import('./CareerMarchView'), import('../../revolucion/sound')
  ]);
  return {CareerMarch,CareerMarchView,MarchAudio};
};

// One streamed cast for the nearest scheduled district. Keep only simulation
// records for the other unexpired visits, never their GLBs or audio voices.
export class CareerDistricts {
  private visits = new Map<number,CareerMarch>();
  private view?:CareerMarchView;
  private audio?:MarchAudio;
  private site?:Site;
  private generation=0;
  private preparing=false;
  private failureUntil=0;
  private previous={x:0,z:0};
  private suppressed=false;
  private optedOut?:number;
  active?:CareerMarch;
  get joined() { return !!this.active?.joined; }

  private readonly renderer:StreetRenderer;
  private readonly loadLayer:typeof load;
  constructor(renderer:StreetRenderer, loadLayer=load) {
    this.renderer=renderer;
    this.loadLayer=loadLayer;
  }

  sync(events:Site[], player:Point) {
    const site:Site|undefined = streamedMarch(events,player,this.site);
    for (const key of this.visits.keys())
      if (!events.some(e=>e.serial===key)) this.visits.delete(key);
    if (site?.serial===this.site?.serial && site?.phase===this.site?.phase &&
        (!site || this.active || this.preparing || Date.now()<this.failureUntil)) return;
    const serialChanged = this.site?.serial!==site?.serial;
    if (!site) { this.clear(); return; }
    if (serialChanged || site.phase!=='riot') {
      this.leave();
      this.optedOut=undefined;
    }
    this.site = site;
    if (this.active && !serialChanged) {
      this.active.event=site;
      return;
    }
    this.active=undefined;
    this.view?.update(null,0,false);
    const token = ++this.generation;
    this.preparing=true;
    this.failureUntil=0;
    void this.loadLayer().then(async layer=>{
      if (token!==this.generation) return;
      const view = this.view ??= new layer.CareerMarchView(this.renderer.scene,this.renderer.camera);
      const ready=await view.ready;
      if (token!==this.generation) return;
      if (!ready) throw new Error('Revolucion actors unavailable');
      let march = this.visits.get(site.serial);
      if (!march) {
        march = new layer.CareerMarch(site,this.renderer.quality==='battery'?30:60);
        if (this.renderer.simulation) march.fitStreet(this.renderer.simulation.world);
      }
      march.event=site;
      this.visits.set(site.serial,march);
      this.active=march;
      this.audio ??= new layer.MarchAudio();
      this.preparing=false;
    }).catch(error=>{
      if (token!==this.generation) return;
      this.view?.dispose();
      this.view=undefined;
      this.failureUntil=Date.now()+30000;
      this.preparing=false;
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
    if (!paused) this.resume(volume);
    return true;
  }
  leave(manual=false) {
    if (!this.joined) return;
    if (manual) this.optedOut=this.site?.serial;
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
    if (this.optedOut===site.serial || distance>8 || elevation>=1.5 ||
        !sim.body.grounded || sim.body.resting || sim.access.travel || sim.access.binoculars ||
        sim.lanaSki?.current || p.carId || p.aircraftId || p.arrest || p.health<=0 ||
        sim.intent.fire || !(sim.intent.x || sim.intent.y)) return;
    const moved=meters(this.previous,p);
    if (moved>.0001 && moved<1 && this.eligible(p)) return site.serial;
  }

  step(sim:StreetSimulation, dt:number, elevation:number) {
    const m=this.active, site=this.site;
    if (!m || !site) return;
    const p=sim.player, b=sim.body, s=m.state;
    const distance=marchDistance(site,p);
    const walking=!p.carId && !p.aircraftId && !sim.lanaSki?.current && !p.arrest && p.health>0 &&
      !b.resting && !sim.access.travel && elevation<2.4;
    if (m.joined && (!walking || distance>17 || Date.now()>=site.until)) this.leave();
    if (m.joined) {
      m.play(dt,p,sim.intent,!this.renderer.thirdPersonOnFoot);
      this.audio?.arcade(s);
      this.audio?.tick(s.elapsed,s.session!.tension/100,s.clash.active);
      for (const cue of s.events) this.audio?.cue(cue);
      s.events.length=0;
      if (m.owner) {
        const result={serial:site.serial,district:site.district,owner:m.owner};
        this.leave();
        return result;
      }
    } else m.observe(dt,p,!!p.carId);

    // Never displace visitors across floors, through an existing building,
    // or back onto the protest axis. Ignore spawns inside a vehicle.
    if (distance>80 || (!walking && !p.carId) || meters(p,this.previous)>2) return;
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
      p.x=q.x;
      p.z=q.z;
      if (b.grounded) b.y=q.y;
    }
  }

  draw(dt:number) {
    const m=this.active;
    if (!this.view || !m) return;
    const v=m.state.duel.player;
    this.renderer.marchPose=m.joined ? {hands:m.hands(),guard:!!v.guard,fall:v.fall,health:v.health} : undefined;
    this.view.update(m.state,dt,m.joined);
  }

  status(player:Point, canVisit:boolean):MarchStatus|undefined {
    const e=this.site, m=this.active;
    if (!e || marchDistance(e,player)>52) return;
    const s=m?.state, u=s?.session, v=s?.duel.player;
    const target=m?.target();
    const hint=this.failureUntil ? 'Crowd unavailable · retrying shortly' :
      e.phase==='recovery' ? (m?.owner==='marchers'?'Rally complete':'Streets reopening') :
      e.phase==='gathering' ? 'The crowd is gathering' :
      !m?.joined ? (!canVisit?'Approach on foot':this.optedOut===e.serial?'Watching · Join to return':'Walk into the crowd to take part') :
      s?.contact.risk ? 'Hold Guard · break contact' :
      s?.duel.messageTime ? s.duel.message :
      u?.calling ? 'Rally in progress' : 'Rallies '+(u?.rounds??0)+'/2 · '+(u?.near?'Tap Rally':'Reach the marker');
    return {serial:e.serial,name:e.name,phase:e.phase as MarchStatus['phase'],
      distance:m?.joined && target ? meters(player,target) : marchDistance(e,player),joined:!!m?.joined,loading:this.preparing,
      canJoin:canVisit && this.eligible(player),rounds:u?.rounds??0,progress:u?.progress??0,
      near:!!u?.near,target,targetDistance:target?meters(player,target):undefined,hint,
      kit:(m?.kit??'chalk') as Kit,ammo:{...v?.ammo},health:v?.health??100,stamina:s?.stamina??100,busy:!!v?.action};
  }

  clear() {
    ++this.generation;
    this.optedOut=undefined;
    this.leave();
    this.preparing=false;
    this.site=undefined;
    this.active=undefined;
    this.view?.dispose();
    this.view=undefined;
    this.audio?.dispose();
    this.audio=undefined;
  }
  dispose() {
    this.clear();
    this.visits.clear();
  }
}
