import type { StreetRenderer } from '../StreetRenderer';
import type { StreetSimulation, StreetIntent } from '../StreetSimulation.mjs';
import type { Point } from '../../shared/engine.mjs';
import type { Kit } from '../../revolucion/arcade.mjs';
import type { MarchAudio } from '../../revolucion/sound';
import type { District } from '../../revolucion/districtLife.mjs';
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

// One cast, one camera and one interactive street. Adjacent streets borrow
// the same pose atlas and vehicle geometry. Other unexpired visits sleep.
export class CareerDistricts {
  private visits = new Map<number,CareerMarch>();
  private readonly nearby:CareerMarch[] = [];
  private readonly frames:District[] = [];
  private March?:typeof CareerMarch;
  private loading?:{ events:Site[]; player:Point };
  private view?:CareerMarchView;
  private audio?:MarchAudio;
  private site?:Site;
  private generation=0;
  private get preparing() { return !!this.loading; }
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

  private visit(site:Site, March:typeof CareerMarch) {
    let march=this.visits.get(site.serial);
    if (!march) {
      march=new March(site,this.renderer.quality==='battery'?30:60);
      if (this.renderer.simulation) march.fitStreet(this.renderer.simulation.world);
      this.visits.set(site.serial,march);
    }
    march.event=site;
    return march;
  }

  // Only called on the host's district refresh, never per render. Rank by
  // distance to the full road segment, even if approaching its unmarked end.
  private refresh(events:Site[], player:Point, March:typeof CareerMarch) {
    const site=this.site!;
    const battery=this.renderer.quality==='battery';
    this.active=this.visit(site,March);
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
    const site:Site|undefined = streamedMarch(events,player,this.site);
    for (const key of this.visits.keys())
      if (!events.some(e=>e.serial===key)) this.visits.delete(key);
    if (!site) {
      if (this.site) this.clear();
      return;
    }
    if (this.site?.serial!==site.serial || site.phase!=='riot') {
      this.leave();
      this.optedOut=undefined;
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
    void this.loadLayer().then(async layer=>{
      if (token!==this.generation) return;
      const view=new layer.CareerMarchView(this.renderer.scene,this.renderer.camera);
      this.view=view;
      const ready=await view.ready;
      if (token!==this.generation || !this.loading) return;
      if (!ready) throw new Error('Revolucion actors unavailable');
      this.audio=new layer.MarchAudio();
      this.refresh(this.loading.events,this.loading.player,layer.CareerMarch);
      this.March=layer.CareerMarch;
      this.loading=undefined;
    }).catch(error=>{
      if (token!==this.generation) return;
      const failedSite=this.site;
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
    for (const other of this.nearby) other.observe(dt,p,!!p.carId,true);
    const distance=marchDistance(site,p);
    const walking=!p.carId && !p.aircraftId && !sim.lanaSki?.current && !p.arrest && p.health>0 &&
      !b.resting && !sim.access.travel && elevation<2.4;
    if (m.joined && (!walking || distance>17 || Date.now()>=site.until)) this.leave();
    if (m.joined) {
      m.play(dt,p,sim.intent,!this.renderer.thirdPersonOnFoot,sim);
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
    this.view.update(m.state,dt,m.joined,this.frames);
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
    this.loading=undefined;
    this.March=undefined;
    this.nearby.length=this.frames.length=0;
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
