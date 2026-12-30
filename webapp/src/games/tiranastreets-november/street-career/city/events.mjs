import { updateWatch } from '../neighbourhoodWatch.mjs';
import { setTrafficDiversions } from '../../shared/trafficDiversions.mjs';
import { cafeHome, noticeGathering, rememberPedestrianThreat } from "../../shared/pedestrianBehavior.mjs";
// One timetable, seven existing Revolucion locations, including while offline.
// The calendar is for local gameplay only. It grants no currency or server rank.
import { districts } from '../../revolucion/districtLocations.mjs';

const minute = 60_000;
const slot = 12 * minute;
export const eventSites = districts.map(({ short, x, z }, district) => ({
  district, name: short, x, z, id: 'march-' + district
}));
export const meters = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const order = [1, 4, 0, 2, 6, 5, 3];

export function cityEvents(now, last) {
  const index = Math.floor(now / slot);
  return [-1, 0, 1].flatMap(offset => {
    const serial = index + offset, start = serial * slot;
    const elapsed = now - start;
    if (elapsed < -4 * minute || elapsed >= slot + 4 * minute) return [];
    const site = eventSites[order[(serial % order.length + order.length) % order.length]];
    const settled = last?.serial === serial && last.district === site.district;
    const phase = elapsed < 0 ? 'gathering' : elapsed < slot && !settled ? 'riot' : 'recovery';
    return [{ ...site, serial, phase, until: start + (phase === 'gathering' ? 0 : phase === 'riot' ? slot : slot + 4 * minute) }];
  });
}

// Every street has a live encounter in free roam. Stagger the twelve-minute
// rounds so a neighbouring street can refresh without resetting this one.
// Reserve an id range above every possible legacy Date slot. The low
// remainder still validates against the original district ordering.
const firstOpenRound = Math.ceil(8.64e15 / slot / order.length) + 1;
export function openCityEvents(now, city) {
  const last=city?.last;
  const legacy=last && last.serial < firstOpenRound*order.length
    ? cityEvents(now,last).find(e=>e.serial===last.serial && e.phase==='recovery') : undefined;
  return order.map((district,i)=>{
    const shift=Math.floor(i*slot/order.length);
    const tick=Math.floor((now-shift)/slot);
    const serial=(firstOpenRound+tick)*order.length+i;
    const result=city?.results?.[district];
    if (legacy?.district===district && result?.serial===legacy.serial) return legacy;
    const settled=result?.serial===serial;
    return {...eventSites[district], serial, until:(tick+1)*slot+shift,
      phase:settled?'recovery':'riot'};
  });
}

export function localEvent(events, point, radius = 145) {
  let nearest, best = radius;
  for (const event of events) {
    const d = meters(event, point);
    if (d <= best) { best = d; nearest = event; }
  }
  return nearest;
}

export function validResult(result) {
  return !!result && Number.isSafeInteger(result.serial) && result.serial >= 0 &&
    order[result.serial % order.length] === result.district &&
    ['marchers', 'police'].includes(result.owner);
}

// Spawn only on a fresh walk. Keep saved positions, ongoing jobs, recovery
// and every other game mode on the existing spawn path.
export function enterPyramid(sim,profile,now,height) {
  if (profile.active || profile.explore || sim.player.carId || sim.player.aircraftId ||
      !openCityEvents(now,profile.city).some(e=>e.district===1 && e.phase==='riot')) return false;
  const {x,z,yaw}=districts[1],sin=Math.sin(yaw),cos=Math.cos(yaw);
  for (const offset of [0,-1.65,1.65,-3,3]) {
    const p={x:x+cos*offset+sin*4.6,z:z-sin*offset+cos*4.6,y:0};
    p.y=height(p.x,p.z)+.08;
    if (!sim.world.clearance(p,1.78,.32) || sim.state.cars.some(car=>meters(car,p)<3.3)) continue;
    Object.assign(sim.player,{x:p.x,z:p.z,heading:yaw});
    sim.body.y=p.y;
    sim.body.yaw=sim.intent.yaw=yaw;
    return true;
  }
  return false;
}

