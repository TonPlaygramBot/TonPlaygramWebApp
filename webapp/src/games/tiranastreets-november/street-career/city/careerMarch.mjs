import {setupPyramidOpening,stepPyramidOpening} from './pyramidOpening.mjs';
import {stepObservedBatons} from '../../revolucion/arcade.mjs';
import {PYRAMID_VAN_BAYS} from '../../revolucion/pyramidFleet.mjs';
import {isClub} from '../../revolucion/arcadeGrip.mjs';
import { careerLimits } from '../../revolucion/streetSupplies.mjs';
import { marchSweep } from './kitContact.mjs';
import {marchHands} from './marchHands.mjs';
import { startContest } from '../../revolucion/districtContest.mjs';
import { hasBonus } from '../../revolucion/gear.mjs';
import { startLight } from '../../revolucion/mistLight.mjs';
import { DistrictFlow } from './districtFlow.mjs';
import { begin, step } from '../../revolucion/campaign.mjs';
import { preset } from '../../revolucion/session.mjs';
import { atCordon } from '../../revolucion/officerResponse.mjs';
import { districts, toLocal, toWorld } from '../../revolucion/cityWalk.mjs';
import { advanceDistrict, district, inDistrictFrame, leaveGathering, slideBay } from '../../revolucion/districtLife.mjs';
import { mediaBay } from '../../revolucion/newsroom.mjs';
import { vanPose, custodyBayFor } from '../../revolucion/parkedVan.mjs';
import { hasRails, slideRails } from '../../revolucion/railCollision.mjs';
import { commandArcade, cancelArcade, careerKits as kits } from '../../revolucion/arcade.mjs';
import { createResponse, strideScale } from '../../revolucion/playerResponse.mjs';
import { leaveCustody } from '../../revolucion/custody.mjs';
import { resetLiveContact } from '../../revolucion/contact.mjs';
import { takedownFall } from '../../revolucion/batonSequence.mjs';
import { resetObstacles } from '../../revolucion/streetObstacles.mjs';
import { ringRadius } from '../../revolucion/rallyGuide.mjs';
import { groundHeight } from '../../../tirana-east/terrainCore.mjs';
import { CITY_COMPLETION } from '../../../tirana-city-completion/data.mjs';
import { meters } from './events.mjs';
import { vehicleSize } from '../../shared/trafficSimulation.mjs';
import { burnSeconds } from '../../revolucion/vehicleFire.mjs';

const containers=CITY_COMPLETION.fixtures.filter(p=>p.kind==='waste_container');

