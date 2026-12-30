import {armorCapacity} from '../shared/equipment.mjs';
import {pointInUrbanBounds} from '../shared/urbanBounds.mjs';
import {invalidateVehicleSize,vehicleSize} from '../shared/trafficSimulation.mjs';
import {validRoadVariant} from '../shared/vehicleCollection.mjs';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {createMissionDirector} from './missionDirectorCore.mjs';
/** Versioned phase checkpoints inside the existing v1 profile/key. Old profiles
 * remain readable and old mission-start checkpoints remain the safe fallback. */
const finite = (v, a, b, f) =>
  Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : f;
export function normalizePickupState(raw) {
  return {
    claimed: Array.isArray(raw?.claimed) ? [...new Set(raw.claimed
      .filter(id => typeof id === 'string' && (id.startsWith('drop:') || /^city-(?:weapon|ammo)-\d+$/.test(id) || id === 'sky-cafe-sniper')))].slice(0,525) : [],
    pickupAmmo: Object.fromEntries(Object.entries(raw?.pickupAmmo || {})
      .filter(([id, amount]) => /^city-ammo-\d+$/.test(id) && Number.isFinite(amount))
      .slice(0,96).map(([id, amount]) => [id, Math.floor(finite(amount,0,10000,0))]))
  };
}
export function capturePickupState(sim) {
  return normalizePickupState({claimed:[...sim.claimed],pickupAmmo:Object.fromEntries(sim.loot
    .filter(item => item.source === 'cache' && !item.collected && item.ammo < item.initialAmmo)
    .map(item => [item.id,item.ammo]))});
}
export function restorePickupState(sim, raw) {
  const saved=normalizePickupState(raw);
  // World collections survive a failed positional restore, arrest and mission retry.
  // Never replenish an already depleted item while merging an older checkpoint.
  for(const id of saved.claimed)sim.claimed.add(id);
  for(const item of sim.loot){
    if(sim.claimed.has(item.id)){item.collected=true;item.collectedBy=sim.player.id;}
    if(item.source==='cache' && Number.isFinite(saved.pickupAmmo[item.id])){
      item.ammo=Math.min(item.ammo,item.initialAmmo,saved.pickupAmmo[item.id]);
      if(item.ammo===0){item.collected=true;item.collectedBy=sim.player.id;sim.claimed.add(item.id);}
    }
  }
}
/** Roll back authored city loot only when the matching inventory is rolled back.
 * Dynamic drops are not recreated: their NPCs may have respawned or expired. */
