import {advanceGesture,beginIgnition,throwSeconds} from '../../revolucion/festivalIgnition.mjs';
import { gripPoint, careerKits as kits, startArcade } from '../../revolucion/arcade.mjs';
import { isClub, staffTip } from '../../revolucion/arcadeGrip.mjs';
import { novaFlight, novaPulses, novaSkyHeight, pulseInterval } from '../../revolucion/nova.mjs';
import { careerLimits } from '../../revolucion/streetSupplies.mjs';
import { marchHands } from './marchHands.mjs';
import { applyStreetHit } from './kitContact.mjs';
import { direction3 } from '../direction3.mjs';
import { traceShot } from '../shotCore.mjs';

// One local bag, independent of Career weapon slots, jobs, wallet and saves.
// These poses and projectiles use the original Revolucion item definitions,
// but pavement, walls, vehicles and pedestrians belong to the host city.
export class CareerKitSimulation {
  constructor() {
    this.duel=startArcade(null,{officers:[],support:[],followers:[]});
    this.duel.pebbles=true;
    // These are earned on the pavement. Keep only the acquired
    // protection for the current Career session, never medical timers.
    this.protection={mask:false,goggles:false,motorbike:false,gloves:false};
    this.duel.player.careerLighter=true;
    this.kit=/** @type {import('../../revolucion/arcade.mjs').Kit} */ ('chalk');
    this.ammo=this.duel.player.ammo;
    Object.assign(this.ammo,careerLimits,{staff:0,bat:0});
    this.held=this.tap=this.suppressed=false;
    this.player={x:0,z:0};
    this.elapsed=0;
    this.height=0;
  }
  get active() { return !!this.duel.player.selected; }
  get visible() {
    const d=this.duel;
    return this.active || !!(d.shots.length || d.zones.length || d.effects.length);
  }
  status() {
    return this.active ? {kit:this.kit,ammo:{...this.ammo},busy:!!this.duel.player.action,throwSeconds:throwSeconds(this.duel.player.action)} : undefined;
  }
  select(kind) {
    if (!Object.hasOwn(kits,kind) || this.duel.player.action?.spent) return false;
    this.cancel();
    if (isClub(kind)) this.ammo[kind]=1;
    this.duel.player.selected=this.kit=kind;
    return true;
  }
  cancel() {
    this.suppressed ||= this.held;
    this.held=this.tap=false;
    this.duel.player.action=null;
    this.duel.sounds.length=0;
  }
  pause() { this.cancel(); }
  holster() {
    this.cancel();
    this.duel.player.selected=null;
  }
  join(march) {
    // Use the exact bag reference for supply pickups and refills. Never
    // overwrite a partly used bag with a neighbouring district's starter kit.
    const s=march.state;
    for (const item of s.gearPickups) {
      if (this.protection[item.id]) item.taken=s.equipped[item.id]=true;
    }
    if (this.protection.gloves && s.starMist) s.starMist.glove.taken=true;
    if (this.ammo.bat) s.cheer.taken=true;
    s.duel.player.ammo=this.ammo;
    march.select(this.kit);
    this.holster();
  }
  leave(march) {
    if (march) {
      this.kit=march.kit;
      const s=march.state;
      for (const id of ['mask','goggles','motorbike']) this.protection[id] ||= s.equipped[id];
      this.protection.gloves ||= !!s.starMist?.glove.taken;
      Object.assign(this.ammo,march.state.duel.player.ammo);
    }
    this.holster();
  }
  fireEdge(edge) {
    if (!this.active) return;
    if (edge==='cancel') {
      if (!this.duel.player.action?.spent) this.cancel();
      this.held=this.tap=false;
    } else if (!this.held && !this.suppressed) this.held=this.tap=true;
  }
  filter(intent) {
    if (!intent.fire) this.suppressed=false;
    if (this.suppressed) intent.fire=false;
    if (!this.active) return;
    if (intent.fire && !this.held) this.tap=true;
    this.held=intent.fire;
    intent.fire=false;
  }
  hands() { return marchHands(this.duel.player); }
  step(sim,dt) {
    if (sim.paused || !(dt>0) || !this.visible) return;
    const {player:p,body:b,state}=sim,d=this.duel;
    if (state.mode!=='solo' || (!sim.streetKitOnly && state.missionId!=='free-roam') || state.phase!=='active') {
      this.holster();
      d.shots.length=d.effects.length=d.zones.length=0;
      return;
    }
    if (this.active && (p.health<=0 || p.carId || p.aircraftId || sim.lanaSki?.current ||
        p.arrest && p.arrest.phase!=='pursuit' || sim.access.travel || sim.access.binoculars ||
        sim.access.parachute?.open || b.resting || b.interaction!=='free')) this.holster();
    this.player.x=p.x;
    this.player.z=p.z;
    this.height=b.y;
    this.elapsed=state.elapsed;
    d.player.facing=-b.yaw;
    d.player.pitch=b.pitch;
    d.sounds.length=0;
    for (const list of [d.effects,d.zones]) for(let i=list.length-1;i>=0;i--) {
      if ((list[i].age+=dt)>=(list[i].life??.7)) list.splice(i,1);
    }
    if (d.shots.length) this.fly(sim,dt);
    if (this.active && !b.action && !p.reloadAt) this.act(sim,dt);
    else if (d.player.action) this.cancel();
    this.tap=false;
  }
  act(sim,dt) {
    const d=this.duel,p=d.player,kind=this.kit,spec=kits[kind];
    if (this.tap && !p.action && sim.body.stamina>=spec.cost && this.ammo[kind]!==0) {
      p.action={id:++d.serial,author:-1,kind,age:0,phase:'wind',time:this.elapsed,...spec,
        charge:0,spent:false,resolved:false,targets:[],hand:null,pulses:0};
      beginIgnition(p);
      if (kind==='ink' || kind==='chalk') p.action.recovery=.14;
    }
    const a=p.action;
    if (!a) return;
    advanceGesture(a,this.held,dt);
    if (kind==='ink' && this.held && !a.spent) {
      a.age=Math.min(a.wind,a.age);
      a.charge=Math.min(1,a.charge+dt/.85);
      return;
    }
    if (a.age<a.wind) return;
    if (!a.spent) {
      if (sim.body.stamina<spec.cost || d.shots.length>=32) {p.action=null;return;}
      a.spent=true;
      sim.body.stamina-=spec.cost;
      if (kind!=='pad' && !isClub(kind)) this.ammo[kind]--;
      if (isClub(kind)) d.sounds.push({...sim.eye(),id:a.id,kind,author:-1,result:'miss',material:''});
      else if (kind!=='nova') this.release(sim,a);
    }
    const age=a.age-a.wind;
    a.phase=age<a.active?'active':age<a.active+a.follow?'follow':'recover';
    if (isClub(kind) && age<a.active && !a.resolved) {
      const hand=gripPoint(this.player,p);
      hand.y+=this.height;
      // Sweep the visible shaft during the strike. A wall between the
      // shoulder and grip must also stop it, even in follow camera.
      a.resolved=this.strike(sim,a,sim.eye(),hand) || this.strike(sim,a,hand,staffTip(hand,p));
    }
    if (kind==='nova' && a.pulses<novaPulses && age>=a.pulses*pulseInterval && d.shots.length<32)
      this.release(sim,{...a,id:++d.serial,novaBeat:a.pulses++});
    if (age>=a.active+a.follow+a.recovery) p.action=null;
  }
  strike(sim,a,from,to) {
    const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
    const length=Math.hypot(dx,dy,dz);
    if (!length) return false;
    const dir={x:dx/length,y:dy/length,z:dz/length};
    const {hit,target}=traceShot(sim.world,from,dir,length,sim.cars(),sim.state.npcs);
    if (hit.kind==='air') return false;
    this.contact(sim,a,hit,target,dir);
    return true;
  }
  release(sim,a) {
    const d=this.duel,kind=a.kind,eye=sim.eye(),cars=sim.cars();
    const dir=direction3(sim.body.yaw,sim.body.pitch);
    const range=kind==='pad'?1.55:kind==='ink'?32:kind==='nova'?28:16;
    const {hit,target}=traceShot(sim.world,eye,dir,range,cars,sim.state.npcs);
    const at=gripPoint(this.player,d.player);
    at.y+=this.height;
    d.sounds.push({...at,id:a.id,kind,author:-1,result:'miss',material:''});
    if (kind==='pad') {
      if (hit.kind!=='air') this.contact(sim,a,hit,target,dir);
      return;
    }
    // Cover between the player's body and the release hand still blocks
    // the throw even if a shoulder camera can see beyond that corner.
    const arm=Math.hypot(at.x-eye.x,at.y-eye.y,at.z-eye.z);
    const handDir={x:(at.x-eye.x)/arm,y:(at.y-eye.y)/arm,z:(at.z-eye.z)/arm};
    const block=traceShot(sim.world,eye,handDir,arm,cars,sim.state.npcs);
    if (block.hit.kind!=='air') return this.contact(sim,a,block.hit,block.target,handDir);
    const goal=hit.point;
    const dx=goal.x-at.x,dy=goal.y-at.y,dz=goal.z-at.z;
    const nova=kind==='nova'?novaFlight(a.novaBeat):null;
    const speed=nova?.speed??(kind==='ink'?23+11*a.charge:kind==='bloom'?11:14);
    const lift=nova?.lift??(kind==='ink'?0:kind==='bloom'?6:3);
    const time=Math.max(.001,Math.hypot(dx,dy,dz)/speed);
    const sky=!!nova && hit.kind==='air' && goal.y-eye.y>=novaSkyHeight;
    d.shots.push({...at,kind,action:a,age:0,resting:false,life:sky?time:2.4,
      vx:dx/time,vy:dy/time+lift*time,vz:dz/time,gravity:2*lift});
  }
  fly(sim,dt) {
    const shots=this.duel.shots,cars=sim.cars();
    for(let i=shots.length-1;i>=0;i--) {
      const q=shots[i],span=Math.min(dt,q.life-q.age);
      const dy=q.vy-span*q.gravity*.5,speed=Math.hypot(q.vx,dy,q.vz);
      const dir={x:q.vx/speed,y:dy/speed,z:q.vz/speed};
      const {hit,target}=traceShot(sim.world,q,dir,speed*span,cars,sim.state.npcs);
      q.age+=span;
      if (hit.kind!=='air' || q.age>=q.life-1e-8) {
        if (hit.kind!=='air' || q.kind==='nova') this.contact(sim,q.action,hit,target,dir);
        shots.splice(i,1);
      } else {
        q.x+=q.vx*span;
        q.y+=dy*span;
        q.z+=q.vz*span;
        q.vy-=q.gravity*span;
      }
    }
  }
  contact(sim,a,hit,target,dir) {
    const d=this.duel,kind=a.kind,point=hit.point;
    const car=hit.kind==='car' && !target && sim.cars().find(c=>c.id===hit.objectId);
    const material=target?'body':car?'metal':hit.kind==='ground'?'asphalt':hit.kind==='air'?'':'wall';
    const effect={...point,id:a.id,kind,age:0,time:this.elapsed,author:-1,target:null,material,
      points:0,result:'hit',dx:dir.x,dz:dir.z,pebble:kind==='ink',novaBeat:a.novaBeat,airburst:!material};
    if (d.effects.length>=24) d.effects.shift();
    d.effects.push(effect);
    d.sounds.push(effect);
    if (kind==='bloom' || kind==='flare' && hit.kind==='ground') {
      if (d.zones.length>=6) d.zones.shift();
      d.zones.push({...point,id:a.id,author:-1,age:0,life:3.2,radius:1.6,
        kind:kind==='flare'?'flare':undefined,cosmetic:kind==='bloom'});
    }
    applyStreetHit(sim,a,hit,target,dir,car);
  }
}