// This adapter owns only a district encounter. The same Career player,
// inventory, vehicle, camera, clock and collision world survive every visit.
export class CareerMarch {
  constructor(event, count = 60, pyramidStart = false) {
    this.event = event;
    const s = this.state = begin(0, false, { ...preset('free'), count, career:true,
      pyramidStart, district:event.district, seed:event.serial });
    // Reuse the actual municipal container positions already drawn by
    // CityCompletionLayer. Small fixed litter baskets aren't rollable bins.
    s.duel.player.careerLighter=true;
    Object.assign(s.duel.player.ammo,careerLimits,{staff:0,bat:0});
    this.sweep=(from,to,local,action)=>marchSweep(this.host,event.district,from,to,local,action,s.session.field.streetCars);
    s.duel.mappedBins = containers.flatMap(fixture=>{
      const {x,z}=toLocal(event.district,fixture);
      return Math.abs(x)<=8 && z>=-69 && z<=2 ? [{fixture:fixture.id,x,z}] : [];
    });
    this.joined = false;
    this.escortBlocked = 0;
    this.splashX = this.splashZ = 0;
    /** @type {import('../../revolucion/arcade.mjs').Kit} */
    this.kit = 'chalk';
    this.pending = 0;
    this.ambient = district(event.district, s.session, s.trucks);
    this.ambient.van = s.duel.van;
    if (s.session.config.pyramidStart) setupPyramidOpening(s);
    this.action = this.tap = this.guard = this.fire = false;
    this.retarget();
  }
  // The timetable rotates objectives, never the seven physical rosters.
  // Keep even a destroyed vehicle, the drone allowance and withdrawn IDs.
  updateEvent(site) {
    if (site.serial!==this.event.serial) {
      const s=this.state, u=s.session, t=s.tour;
      t.contest=startContest(districts.length);
      t.completed.length=0;
      t.rounds[t.district]=u.rounds=u.progress=s.duel.score=0;
      u.exhausted=false;
      s.outcome='';
      this.retarget();
    }
    this.event=site;
  }
  createFlow() { return new DistrictFlow(); }
  retarget() {
    const u = this.state.session;
    u.target.x = u.director.focus.x + [-1.5,2.6,0][u.rounds % 3];
    u.target.z = u.director.focus.z + 2.4;
  }
  // A free street has fixtures which standalone rally lanes do not know
  // about. Move only an obstructed spawn, before the first visible frame.
  fitStreet(world) {
    const {district}=this.event;
    const actors=this.state.session.crowd.agents;
    const clear=local=>{
      const p=toWorld(district,local);
      p.y=groundHeight(p.x,p.z)+.08;
      return world.clearance(p,1.78,.32);
    };
    for (const a of actors) {
      if (a.mounted || a.inTransit || clear(a)) continue;
      search: for (let r=.4;r<=2.01;r+=.4) {
        for (let i=0;i<12;i++) {
          const angle=i*Math.PI/6;
          const p={x:a.x+r*Math.cos(angle),z:a.z+r*Math.sin(angle)};
          if (actors.some(b=>b!==a && meters(b,p)<.65) || !clear(p)) continue;
          a.x=p.x;
          a.z=p.z;
          if (a.pyramidMove) Object.assign(a.pyramidMove,p);
          break search;
        }
      }
    }
  }
  target() {
    return { ...toWorld(this.event.district,this.state.session.target),
      id:'march-target-' + this.event.serial, name:'Revolucion · ' + this.event.name };
  }
  join(position, yaw, pitch) {
    const s = this.state, u = s.session;
    if (this.joined || this.event.phase !== 'riot' || this.owner || s.outcome) return false;
    const local = toLocal(this.event.district,position);
    Object.assign(s.player, {x:local.x,z:local.z,vx:0,vz:0});
    s.duel.player.prevX = s.duel.player.prevZ = undefined;
    u.near = meters(s.player,u.target)<=ringRadius;
    u.arrival = u.near ? 2.5 : 0;
    this.joined = true;
    this.pending = 0;
    this.select(this.kit);
    this.face(yaw,pitch);
    return true;
  }
  get owner() { return this.state.tour.contest.zones[this.event.district].owner; }
  face(yaw,pitch) {
    // The district's -Z is forward. The cameras measure yaw oppositely.
    const {session,duel} = this.state;
    const delta = districts[this.event.district].yaw - yaw;
    session.camera.yaw = duel.player.facing = Math.atan2(Math.sin(delta),Math.cos(delta));
    session.playerYaw = -session.camera.yaw;
    session.camera.pitch = duel.player.pitch = pitch;
  }
  select(kind) {
    if (!this.joined || this.escorted || this.state.session.field.player.rescue || !Object.hasOwn(kits,kind)) return false;
    const action = this.state.duel.player.action;
    if (action && action.phase !== 'wind') return false;
    if (isClub(kind)) this.state.duel.player.ammo[kind]=1;
    if (kind==='bat') this.state.cheer.taken=true;
    commandArcade(this.state,{type:'select',kind});
    this.kit = kind;
    return true;
  }
  input(key,held) {
    if (!this.joined || this.escorted || this.state.session.field.player.rescue) return;
    if (key==='action') {
      if (held && !this.action) this.tap = true;
      this.action = held;
    } else if (key==='guard') this.guard = held;
    else if (key==='fire' && this.fire!==held) {
      commandArcade(this.state,{type:held?'down':'up'});
      this.fire = held;
    }
  }
  cancelFire() {
    if (!this.joined || !this.fire) return;
    this.fire = false;
    commandArcade(this.state,{type:'cancel'});
  }
  pause() {
    this.action = this.tap = this.guard = this.fire = false;
    const s = this.state, u = s.session;
    u.guard = u.push = u.calling = u.action = s.chanting = false;
    cancelArcade(s);
    if (this.joined && !s.duel.player.selected) this.select(this.kit);
  }
  leave() {
    if (!this.joined) return;
    this.joined = false;
    this.escortBlocked=0;
    this.pause();
    const s = this.state, {duel,session:u} = s;
    leaveCustody(s);
    if (s.outcome==='arrested') s.outcome='';
    resetLiveContact(s);
    duel.light=startLight();
    duel.player.gloveBusy=false;
    leaveGathering(s);
    this.ambient = s.tour.life.records[this.event.district];
    // Keep actor identities, ammunition, pickups, rounds and health.
    // Transient grips and hazards can't follow a bystander into normal Career.
    duel.player.selected = duel.player.action = s.player.custodyPose = null;
    duel.player.fall = duel.player.stun = duel.player.reaction = duel.player.rest = 0;
    duel.shots.length = duel.effects.length = duel.zones.length = s.hazards.length = 0;
    s.events.length = 0;
    resetObstacles(s);
    s.slip.age = -1;
    s.feedback = createResponse();
    s.stagger = s.blur = u.impact = u.arrival = 0;
    u.near = false;
  }