const pace = { gathering: 4, riot: 2, recovery: 5 };
// Run at the district update rate, independently of frame rate.
export function applyCityTraffic(state, events) {
  if (state.mode==='solo') {
    const closures=events.filter(e=>e.phase==='riot' && districts[e.district]).map(e=>{
      const {yaw}=districts[e.district];
      return {district:e.district,x:e.x,z:e.z,length:marchLength,s:Math.sin(yaw),c:Math.cos(yaw)};
    });
    setTrafficDiversions(state,closures);
    updateWatch(state,closures,events.length>0);
  }
  for (const car of state.traffic) {
    const nearby = streetEvent(events, car, 100);
    if (nearby?.phase==='riot' && districts[nearby.district]) {
      const distance=marchDistance(nearby,car);
      car.cityPace = 2 + Math.max(0,distance-20)*.075;
    } else car.cityPace = nearby ? pace[nearby.phase] : undefined;
  }
  for (const person of state.npcs) {
    if (person.kind !== 'civilian' || !(person.health > 0) || person.cityHost) continue;
    // A café guest waits at the safe end of the pavement until their seat
    // clears. Measuring from the displaced guest would make them oscillate.
    const home = person.role === 'cafe-guest' && cafeHome(person);
    if (!home && person.motion !== 'walk' && person.motion !== 'cycle') continue;
    const nearby = streetEvent(events, home || person, home ? 40 : 55);
    const street = nearby?.phase==='riot' ? nearestMarchPoint(nearby,person) : undefined;
    noticeGathering(person,street);
    if (street && (home || meters(street,person)<25) && !(person.panicUntil>state.elapsed+2))
      rememberPedestrianThreat(person, street, state.elapsed, 2);
  }
}

// Traffic and passers-by react along the full street, including the end
// opposite the map pin. Club neighbourhoods keep their existing radii.
function streetEvent(events, point, radius) {
  let nearest, best = Infinity;
  for (const e of events) {
    const distance = districts[e.district] ? marchDistance(e,point) : meters(e,point);
    // A recovering street must not hide an active crowd in the same area.
    if (distance <= radius && (!nearest || pace[e.phase] < pace[nearest.phase] ||
        (e.phase === nearest.phase && distance < best))) {
      nearest=e;
      best=distance;
    }
  }
  return nearest;
}

// Reserve a local face at each entrance, reusing the ordinary pedestrian
// animation, collision, fear and recovery states. Never spawn a second host.
export function updateHosts(state, venues, now, events, contacts) {
  for (const [index, place] of venues.entries()) {
    const contact = contacts.find(c => c.id === place.id);
    if (!contact) continue;
    const id = 'city-host-' + place.id;
    let host = state.npcs.find(n => n.id === id);
    if (!host) {
      const {x,z} = place;
      host = {id, cityHost:true, kind:'civilian', role:'cafe-guest', motion:'idle', x,z, heading:index, homeHeading:index, speed:0,
        health:100, weapon:null, path:[{x,z},{x:x+.01,z}], pathIndex:0, panicUntil:0, downUntil:0};
      state.npcs.push(host);
    }
    if (host.health <= 0 || host.panicUntil > state.elapsed) continue;
    const phase = localEvent(events,place,225)?.phase;
    const time = Math.floor(now / 3600000) + 1;
    const routine = (time - contact.hour + 24) % 24;
    host.behavior = phase === 'riot' ? 'watch' : routine < 12 ? 'chat' : 'rest';
  }
}

// Passers-by should turn away from the crowd beside them, even at the
// end of the avenue farthest from the pin. The clamp matches marchDistance.
const marchLength = 72;
export function nearestMarchPoint(event, point) {
  const frame = districts[event.district];
  if (!frame) return event;
  const s = Math.sin(frame.yaw), c = Math.cos(frame.yaw);
  const along = (point.x - event.x)*s + (point.z - event.z)*c;
  const at = Math.min(0, Math.max(-marchLength, along));
  return {x:event.x + at*s, z:event.z + at*c};
}

// The map pin is one end of a street. Arrive from either end of the gathering.
export function marchDistance(event, point) {
  const angle = districts[event.district].yaw;
  const x = point.x-event.x, z = point.z-event.z;
  const across = x*Math.cos(angle)-z*Math.sin(angle);
  const along = x*Math.sin(angle)+z*Math.cos(angle);
  return Math.hypot(across,Math.max(0,along,-marchLength-along));
}

export function streamedMarch(events, point, current) {
  let nearest, best=Infinity;
  for (const event of events) {
    const d = marchDistance(event,point);
    const same = current?.serial===event.serial;
    if (d > (same ? 175 : 145)) continue;
    const rank = d - (same ? 10 : 0) - (event.phase==='riot' ? 6 : 0);
    if (rank<best) { best=rank; nearest=event; }
  }
  return nearest;
}
