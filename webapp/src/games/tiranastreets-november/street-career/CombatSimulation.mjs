import {FireResponse} from './city/fireResponse.mjs';
import { burnSeconds, ignition } from '../revolucion/vehicleFire.mjs';
import { exitPoint } from './vehicleCore.mjs';
import { reportCrime } from '../shared/cityLife.mjs';
import { groundHeight } from '../../tirana-east/terrainCore.mjs';
import { direction3, pointAlong } from './spatialCore.mjs';
import {findFlightTarget,guideMissile,targetDirection} from './flightTargeting.mjs';

// Visual bounds only. Resolve the exact struck face from the same nearby
// solid used by cast(), including courtyard walls. Never select a building
// on the opposite side of the street or emit masonry from a roof or prop.
function fractureFace(world,hit) {
  const {x,y,z}=hit.point,n=hit.normal;
  if(!n || Math.abs(n.y)>.001 || !(Math.hypot(n.x,n.z)>.999))return;
  for(const b of world.nearby(x,z)){
    if(b.fixture || String(b.id)!==String(hit.objectId) || y<b.minY || y>b.h)continue;
    for(const ring of [b.p,...(b.holes??[])]){
      for(let i=0,j=ring.length-1;i<ring.length;j=i++){
        const a=ring[j],c=ring[i];
        const da=(a[0]-x)*n.x+(a[1]-z)*n.z,dc=(c[0]-x)*n.x+(c[1]-z)*n.z;
        if(Math.abs(da)>.005 || Math.abs(dc)>.005)continue;
        const u=(a[0]-x)*n.z-(a[1]-z)*n.x,v=(c[0]-x)*n.z-(c[1]-z)*n.x;
        const left=Math.min(u,v),right=Math.max(u,v);
        if(left<=.001 && right>=-.001 && right-left>.12)
          return {nx:n.x,nz:n.z,left,right,bottom:b.minY,top:b.h};
      }
    }
  }
}