  inFrame(host, distance) {
    this.ambient.distance = distance;
    return inDistrictFrame(this.ambient, host);
  }

  atCordon(position) {
    // Match play(): local y is the ground point, not a visibility probe.
    const {x,z}=toLocal(this.event.district,position);
    return atCordon(this.state,{x,z});
  }

  inCrowd(position) {
    if (this.event.phase!=='riot') return false;
    const p=toLocal(this.event.district,position);
    let count=0;
    for (const a of this.state.session.crowd.agents) {
      if (a.side<0 || a.hidden || a.visible===false || a.inTransit || a.boarding || a.held ||
          a.rescue || a.knockedOut || a.duel.health<=0 || a.duel.fall || a.slipAge>=0) continue;
      if ((a.x-p.x)**2+(a.z-p.z)**2<=6.5**2 && ++count>=3) return true;
    }
    return false;
  }

  // A passer-by can see the real crowd without triggering contact or scoring.
  observe(dt, position, driving, distant = false) {
    this.pending += dt;
    // The background cast is never interactive. Defer even the coordinate
    // conversion between ticks, keeping the near street at its usual rate.
    if (distant && this.pending + 1e-8 < .2) return;
    const s = this.state, visitor = toLocal(this.event.district,position);
    s.player.x = visitor.x;
    s.player.z = visitor.z;
    const hz = Math.abs(visitor.x)<32 && visitor.z<24 && visitor.z>-96 ? 15 : 5;
    if (this.pending+1e-8 < 1/hz) return;
    const yaw = (position.heading || 0) - districts[this.event.district].yaw;
    visitor.dx = -Math.sin(yaw);
    visitor.dz = -Math.cos(yaw);
    s.elapsed += this.pending;
    if (this.event.phase!=='riot') {
      this.ambient.director.event = this.event.phase==='recovery' ? 'disperse' : 'gather';
      this.ambient.director.age = 0;
    }
    this.ambient.holdOpening = !s.session.rounds;
    if (s.session.pyramidOpening) stepPyramidOpening(s,this.pending,!distant && !driving,this.event.phase==='riot');
    advanceDistrict(this.ambient,s.elapsed,this.pending,visitor,driving);
    if (s.session.pyramidOpening) stepObservedBatons(s,this.pending);
    this.pending = 0;
    this.retarget();
  }

  get escorted() { return !!this.state.player.custodyPose && this.state.outcome==='arrested'; }
  get boarding() {
    return this.escorted && this.state.session.crowd.transfers.some(t=>t.id===-1 && t.inside);
  }
  escortPose() {
    const pose=this.state.player.custodyPose;
    if (!this.escorted || !pose) return;
    return {yaw:this.state.session.playerYaw+districts[this.event.district].yaw,
      speed:pose.stride*2.52,impact:pose.impact,duck:pose.duck,rise:pose.rise,
      door:this.boarding ? toWorld(this.event.district,this.state.player) : undefined};
  }
  get fall() {
    const s=this.state;
    return Math.max(s.duel.player.fall,takedownFall(s.contact.baton),
      s.slip.age>=0 ? 1.3-s.slip.age : 0);
  }
  get pace() {
    if (this.escorted) return 0;
    const s=this.state, p=s.duel.player;
    if (this.fall || p.stun || s.session.field.player.rescue) return 0;
    // The host motor owns the player's steps. A genuine close press checks
    // the stride only while the officer is still in contact. Guard and
    // resistance can break that contact and restore the normal walk.
    const c=s.contact, lead=s.session.crowd.agents[c.ownerId];
    if (!this.guard && lead?.unit==='fnsh' && c.baton.assault && meters(lead,s.player)<=1.24)
      return strideScale(s)*(c.baton.count ? .04 : c.baton.age>=0 ? .075 : .16);
    return strideScale(s) * (s.stagger ? .28 : this.guard ? .47 : p.action ? .52 : this.action ? .72 : 1);
  }