export function rollbackPickupState(sim, raw) {
  const saved=normalizePickupState(raw);
  const authored=id=>/^city-(?:weapon|ammo)-\d+$/.test(id)||id==='sky-cafe-sniper';
  sim.claimed=new Set([...sim.claimed].filter(id=>!authored(id)).concat(saved.claimed));
  for(const item of sim.loot){
    if(!authored(item.id))continue;
    item.collected=sim.claimed.has(item.id);
    if(item.collected)item.collectedBy=sim.player.id;
    else delete item.collectedBy;
    if(item.source==='cache')item.ammo=Number.isFinite(saved.pickupAmmo[item.id])
      ? Math.min(item.initialAmmo,saved.pickupAmmo[item.id]):item.initialAmmo;
  }
  restorePickupState(sim,saved);
}
export function normalizeCheckpoint(raw, loadout, stops = 0) {
  if (
    !raw ||
    raw.version !== 2 ||
    !Number.isInteger(raw.index) ||
    raw.index < 0 ||
    raw.index >= stops
  )
    return null;
  const q = raw.player;
  if (!q || ![q.x, q.z].every(Number.isFinite)) return null;
  const car = raw.car;
  return {
    version: 2,
    index: raw.index,
    elapsed: finite(raw.elapsed, 0, 86400, 0),
    missionStartedAt: finite(raw.missionStartedAt,0,finite(raw.elapsed,0,86400,0),0),
    player: {
      x: finite(q.x, -100000, 100000, 0),
      z: finite(q.z, -100000, 100000, 0),
      heading: finite(q.heading, -Math.PI * 2, Math.PI * 2, 0),
      health: finite(q.health, 1, 100, 100),
      armor: finite(q.armor, 0, armorCapacity(loadout(q)), 0),
      wanted: finite(q.wanted, 0, 500, 0),
      ...loadout(q)
    },
    aircraft: raw.aircraft && ['helicopter','jet'].includes(raw.aircraft.kind) &&
      ['x','y','z','heading'].every(k=>Number.isFinite(raw.aircraft[k])) ? {
      id:typeof raw.aircraft.id==='string'?raw.aircraft.id:null,kind:raw.aircraft.kind,x:finite(raw.aircraft.x,-100000,100000,0),z:finite(raw.aircraft.z,-100000,100000,0),
      y:finite(raw.aircraft.y,-200,2000,40),heading:finite(raw.aircraft.heading,-Math.PI*2,Math.PI*2,0),
      health:finite(raw.aircraft.health,1,240,220),missiles:finite(raw.aircraft.missiles,0,24,24)} : null,
    car:
      car &&
      typeof car.id === 'string' &&
      typeof car.model === 'string' &&
      [car.x, car.z, car.heading].every(Number.isFinite)
        ? {
            id: car.id.slice(0, 120),
            model: car.model.slice(0, 100),
            roadVariant: validRoadVariant(car),
            x: car.x,
            z: car.z,
            heading: car.heading,
            health: finite(car.health, 1, 10000, 140),
            collectionVehicle:
              typeof car.collectionVehicle === 'string'
                ? car.collectionVehicle
                : undefined,
            racingAsset:
              typeof car.racingAsset === 'string' ? car.racingAsset : undefined
          }
        : null,
    job: {
      parcel: raw.job?.parcel === true,
      defend: finite(raw.job?.defend, 0, 12, 0),
      tutorial: Array.isArray(raw.job?.tutorial)
        ? raw.job.tutorial.filter((x) => typeof x === 'string').slice(0, 20)
        : [],
      director: createMissionDirector(raw.job?.director || {
        delivered: Math.max(0,raw.index-1),
        lastHealth: finite(q.health,1,100,100)
      })
    },
    defeated: Array.isArray(raw.defeated)
      ? raw.defeated
          .filter((id) => typeof id === 'string' && /^gang-\d+$/.test(id))
          .slice(0, 50)
      : [],
    ...normalizePickupState(raw)
  };
}
export function captureCheckpoint(sim) {
  const p = sim.loadoutPlayer ?? sim.player;
  if (p.health <= 0 || p.failed || p.finished || sim.state.phase !== 'active')
    return null;
  const car = sim.state.cars.find((c) => c.id === p.carId);
  // Watercraft is session-only; a save resumes on the dry bank, never in the channel.
  const landing=sim.lanaSki?.landing();
  return {
    version: 2,
    index: p.index,
    elapsed: sim.state.elapsed,
    missionStartedAt:sim.state.missionStartedAt || 0,
    player: JSON.parse(JSON.stringify(landing?{...p,x:landing.x,z:landing.z,heading:landing.heading,speed:0}:p)),
    car: car ? { ...car } : null,
    aircraft: sim.flight?.current ? {...sim.flight.current} : null,
    job: { ...sim.job, tutorial:[...sim.job.tutorial], director:createMissionDirector(sim.job.director) },
    defeated: sim.state.npcs
      .filter((n) => n.kind === 'gang' && n.health <= 0)
      .map((n) => n.id),
    ...capturePickupState(sim)
  };
}
export function restoreCheckpoint(sim, checkpoint, apply) {
  if(checkpoint)restorePickupState(sim,checkpoint);
  if (!checkpoint || !pointInUrbanBounds(checkpoint.player,.5) || checkpoint.aircraft&&!pointInUrbanBounds(checkpoint.aircraft,2) || checkpoint.car&&!pointInUrbanBounds(checkpoint.car,3)) return false;
  // Old regional saves fall back to a safe city spawn; a stored car must share
  // the player's location and fit its full footprint before either is applied.
  if(checkpoint.car&&!checkpoint.aircraft){
    const car=checkpoint.car,size=vehicleSize(car),c=Math.cos(car.heading),s=Math.sin(car.heading);
    if(Math.hypot(car.x-checkpoint.player.x,car.z-checkpoint.player.z)>4)return false;
    for(const x of [-size.width*.5,0,size.width*.5])for(const z of [-size.length*.5,0,size.length*.5]){
      const q={x:car.x+x*c+z*s,z:car.z-x*s+z*c};q.y=groundHeight(q.x,q.z)+.12;
      if(!sim.world.clearance(q,car.model==='tirana-bus'?3:1.4,.15))return false;
    }
  }
  const p = sim.player,
    q = { ...checkpoint.player, y: groundHeight(checkpoint.player.x,checkpoint.player.z)+0.08 };
  const aircraft=checkpoint.aircraft && sim.flight?.aircraft.find(a=>checkpoint.aircraft.id?a.id===checkpoint.aircraft.id:a.kind===checkpoint.aircraft.kind);
  if(aircraft){q.y=checkpoint.aircraft.y;q.x=checkpoint.aircraft.x;q.z=checkpoint.aircraft.z;}
  if (!sim.world.clearance(q, aircraft?1.3:1.78,aircraft?1.5:.32)) return false;
  apply(p, checkpoint.player);
  Object.assign(p, {
    x: q.x,
    z: q.z,
    heading: q.heading,
    health: q.health,
    armor: q.armor,
    wanted: q.wanted,
    index: checkpoint.index
  });
  sim.state.elapsed = checkpoint.elapsed;
  sim.state.missionStartedAt = checkpoint.missionStartedAt || 0;
  sim.body.y = q.y;
  sim.body.yaw = p.heading;
  sim.intent.yaw = p.heading;
  sim.body.tutorial = [...checkpoint.job.tutorial];
  Object.assign(sim.job, checkpoint.job, { stage: p.index });
  sim.job.director = createMissionDirector(checkpoint.job.director);
  sim.job.director.lastHealth = p.health;
  sim.job.director.lastDamageAt = p.lastDamage;
  sim.job.director.failure = '';
  sim.state.streetMission = {id: sim.mission.id, director: sim.job.director};
  if (sim.job.director.extracting) sim.approved = p.index;
  for (const n of sim.state.npcs)
    if (checkpoint.defeated.includes(n.id)) {
      n.health = 0;
      n.downUntil = 86400;
    }
  if(aircraft){
    Object.assign(aircraft,checkpoint.aircraft,{id:aircraft.id,pilot:p.id,speed:0});
    p.aircraftId=aircraft.id;p.carId=null;p.x=aircraft.x;p.z=aircraft.z;
    sim.body.y=aircraft.y;sim.body.yaw=aircraft.heading;sim.body.interaction='flying';
    sim.body.grounded=false;aircraft.airborne=aircraft.y>sim.world.surface(aircraft.x,aircraft.z,aircraft.y-.25)+2;
  }
  if (!aircraft && checkpoint.car) {
    const saved = checkpoint.car;
    let car =
      sim.state.cars.find((c) => c.id === saved.id) ||
      sim.state.traffic.find((c) => c.id === saved.id);
    if (car) {
      sim.state.traffic = sim.state.traffic.filter((c) => c !== car);
      if (!sim.state.cars.includes(car)) sim.state.cars.push(car);
    } else {
      car = { ...saved, speed: 0, vx: 0, vz: 0, steering: 0, driver: null };
      sim.state.cars.push(car);
    }
    invalidateVehicleSize(car);
    Object.assign(car, saved, {
      roadVariant: validRoadVariant(saved),
      speed: 0,
      vx: 0,
      vz: 0,
      steering: 0,
      driver: p.id,
      npcDriver: false
    });
    p.carId = car.id;
    p.x = car.x;
    p.z = car.z;
    sim.job.vehicleId = car.id;
    sim.body.interaction = 'driving';
  }
  if (sim.streetKitOnly) {
    sim.body.combat = p.weapon ? 'ready' : 'unarmed';
    sim.syncPlayerWeapons();
  }
  return true;
}