/** Fixed-step gameplay. Rendering consumes events; it never decides damage. */
export class CombatSimulation {
  constructor(sim) {
    this.sim = sim;
    this.missiles = [];
    this.fires = new Map();
    this.fixtureFires = new Map();
    if(sim.streetKitOnly)this.response=new FireResponse(sim);
    this.serial = 0;
    this.injuryFeedback = new WeakMap();
  }
  emit(kind, point, extra = {}) {
    const s = this.sim.state;
    s.effects.push({ id: ++s.effectSeq, at: s.elapsed, kind, x: point.x, y: point.y, z: point.z,
      toX: point.x, toY: point.y, toZ: point.z, owner: 'local', weapon: '', ...extra });
  }
  actorHit(target, attacker) {
    const now=this.sim.state.elapsed,previous=this.injuryFeedback.get(target);
    if(previous!==undefined&&now>=previous&&now-previous<.12)return;
    this.injuryFeedback.set(target,now);
    const floor=target===this.sim.player?this.sim.body.y:target.y??groundHeight(target.x,target.z);
    this.emit('blood',{x:target.x,y:floor+.95,z:target.z},{floorY:floor,
      toX:target.x-(attacker?.x??target.x),toY:.15,toZ:target.z-(attacker?.z??target.z)});
  }
  launch(aircraft, yaw, pitch, targetId = null) {
    if (this.sim.streetKitOnly) return false;
    const now = this.sim.state.elapsed;
    if (now < aircraft.nextMissile || !aircraft.missiles || this.missiles.length >= 8) return false;
    const target=targetId?findFlightTarget(this.sim,aircraft,yaw,pitch,targetId):null;
    const locked=target?.id===targetId?target:null;
    const d = locked?targetDirection(aircraft,locked).direction:direction3(yaw, pitch);
    const clearance = this.sim.world.cast(aircraft, d, 5, this.sim.cars());
    const from = pointAlong(aircraft, d, Math.min(5, clearance.kind === 'air' ? 5 : Math.max(0, clearance.distance - .2)));
    reportCrime(this.sim.state, this.sim.player, 65);
    aircraft.nextMissile = now + .8;
    aircraft.missiles--;
    this.missiles.push({ id: ++this.serial, ...from, direction: d, age: 0, owner: aircraft.pilot,targetId:locked?.id??null });
    this.emit('launch', from, { weapon: aircraft.kind + 'Missile' });
    return true;
  }
  damageVehicle(car, amount, owner = this.sim.player, cause = 'collision') {
    if (car.destroyed || !Number.isFinite(amount) || amount <= 0) return;
    // A health bar measures mechanical condition, not a fuel-tank fuse. Small
    // arms damage panels/components; only a substantial explosive hit adds heat.
    if (cause === 'bullet') amount *= /armored|military|tank/.test(car.forceVehicle || car.model) ? .08 : .18;
    if (owner === this.sim.player && car.driver !== owner.id && cause !== 'heat') reportCrime(this.sim.state, owner, car.forceVehicle ? 70 : 25);
    car.health = Math.max(0, (car.health ?? 140) - amount);
    car.damageCause = cause;
    if (cause === 'explosive' && amount >= 65 && car.health <= 50 && !this.fires.has(car.id)) {
      car.burning = true;
      this.fires.set(car.id, { car, owner, started: this.sim.state.elapsed, until: this.sim.state.elapsed + 25, tick: 0 });
      this.emit('ignite', { ...car, y: groundHeight(car.x, car.z) + .8 });
    }
    if (car.health > 0) return;
    car.destroyed = true;
    car.speed = car.vx = car.vz = 0;
    const driver = this.sim.state.players[car.driver];
    if (driver) {
      // Collision impulses and blast exposure already injure occupants. Engine
      // failure alone must not kill them or add a second impact injury.
      driver.carId=null;
      const exit=exitPoint(this.sim.state,car,this.sim.world);
      if(exit){driver.x=exit.x;driver.z=exit.z;}
      if(driver===this.sim.player)Object.assign(this.sim.body,{interaction:driver.health>0?'free':'dead',action:null,y:groundHeight(driver.x,driver.z)+.08,vx:0,vy:0,vz:0});
    }
    car.driver = null;
    const fire = this.fires.get(car.id);
    const explosiveFailure = cause === 'explosive' && amount >= 100 || cause === 'heat' && fire && this.sim.state.elapsed - fire.started >= 10;
    if (!explosiveFailure) {
      this.emit('vehicle-disabled', { ...car, y: groundHeight(car.x, car.z) + .8 });
      return;
    }
    car.exploded = true;
    this.emit('vehicle-explosion', { ...car, y: groundHeight(car.x, car.z) + .8 }, { radius: 7 });
    // A single transition produces one blast. Wrecks cannot explode repeatedly.
    this.blast({ x: car.x, y: groundHeight(car.x, car.z) + .8, z: car.z }, 7, 70, owner, car.id);
  }
  // Only a swept first contact can create damage. Never infer a target
  // from a splash radius or re-trace past a wall to a nearby fixture.
  streetImpact(hit,weapon,dir,car) {
    const {point,objectId,kind,normal}=hit;
    const fixture=kind==='wall' && (/^(?:shelter:|bin:|trunk:|kiosk:|piramida-kiosk-)/.test(objectId) ||
      this.response && objectId!=null && !/^(?:signal:|lamp:|rail:|bridge:|pyramid-step)/.test(objectId));
    this.emit('hit',point,{weapon,objectId,hitKind:kind,nx:normal?.x??-dir.x,
      ny:normal?.y??-dir.y,nz:normal?.z??-dir.z,incident:dir});
    if (weapon!=='flare') return;
    const now=this.sim.state.elapsed,until=now+burnSeconds;
    if (fixture) {
      if (this.fixtureFires.has(objectId) || this.fixtureFires.size>=12) return;
      // The burning contact stays on the surface. Structural collision and
      // building ownership never change. Keep the district timer independent.
      const fire={...point,until:this.response?now+300:until};
      this.fixtureFires.set(objectId,fire);
      this.response?.alert(objectId,fire);
      reportCrime(this.sim.state,this.sim.player,25);
    } else if (car) {
      // Civilian traffic brakes on ignition in updateTraffic. Keep occupied
      // player cars, emergency units, pedal cycles and passenger buses intact.
      if (car.driver || car.forceVehicle || car.service || car.model==='tirana-bus' ||
          car.bikeType && !['city-scooter','street-motorcycle'].includes(car.bikeType) ||
          car.destroyed || car.burning || this.fires.has(car.id)) return;
      const street={fire:ignition({x:car.x,z:car.z,yaw:car.heading},point)};
      car.burning=true;
      car.speed=car.vx=car.vz=0;
      const c=Math.cos(car.heading),s=Math.sin(car.heading),dx=point.x-car.x,dz=point.z-car.z;
      const contact={x:c*dx-s*dz,z:s*dx+c*dz,y:point.y-groundHeight(car.x,car.z)};
      const fire={car,street,contact,started:now,until};
      this.fires.set(car.id,fire);
      this.response?.alert(car.id,fire);
    } else return;
    this.emit('ignite',point,{objectId,weapon});
  }
  fireSources(viewer) {
    const sources=[...this.fixtureFires.values()];
    for (const {car,contact} of this.fires.values()) {
      const c=Math.cos(car.heading),s=Math.sin(car.heading);
      sources.push(contact ? {x:car.x+c*contact.x+s*contact.z,z:car.z-s*contact.x+c*contact.z,
        y:groundHeight(car.x,car.z)+contact.y} : {x:car.x,z:car.z,y:groundHeight(car.x,car.z)+.8});
    }
    const distance=p=>(p.x-viewer.x)**2+(p.z-viewer.z)**2;
    return sources.sort((a,b)=>distance(a)-distance(b));
  }
  impact(hit, amount = 32, explosive = false, muzzle) {
    const car = this.sim.cars().find(c => c.id === hit.objectId);
    if (car && !explosive && hit.kind==='car')this.sim.driverEncounters?.hit(car,hit.point,muzzle,amount);
    if (car) this.damageVehicle(car, amount, this.sim.player, explosive ? 'explosive' : 'bullet');
    if (!explosive) return;
    this.emit('blast', hit.point, { radius: 11 });
    if (hit.kind === 'wall') {
      const section = this.sim.world.fracture(hit.objectId, hit.point, 3.2);
      if (section) {
        const face=this.sim.streetKitOnly ? fractureFace(this.sim.world,hit) : undefined;
        this.emit('fracture', section, {radius:section.radius,objectId:hit.objectId,...(face?{face}:{})});
      }
    }
    this.blast(hit.point, 11, 100, this.sim.player, car?.id);
  }
  blast(point, radius, amount, owner, ignoreCar) {
    const sim = this.sim;
    for (const n of [...sim.state.npcs, ...Object.values(sim.state.players)]) {
      const target = { x: n.x, y: (n === sim.player ? sim.body.y : n.y ?? groundHeight(n.x,n.z)) + .9, z: n.z };
      const distance = Math.hypot(target.x-point.x,target.y-point.y,target.z-point.z);
      if (n.health > 0 && distance < radius && sim.world.clear(point, target))
        sim.damage(n, amount * (1 - distance / (radius * 1.2)), owner);
    }
    for (const car of sim.cars()) {
      if (car.id === ignoreCar || car.destroyed) continue;
      const target = { x: car.x, y: groundHeight(car.x,car.z)+.9, z: car.z };
      const d = Math.hypot(car.x-point.x,target.y-point.y,car.z-point.z);
      if (d < radius && sim.world.clear(point,target)) this.damageVehicle(car, amount*(1-d/(radius*1.2)), owner, 'explosive');
    }
  }
  step(dt) {
    this.response?.step(dt);
    const missileTargets=this.missiles.length?this.sim.cars():[];
    for (let i = this.missiles.length-1; i >= 0; i--) {
      const m = this.missiles[i];
      if(m.targetId){
        const target=missileTargets.find(c=>c.id===m.targetId&&!c.destroyed&&(c.health??1)>0);
        if(target){
          const aim=targetDirection(m,target),sight=this.sim.world.cast(m,aim.direction,aim.distance,missileTargets);
          if(sight.kind==='air'||sight.objectId===target.id)guideMissile(m,target,dt);
          else m.targetId=null;
        }else m.targetId=null;
      }
      const travel = 95 * dt;
      const hit = this.sim.world.cast(m, m.direction, travel, missileTargets);
      m.age += dt;
      if (hit.kind !== 'air') {
        // Move the blast slightly away from the surface so cover rays start outside it.
        hit.point = pointAlong(hit.point, m.direction, -.12);
        this.impact(hit, 160, true);
        this.missiles.splice(i, 1);
      } else if (m.age > 8) this.missiles.splice(i, 1);
      else Object.assign(m, pointAlong(m, m.direction, travel));
    }
    for (const [id, fire] of this.fixtureFires)
      if (this.sim.state.elapsed>=fire.until) this.fixtureFires.delete(id);
    for (const [id, fire] of this.fires) {
      if (fire.street) {
        // A Flaka fire can be put out by the district responders. The
        // deadline still applies if the player leaves the streamed area.
        const car=fire.car;
        // The district owns its own suppression clock. Free-roam contacts
        // instead advance from the host clock, even after the bag is closed.
        if (fire.contact && fire.street.fire)
          fire.street.fire.age=this.sim.state.elapsed-fire.started;
        if (fire.street.fire && this.sim.state.elapsed<fire.until) continue;
        if (fire.street.charred || fire.street.fire) {
          fire.street.charred=car.charred=true;
          fire.street.fire=null;
          car.health=0;
          car.destroyed=true;
          car.damageCause='heat';
          // Once destroyed a wreck stays disabled even when the fire crew
          // arrives. Only the residual fire is suppressible afterwards.
          if(this.response&&fire.contact&&this.fixtureFires.size<12){
            const remains={x:car.x,z:car.z,y:groundHeight(car.x,car.z)+.84,until:this.sim.state.elapsed+270};
            this.fixtureFires.set(id,remains);
            const call=this.response.calls.get(id);
            if(call)call.site=remains;
            else this.response.alert(id,remains);
          }
          this.emit('vehicle-disabled',{...car,y:groundHeight(car.x,car.z)+.8});
        }
        car.burning=false;
        this.fires.delete(id);
        continue;
      }
      if (this.sim.state.elapsed > fire.until) { fire.car.burning = false; this.fires.delete(id); continue; }
      fire.tick += dt;
      if (fire.tick >= .5) {
        fire.tick -= .5;
        this.damageVehicle(fire.car, 2.5, fire.owner, 'heat');
        const p = this.sim.player;
        if (p.health > 0 && !p.aircraftId && Math.hypot(p.x-fire.car.x,p.z-fire.car.z)<3.2)
          this.sim.damage(p, 3, fire.owner);
      }
    }
  }
}