  // Only add the encounter impulse. The regular walk has already run and
  // CareerDistricts.collide sweeps the result through the host world.
  impactMotion(dt) {
    const {player:p,contact:{baton:b},session,slip}=this.state;
    if (this.escorted || session.field.player.rescue) return;
    if (slip.age>=0 && slip.age<.55) {
      const travel=dt*Math.exp(-6*slip.age);
      p.x+=this.splashX*travel;
      p.z+=this.splashZ*travel;
    }
    if (b.age<0 || !b.count) return;
    const age=b.age-b.wind-b.active*.5;
    if (age<0 || age>=.2) return;
    const lead=session.crowd.agents[b.ownerId];
    const dx=p.x-lead.x,dz=p.z-lead.z,d=Math.hypot(dx,dz);
    if (!d) return;
    const shift=dt*1.65*(1-age/.2);
    const distance=b.count===2 ? -Math.min(shift,Math.max(0,d-.85)) : Math.min(shift,Math.max(0,1.17-d));
    p.x+=dx*distance/d;
    p.z+=dz*distance/d;
  }

  // The district borrows only stationary, unoccupied Career cars. Keep
  // these contacts in metres in the same frame as vans and truck bays.
  // Never replace the host vehicle, eject a driver or touch a moving car.
  parkedCars(sim) {
    const s=this.state, field=s.session.field, district=this.event.district;
    if (!sim?.combat) return;
    const cars=field.streetCars ??= [];
    for (let i=cars.length-1;i>=0;i--) if (!cars[i].fire) cars.splice(i,1);
    // Kit changes are queued until step(), but aiming starts this tick.
    if (this.kit!=='flare' && !s.duel.shots.some(q=>q.kind==='flare')) return;
    for (const car of sim.state.cars) {
      if (car.driver || car.npcDriver || car.burning || car.destroyed || Math.abs(car.speed)>.1 ||
          car.bikeType || car.model==='tirana-bus' || car.id===sim.player.carId ||
          (car.x-sim.player.x)**2+(car.z-sim.player.z)**2>34**2) continue;
      const {x,z}=toLocal(district,car);
      if (Math.abs(x)>13 || z>2 || z< -70 || cars.some(q=>q.id===car.id)) continue;
      const size=vehicleSize(car);
      cars.push({id:car.id,x,z,yaw:car.heading-districts[district].yaw,halfWidth:size.width/2,
        halfDepth:size.length/2,height:1.5,fire:null});
    }
    return cars;
  }

  // Original 60 Hz gameplay, already inside the host fixed step.
  play(dt, position, motion, firstPerson, sim) {
    const s = this.state, u = s.session, local = toLocal(this.event.district,position);
    const escorted=this.escorted, treating=!!u.field.player.rescue;
    if (!escorted) this.face(motion.yaw,motion.pitch);
    u.camera.kind = firstPerson ? 'first' : 'follow';
    // Follow the host motor on the street. The last step inside the van is
    // local to the transfer, leaving Career's collider outside the door.
    if (!this.boarding) Object.assign(s.player,{x:local.x,z:local.z,vx:0,vz:0});
    if (s.session.pyramidOpening) stepPyramidOpening(s,dt,true,this.event.phase==='riot',!!(this.action||this.fire||this.tap));
    const cars=this.parkedCars(sim);
    u.holdOpening = !u.rounds;
    if (sim?.world?.cast && sim.combat?.streetImpact && sim.cars && sim.state?.npcs) {
      this.host=sim;
      s.duel.hostSweep=this.sweep;
    }
    try {
      step(s,{x:motion.x,y:motion.y,sprint:motion.fast,action:this.action || this.tap,
        actionTap:this.tap,guard:this.guard,resistHeld:this.guard},dt,true);
    } finally {
      s.duel.hostSweep=this.host=undefined;
    }
    const l=s.duel.light;
    s.duel.player.gloveBusy=!!l?.reflected && (l.phase==='held' || l.phase==='return' && l.age<.20);
    if (s.slip.age===0) {
      this.splashX=s.player.vx;
      this.splashZ=s.player.vz;
    }
    this.impactMotion(dt);
    // Keep the transfer interactive until the door closes. If an escort
    // loses contact, custody releases the player in place, without a loss.
    const ended=s.outcome==='arrested' && (!this.escorted || u.inCustody || this.escortBlocked>1.25);
    if (ended) {
      const delivered=u.inCustody;
      leaveCustody(s);
      resetLiveContact(s);
      s.outcome='';
      s.contact.respite=3;
      s.stagger=delivered ? .8 : .24;
      s.duel.message=delivered ? 'Escort complete · Regroup' : 'Contact broken';
      s.duel.messageTime=2;
    }
    if ((this.escorted && !escorted) || (!treating && u.field.player.rescue)) this.pause();
    // Stow props during first aid without losing the selected kit or ammo.
    if (u.field.player.rescue) s.duel.player.selected=null;
    else if (treating && !this.escorted) this.select(this.kit);
    if (!this.escorted && (escorted || ended)) {
      this.escortBlocked=0;
      Object.assign(s.player,{x:local.x,z:local.z,vx:0,vz:0});
      this.pause();
    }
    // The host keeps its own smoke and wreck when the street streams out.
    if (cars) for (const unit of cars) {
      if (!unit.fire || sim.combat.fires.has(unit.id)) continue;
      const car=sim.state.cars.find(c=>c.id===unit.id);
      if (!car || car.driver || car.destroyed) continue;
      car.burning=true;
      car.speed=car.vx=car.vz=0;
      sim.combat.fires.set(unit.id,{car,street:unit,started:sim.state.elapsed,until:sim.state.elapsed+burnSeconds});
    }
    this.tap = false;
    if (this.escorted) return;
    // Equipping normally levels the standalone camera. Keep the Career view.
    this.face(motion.yaw,motion.pitch);
    if (s.duel.player.selected) this.kit = s.duel.player.selected;
  }

  // Share rotated truck/van bodies and Toptani panels, without walkCity's
  // projection onto a second road network.
  contact(previous, position, margin=.34) {
    const {state:s,event:{district}} = this;
    const from = toLocal(district,previous);
    const p = this.joined ? {...s.player} : toLocal(district,position);
    if (hasRails(s)) slideRails(p,from.x,from.z,undefined,margin);
    for (const truck of s.trucks) {
      if (truck.visible!==false && !truck.offStreet && truck.state!=='refill')
        slideBay(from,p,margin,truck,1.38,3.5);
    }
    const van = vanPose(s.duel.van,district), transfer = custodyBayFor(district);
    slideBay(from,p,margin,mediaBay,mediaBay.halfWidth,mediaBay.halfDepth);
    slideBay(from,p,margin,van,van.halfWidth,van.halfDepth);
    slideBay(from,p,margin,transfer,transfer.halfWidth,transfer.halfDepth);
    if (s.session.config.pyramidStart) for (const bay of PYRAMID_VAN_BAYS)
      slideBay(from,p,margin,bay,bay.halfWidth,bay.halfDepth);
    return toWorld(district,p);
  }

  // Same pose clock and palm centres as the emitted projectile and held prop.
  // HUD only, never part of the fixed-step proximity checks. Directions
  // are relative to this district camera, not to geographic north.
  protection() {
    const s=this.state, p=s.player;
    const label=(active,item)=>{
      if (active) return '✓';
      if (!item) return '–';
      const dx=item.x-p.x,dz=item.z-p.z;
      const octant=Math.round((Math.atan2(dx,-dz)-s.session.camera.yaw)*4/Math.PI);
      return '↑↗→↘↓↙←↖'[octant & 7]+Math.ceil(Math.hypot(dx,dz))+'m';
    };
    const glove=s.starMist?.glove;
    return {
      mask:label(hasBonus(s.equipped,'mask'),s.gearPickups.find(item=>item.id==='mask')),
      goggles:label(hasBonus(s.equipped,'goggles'),s.gearPickups.find(item=>item.id==='goggles')),
      gloves:label(glove?.taken,glove)
    };
  }

  hands() {
    const v = this.state.duel.player;
    if (this.escorted) {
      const lift=.12*this.state.player.custodyPose.impact;
      return {right:{right:.095,height:1.04+lift,forward:.29},
        left:{right:-.095,height:1.06+lift,forward:.29},open:true};
    }
    if (!this.joined || v.guard || this.fall || this.state.session.field.player.rescue) return;
    if (v.gloveBusy) {
      const l=this.state.duel.light;
      // Match the capsule during the catch. Start the follow-through
      // from its actual release point, never chase the airborne capsule.
      const held=l.phase==='held';
      const t=held ? 0 : Math.min(1,l.age/.20);
      const reach=Math.sin(t*Math.PI);
      const dx=(held?l.x:l.fromX)-this.state.player.x;
      const dz=(held?l.z:l.fromZ)-this.state.player.z;
      const c=Math.cos(v.facing),sn=Math.sin(v.facing);
      const x=dx*c+dz*sn,z=dx*sn-dz*c;
      const h=(held?l.y:l.fromY)+.09*reach;
      return {right:{right:Math.max(-.15,Math.min(.62,x)),height:Math.max(.79,Math.min(1.82,h)),
        forward:Math.max(.10,Math.min(.8,z+.16*reach))},open:!held || l.age<.075};
    }
    return marchHands(v);
  }
}
