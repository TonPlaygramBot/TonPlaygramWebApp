import { closeLens, stepReport } from './reportage.mjs';
import { stepCustody } from './custody.mjs';
import { conditionStride, stepRecovery } from './recovery.mjs';
import { supportWithdrawing } from './supportResponse.mjs';
import { nearbyWave, nextWave, scheduleWater, waterImpact, waveSpeed } from './waveCue.mjs';
import { collectSupplies } from './streetSupplies.mjs';
import { stepDistricts } from './districtLife.mjs';
import { startStarMist } from './starMist.mjs';
import { changeRide, drive, updateParking } from './cityRide.mjs';
import { stepTraffic, endTraffic, stepDeparture } from './cityTraffic.mjs';
import { stepStreetKit } from './streetKit.mjs';
import { startTour, walkOut, tourConfig, tryLeave, stepWalk, scoreTour, joinDistrict } from './cityTour.mjs';
import { advanceEscortShots, startArcade, prepareArcade, finishArcade } from './arcade.mjs';
import { updateObstacles, resolveObstacles } from './streetObstacles.mjs';
import { moveDrone } from './streetStatus.mjs';
import { stepLight } from './mistLight.mjs';
import { contactResponse, createResponse, pepperExposure, stepResponse, strideScale } from './playerResponse.mjs';
import { normalizeConfig, startSession, sessionMove, stepSession } from './session.mjs';
import { stepArt } from './artActions.mjs';
import { checkpointPush, startClash, stepClash } from './clash.mjs';
import { liveContact, callSupport, startContact, stepContact, stepSurrender } from './contact.mjs';
import { startView, updateView } from './firstPerson.mjs';
import { civicChapter, civicRadius, civicRoute, startCivic, stepCivic } from './civicMission.mjs';
import { cheerItem, startCheerPickup, stepCheer } from './cheer.mjs';
import { armorCapacity, blurFactor, gearFor, hasBonus, mistFactor, staggerFactor } from './gear.mjs';
import { keepInLane } from './streetLayout.mjs';
import { hasRails, slideRails } from './railCollision.mjs';
import { createTrucks, flowSeconds, moveTrucks, nextTruck, patchDistanceSquared, retireTruck, supplyWave, waterContact } from './waterCycle.mjs';
import { neonActive, startNeon, stepNeon } from './neon.mjs';

// Distances are in scene units. The march travels towards negative Z.
const stop = (x, z, label, hold, kind = 'rally') => ({
  x, z, label, action: kind === 'chant' ? 'Chant' : 'Push', hold, kind
});

export const chapters = [
  {
    place: 'Sheshi Skënderbej', title: 'The first chant', seconds: 85,
    story: 'Tirana, 2027. The vote count goes dark. “Zgjedhje të lira!” Students, workers and families take up Turi’s chant. Push FNSH back across the square until they surrender.',
    tip: 'Follow the gold marker. Lead a push from each circle as more voices join you.',
    report: 'The officers lower their shields. The square fills with people and a reporter asks Turi to take the march live.',
    stops: [
      stop(-3, -12, 'Push FNSH back', 1.6),
      stop(6, -36, 'Push with the workers', 2.4),
      stop(-4, -65, 'Force a surrender', 3)
    ],
    pressure: ['water', 'mist']
  },
  {
    place: 'Bulevardi Dëshmorët e Kombit', title: 'A witness', seconds: 90,
    story: 'Era has the only recording of the missing tally. Push FNSH down the boulevard with the marchers. When the line surrenders, Era can put the tally on air.',
    tip: 'Keep Era with you for each push. Return to the blue marker if you lose her.',
    report: 'FNSH surrenders on the boulevard. As the tally airs, a call comes in from the Lana. Two marchers are missing.',
    stops: [
      stop(4, -20, 'Push with Era', 2.6, 'escort'),
      stop(-6, -43, 'Win the boulevard', 3.5, 'escort'),
      stop(2, -65, 'Force a surrender', 4, 'escort')
    ],
    pressure: ['drone', 'water', 'pulse']
  },
  {
    place: 'Ura e Lanës', title: 'No one left', seconds: 95,
    story: 'Two marchers are stranded on the bridge. Push the line back in four stages until FNSH surrenders and the families can cross.',
    tip: 'Win a push to reach each marcher. Stay together and push again at the volunteers’ green circle.',
    report: 'The line yields, the bridge opens and both families reunite. Beyond the Lana the Pyramid lights up.',
    stops: [
      stop(-7, -12, 'Push to the marcher', 2.5, 'rescue'),
      stop(6, -30, 'Push to the volunteers', 2, 'deliver'),
      stop(7, -46, 'Reach the last marcher', 2.5, 'rescue'),
      stop(-5, -65, 'Force a surrender', 2, 'deliver')
    ],
    pressure: ['haze', 'drone', 'water', 'mist']
  },
  {
    place: 'Piramida e Tiranës', title: 'On the air', seconds: 92,
    story: 'Students at the Pyramid broadcast Turi’s chants across Albania. Keep the crowd in sync and push the FNSH line back until it surrenders on air.',
    tip: 'Keep up the chant at each circle. Dead air costs progress on the current push.',
    report: 'The whole country watches the surrender. A final crowd is gathering on the boulevard.',
    stops: [
      stop(5, -16, 'Push with the students', 3, 'broadcast'),
      stop(-6, -40, 'Push on air', 4.5, 'broadcast'),
      stop(2, -65, 'Force a surrender', 6, 'broadcast')
    ],
    pressure: ['pulse', 'drone', 'mist', 'water', 'haze']
  },
  {
    place: 'Kryeministria', title: 'Dorëheqje!', seconds: 100,
    story: 'The petition reaches the last FNSH line. Push the officers back and lead the crowd in a final call for their surrender and the prime minister’s resignation.',
    tip: 'Win two pushes. At the final circle, hold Chant for each call and release for the crowd’s reply.',
    report: 'The prime minister resigns and a fresh election is announced. As dawn breaks over Tirana, Turi hands the microphone back to the crowd.',
    stops: [
      stop(-6, -14, 'Push FNSH back', 3.2),
      stop(5, -38, 'Advance the petition', 4),
      stop(0, -65, 'Chant for surrender', 4, 'chant')
    ],
    pressure: ['water', 'pulse', 'haze', 'drone', 'mist']
  }
];

// Each collectible grants a campaign bonus. Indices also identify saved prints.
export const prints = [
  { name: 'Cobblestone', benefit: 'Resolve +25', resolve: 25 },
  { name: 'Fireworks', benefit: 'Time +8s', time: 8 },
  { name: 'Egg', benefit: 'Resolve +20', resolve: 20 },
  { name: 'Tomato', benefit: 'Time +5s · Resolve +10', time: 5, resolve: 10 },
  { name: 'Slingshot', benefit: 'Sprint +6s', boost: 6 },
  { name: 'Flame bottle', benefit: 'Resolve +30', resolve: 30 }
];

// Abstract area effects. The warning and the collision always share the same footprint.
export const effects = {
  water: { label: 'Water wave', color: 0x3dcfff, width: 4.4, depth: 1.5, life: flowSeconds, damage: 16 },
  drone: { label: 'Tear gas · Drone', color: 0xc8e1ca, width: 4.2, depth: 4.2, life: 5, damage: 12 },
  mist: { label: 'Tear gas · Street', color: 0xd0c1ff, width: 5.4, depth: 2.8, life: 4, damage: 10 },
  haze: { label: 'Pepper spray haze', color: 0x965728, width: 3, depth: 3, life: 3, damage: 15 },
  pulse: { label: 'Rubber bullet pulse', color: 0xff5081, width: 4.2, depth: 4.2, life: 1, damage: 20 }
};

export const saveKey = 'tirana27.revolucion.v1';
export function readProgress(storage) {
  try {
    const data = JSON.parse(storage.getItem(saveKey));
    if (Number.isInteger(data?.completed) && data.completed >= 0 && data.completed <= chapters.length)
      return { completed: data.completed, prints: Number.isInteger(data.prints) && data.prints >= 0 && data.prints < 64 ? data.prints : 0 };
  } catch { /* Private browsing or corrupt save. */ }
  return { completed: 0, prints: 0 };
}

export function saveProgress(storage, progress) {
  try {
    storage.setItem(saveKey, JSON.stringify(progress));
    return true;
  } catch { return false; }
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const radius = 3.1;
export const slipDuration = 1.65;
export const patrolDelay = 1.25;
/** @param {number} stage @param {boolean} [bonus] @param {import('./session.mjs').SessionConfig | null} [config] */
export function begin(stage, bonus = false, config = null) {
  if (config) config = normalizeConfig(config);
  const session = !bonus && config ? startSession(tourConfig(config)) : null;
  if (session) stage = 0;
  if (bonus) stage = civicRoute;
  const chapter = bonus ? civicChapter : chapters[stage];
  /** @type {Array<{type: keyof typeof effects, x: number, z: number, age: number, hit: boolean, source?: 'white'|'black', waterDye?: number}>} */
  const hazards = [];
  /** @type {Array<'shutter' | 'objective' | 'rally' | 'pickup' | 'warning' | 'hit' | 'splash' | 'surrender' | 'win' | 'lose' | 'cheer' | 'encore' | 'clashBeat' | 'clashCall' | 'clashCounter' | 'clashBreak' | 'lineWarning' | 'disoriented' | 'marcherHeld' | 'drain' | 'crackle' | 'brake' | 'carDoor' | 'passBy' | 'novaPulse' | import('./artActions.mjs').ArtCue | import('./neon.mjs').NeonCue>} */
  const events = [];
  const contact = startContact(stage, chapter.stops[0]);
  const duel = startArcade(session, contact);
  return {
    tour: startTour(session, config?.seed), starMist: startStarMist(session),
    session, stage, chapter, index: 0, outcome: '', elapsed: 0, seconds: session ? 120 : chapter.seconds,
    civic: bonus ? startCivic() : null,
    player: { x: 0, z: 0, vx: 0, vz: 0, custodyPose:/** @type {import('./custody.mjs').CustodyPose|null} */(null) },
    companion: !bonus && stage === 1 ? { x: 1.5, z: 1, lost: false, moving: false } : null,
    resolve: 100, stamina: 100, boost: 0, stagger: 0, blur: 0, sprinting: false,
    trucks: bonus ? [] : createTrucks(stage, session && !session.config.practice ? session.config.district ?? 0 : undefined, session?.mode==='free', session?.config.career), previousTruck: '', waveRetry: 0, wet: 0, patrolAge: -1,
    clash: startClash(), view: startView(), contact, duel, resistTapped: false, resistHeld: false,
    slip: { age: -1, x: 0, z: 0 }, feedback: createResponse(),
    gearPickups: bonus ? [] : gearFor(stage, !!session, session?.config?.career),
    equipped: { mask: false, goggles: false, helmet: false, vest: false, motorbike: false },
    armor: 0, gearNotice: '', gearNoticeTime: 0,
    cheer: startCheerPickup(stage, !!session), neon: startNeon(),
    progress: 0, response: false, chanting: false, joined: 0, pulse: 0, prints: 0,
    nextEffect: 4, sequence: 0, hazards, events, notice: '', noticeTime: 0,
    art: /** @type {import('./artActions.mjs').ArtAction | null} */ (null),
    pickups: (bonus || session ? [] : [1, -6, 2, -2, 6, -2]).map((x, i) => ({
      x: stage % 2 ? -x : x, z: -6 - 10 * i, type: (i + stage) % prints.length, taken: false
    }))
  };
}

export function pushProgress(s) {
  if (s.civic) return 0;
  if (s.contact.surrenderTime) return 1;
  return (s.index + checkpointPush(s)) / s.chapter.stops.length;
}

export function goal(state) {
  const stop = state.chapter.stops[state.index];
  const u = state.session;
  if (u) return { target: u.target, stop, near: u.near, waiting: false, label: 'Gather voices' };
  const friend = state.companion;
  const waiting = friend && (friend.lost || (distance(state.player, stop) <= radius && distance(friend, stop) > 5));
  const target = waiting ? friend : stop;
  const near = !waiting && distance(state.player, stop) <= (state.civic ? civicRadius : radius);
  return { target, stop, near, waiting, label: waiting ? (state.stage === 1 ? 'Regroup with Era' : 'Regroup with the marcher') : stop.label };
}

function notify(s, event, text = '') {
  s.events.push(event);
  if (text) { s.notice = text; s.noticeTime = 1.8; }
}

function pressure(s, dt) {
  const aim=dt>0 && nearbyWave(s);
  const reactive=dt>0 && nextWave(s);
  // Career only opens a jet at an exposed target within the truck's reach.
  if (!s.duel.practice && (aim || !s.session?.config.career && (reactive || s.elapsed >= s.nextEffect))) {
    const list = s.chapter.pressure;
    const type = s.session ? 'water' : list[s.sequence++ % list.length];
    const p = s.player;
    if (!s.session) s.nextEffect = s.elapsed + 6.2 - s.stage * .65 - s.index * .25;
    if (type === 'water') {
      const truck = aim?.truck ?? nextTruck(s.trucks, s.previousTruck);
      if (truck) {
        scheduleWater(s,truck,reactive,aim);
        notify(s, 'warning');
      } else if (s.session) {
        // Recheck after service without manufacturing a phantom warning.
        s.waveRetry=s.elapsed+2;
        s.nextEffect=Math.max(s.nextEffect,s.waveRetry);
      }
    } else {
      s.hazards.push({
        type, age: -1.8, hit: false,
        x: clamp(p.x + p.vx * 1.1, -7, 7),
        z: clamp(p.z + p.vz * 1.6, -70, 2)
      });
      notify(s, 'warning');
    }
  }
  for (const h of s.hazards) {
    const effect = effects[h.type];
    // Fall back before a pending spray opens. Already flowing water
    // continues on its original clock and consumes the same supply.
    if (h.type==='water' && h.directed && h.age<0 && supportWithdrawing(s)) {
      h.age=effect.life;
      continue;
    }
    // A close encounter can start during the warning as the truck keeps
    // its place with the group. Cancel only an overlapping pending spray.
    // Never redirect a marked patch or grant immunity to running water.
    if (h.type==='water' && h.directed && h.fixed && h.age<0 && s.contact.risk) {
      const owner=s.session?.crowd.agents[s.contact.ownerId];
      if (patchDistanceSquared(s.player,h,effect)<=1 || owner && patchDistanceSquared(owner,h,effect)<=1) {
        h.age=effect.life;
        continue;
      }
    }
    h.age += dt;
    if (h.type === 'water') {
      const truck = s.trucks.find(t => !t.reserveUnit && t.model === h.source);
      if (!supplyWave(truck, h.age, dt)) {
        h.age = effect.life;
        continue;
      }
      if (h.age < 0) continue;
      if (!h.fixed) h.z += Math.min(h.age, dt) * waveSpeed;
      if (s.session?.field?.player.rescue) continue;
      const contact = waterContact(s.player, h, effect);
      if (contact !== 'dry') s.wet = 3.6;
      if (contact !== 'slip') continue;
      if (h.directed) {
        if (waterImpact(s,s.player,h)) {
          s.stagger=Math.max(s.stagger,.65*(hasBonus(s.equipped,'helmet') ? staggerFactor : 1));
          notify(s,'splash');
          notify(s,'hit','Valë uji · Humbje ekuilibri');
        }
        continue;
      }
      // Overlapping waves still wet the jacket but never replay a fall
      // in progress, including the last frames of Turi standing back up.
      if (s.slip.age >= 0) h.hit = true;
    }
    if (h.age < 0) continue;
    if (h.type === 'drone' || h.type === 'mist') h.x += Math.cos(h.age) * dt * .85;
    const dx = (s.player.x - h.x) / effect.width, dz = (s.player.z - h.z) / effect.depth;
    if (h.hit || dx * dx + dz * dz > 1 || s.stagger > 0) continue;
    h.hit = true;
    const mist = h.type === 'mist' || h.type === 'drone';
    const cost = mist && hasBonus(s.equipped, 'mask') ? effect.damage * mistFactor : effect.damage;
    const absorbed = Math.min(s.armor, cost);
    const loss = cost - absorbed;
    s.armor -= absorbed;
    s.resolve = Math.max(0, s.resolve - loss);
    s.stagger = .65 * (hasBonus(s.equipped, 'helmet') ? staggerFactor : 1);
    if (h.type === 'water') {
      s.player.vz = 8;
      if (s.session?.field) s.player.vx+=dx*3;
      // The recovery pose and splash share one clock and a fixed wet spot.
      s.slip.age = 0;
      s.slip.x = s.player.x;
      s.slip.z = s.player.z;
      notify(s, 'splash');
    }
    else if (h.type === 'pulse') contactResponse(s.feedback,dx,dz);
    else {
      s.feedback.haze = h.type === 'haze';
      if (s.feedback.haze) pepperExposure(s);
      s.blur = 1.7 * (hasBonus(s.equipped, 'goggles') ? blurFactor : 1);
    }
    const notice = absorbed ? 'Armor −' + absorbed + (loss ? ' · Resolve −' + loss : '') : effect.label + '  −' + loss;
    notify(s, 'hit', notice);
  }
  s.hazards = s.hazards.filter(h => h.age < effects[h.type].life);
}

function walk(s, input, dt, streetMotor = false) {
  const p = s.player, friend = s.companion;
  const magnitude = Math.hypot(input.x, input.y);
  const rising = s.slip.age >= 0 && s.slip.age < 1.1;
  s.sprinting = !s.stagger && !rising && input.sprint && magnitude > .1 && (s.boost > 0 || s.stamina > (s.sprinting ? 0 : 18));
  // Idle regeneration used to cancel the entire cost of the cloud.
  const recovery = s.feedback.inCloud ? 0 : 14;
  s.stamina = clamp(s.stamina + (s.sprinting && !s.boost ? -27 : recovery) * dt, 0, 100);
  // Career already integrated this step against city geometry.
  // Apply the rally's stamina and pickups without a second walk or lane clamp.
  if (streetMotor) {
    collectGear(s);
    if (s.session?.config?.career) collectCheer(s);
    return;
  }
  const care=s.session?.field?.player;
  const limp=care?.injury ? .56 : care?.eyeSting ? .82 : 1;
  const pace = (s.sprinting ? 7.6 : 4.2) * strideScale(s)*Math.min(limp,conditionStride(s.tour?.care));
  const speed = (s.stagger ? 1.2 : s.session?.dash || s.duel.player.dash ? 10 : pace) / Math.max(1, magnitude);
  const ease = 1 - Math.exp(-dt * (s.stagger ? 4 : 12));
  p.vx += (input.x * speed - p.vx) * ease;
  p.vz += (-input.y * speed - p.vz) * ease;
  const previousX = p.x, previousZ = p.z;
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  if (hasRails(s)) slideRails(p,previousX,previousZ);
  if (s.tour && tryLeave(s, previousX, previousZ)) return;
  p.z = clamp(p.z, -72, 3);
  if (s.civic) {
    p.x = clamp(p.x, -4.6, 3.3);
    return;
  }
  keepInLane(p, s.stage, s.trucks);
  if (friend) {
    const gap = distance(p, friend);
    if (gap > 9) friend.lost = true;
    if (gap < 4) friend.lost = false;
    const amount = friend.lost || gap < 1.5 ? 0 : Math.min(gap - 1.5, dt * 4.1) / gap;
    friend.x += (p.x - friend.x) * amount;
    friend.z += (p.z - friend.z) * amount;
    keepInLane(friend, s.stage, s.trucks);
    friend.moving = amount > 0;
  }
  if (s.session) {
    if (s.session.camera.kind !== 'spectator') {
      collectGear(s);
      if (s.session.camera.kind !== 'overview') collectCheer(s);
    }
    return;
  }
  for (const item of s.pickups) {
    if (item.taken || distance(p, item) > 1.65) continue;
    const print = prints[item.type];
    item.taken = true;
    s.prints |= 1 << item.type;
    s.resolve = Math.min(100, s.resolve + (print.resolve || 0));
    s.seconds += print.time || 0;
    s.boost += print.boost || 0;
    notify(s, 'pickup', print.name + '  ·  ' + print.benefit);
  }
  collectCheer(s);
  collectGear(s);
}

function collectCheer(s) {
  if (!s.cheer.taken && distance(s.player, s.cheer) <= 1.65) {
    s.cheer.taken = true;
    if (s.session?.config?.career) {
      s.duel.player.ammo.bat=1;
      s.gearNotice='Shkop bejsbolli  ·  8';
    } else s.gearNotice = cheerItem.name + '  ·  Tap Cheer or press B';
    s.gearNoticeTime = 2.4;
    notify(s, 'pickup');
  }
}

function collectGear(s) {
  const p = s.player;
  for (const item of s.gearPickups) {
    if (item.taken || distance(p, item) > 1.65) continue;
    item.taken = true;
    const covered = hasBonus(s.equipped, item.id);
    const hadGoggles = hasBonus(s.equipped, 'goggles');
    const hadHelmet = hasBonus(s.equipped, 'helmet');
    s.equipped[item.id] = true;
    if (item.id === 'vest') s.armor = armorCapacity;
    if (!hadGoggles && hasBonus(s.equipped, 'goggles')) s.blur *= blurFactor;
    if (!hadHelmet && hasBonus(s.equipped, 'helmet')) s.stagger *= staggerFactor;
    s.gearNotice = item.name + '  ·  ' + (covered ? 'Bonus already active' : item.benefit);
    s.gearNoticeTime = 2;
    notify(s, 'pickup');
  }
}

function advance(s, input, dt) {
  const { near, stop } = goal(s);
  const acting = near && input.action && !s.stagger;
  if (acting && !s.chanting && !s.clash.active) notify(s, 'rally');
  s.chanting = acting;
  if (stop.kind === 'chant') {
    // Alternate the player's call and the crowd's reply. A completed pair is banked.
    if (near && !s.stagger && s.response !== input.action) {
      s.progress = Math.min(s.progress + dt * .75, Math.floor(s.progress * 2 + 1) / 2);
      s.response = Math.floor(s.progress * 2) % 2 === 1;
    }
  } else {
    stepClash(s, input, near, stop, dt);
    if (stop.kind === 'broadcast' && !acting && !s.clash.combo) {
      s.progress = Math.max(0, s.progress - dt * .36);
    }
    if (!near || s.clash.broken || s.stagger) return;
  }
  if (checkpointPush(s) < 1) return;
  if (s.index < 2 && retireTruck(s.trucks, s.hazards)?.reserve) notify(s, 'drain');
  if (stop.kind === 'rescue') s.companion = { x: stop.x, z: stop.z, lost: false, moving: false };
  if (stop.kind === 'deliver') s.companion = null;
  s.joined += 3;
  s.pulse = 1;
  s.resolve = Math.min(100, s.resolve + 12);
  s.chanting = false;
  const inSync = s.clash.combo >= 2;
  if (inSync) s.seconds += 2;
  s.clash = startClash();
  if (s.index + 1 === s.chapter.stops.length) {
    // The crowd has already earned the street. Close any display and
    // resolve the surrender on the same pauseable clock as the march.
    s.player.vx = s.player.vz = 0;
    if (s.companion) s.companion.moving = false;
    s.sprinting = false;
    s.hazards.length = 0;
    s.art = null;
    s.neon = startNeon();
    s.cheer.age = s.slip.age = -1;
    updateView(s, -1);
    s.contact.risk = s.contact.marcherRisk = s.contact.distress = 0;
    s.contact.officer = s.contact.attending = s.contact.marcherIndex = -1;
    s.blur = 0;
    s.feedback = createResponse();
    notify(s, 'surrender');
    stepSurrender(s, dt);
  } else {
    s.progress = 0;
    s.index++;
    const result = callSupport(s) || 'FNSH falls back';
    notify(s, 'objective', inSync ? 'In sync ×2  ·  +2s  ·  ' + result : result);
  }
}

// The two empty patrol cars are part of the final street scene. Start their
// sequence once on arrival, including a separate sound for the second car.
function stepPatrol(s, dt) {
  if (s.patrolAge < 0) {
    if (s.index !== s.chapter.stops.length - 1 || !goal(s).near) return;
    s.patrolAge = 0;
    notify(s, 'crackle');
  }
  const before = s.patrolAge;
  s.patrolAge += dt;
  if (before < patrolDelay && s.patrolAge >= patrolDelay) notify(s, 'crackle');
}

function stepActivities(s, input, dt) {
  const previousAge = s.art?.age ?? -1;
  stepCheer(s, input.cheer, dt);
  s.art = stepArt(s.art, s.cheer.age < 0 && !neonActive(s.neon) ? input.art : undefined, dt, s.events, s.view.held);
  stepNeon(s, input.neon, dt);
  updateView(s, previousAge);
}

// The two live walks share Story's display clocks. Keep the rally ball in
// its pack during a display and let an existing pass finish uninterrupted.
function liveActivities(s, input, dt) {
  const { camera, item } = s.session;
  const observing = camera.kind === 'spectator' || camera.kind === 'overview';
  const busy = observing || s.duel.player.selected || s.duel.player.action || item.phase === 'passing';
  if (busy) s.view.held = undefined;
  s.view.enabled = camera.kind === 'first';
  s.view.yaw = camera.yaw;
  s.view.pitch = clamp(camera.pitch, -.44, .44);
  stepActivities(s, busy ? {} : input, dt);
  if (!s.art && !neonActive(s.neon) && s.cheer.age < 0) return input;
  if (item.phase === 'equipped') {
    item.phase = 'packed';
    item.poseAge = -1;
  }
  return input.use ? { ...input, use: false } : input;
}

// Mutate one live simulation. Callers pause by not stepping, and drain events after each frame.
export function step(s, input, dt, streetMotor = false) {
  if (s.outcome === 'arrested' && s.player.custodyPose) {
    if (s.paused || !(dt>0)) return;
    advanceEscortShots(s,dt);
    const delivered=s.session.inCustody;
    stepCustody(s,dt);
    if (!delivered && s.outcome==='arrested' && (s.session.inCustody || !s.player.custodyPose)) scoreTour(s);
    return;
  }
  s.resistTapped = !!input.resistTap;
  s.resistHeld = !!input.resistHeld;
  if (s.outcome) return;
  if (s.contact.surrenderTime) {
    stepPatrol(s, dt);
    moveTrucks(s.trucks, dt);
    stepSurrender(s, dt);
    return;
  }
  if (s.slip.age >= 0) {
    s.slip.age += dt;
    if (s.slip.age >= slipDuration) s.slip.age = -1;
  }
  for (const field of ['stagger', 'boost', 'blur', 'noticeTime', 'gearNoticeTime', 'pulse', 'wet']) s[field] = Math.max(0, s[field] - dt);
  if (!s.gearNoticeTime) s.gearNotice = '';
  s.elapsed += dt;
  // Leaving the lane or boarding a kart must not freeze a drop midair.
  if (s.session?.mode === 'free') moveDrone(s,dt);
  if (!streetMotor && s.tour?.ride && dt>0) {
    stepDeparture(s.tour.traffic,dt);
    stepDistricts(s,dt);
    updateParking(s,dt);
    if (input.drive && changeRide(s,walkOut,endTraffic)) { closeLens(s); return; }
    if (s.tour.ride.active >= 0) {
      drive(s,input,dt);
      stepRecovery(s,dt);
      return;
    }
  }
  if (s.tour?.walking) {
    stepWalk(s, input, dt, begin);
    if (s.tour.walking) {
      stepTraffic(s, input, dt);
      stepStreetKit(s, input, dt);
      stepReport(s, dt);
      stepResponse(s,dt);
      stepRecovery(s,dt);
    }
    else endTraffic(s);
    return;
  }
  if (!s.session && !s.civic?.elapsedAtFinish) s.seconds = Math.max(0, s.seconds - dt);
  moveTrucks(s.trucks, dt);
  if (s.tour) updateObstacles(s,dt);
  input = prepareArcade(s, input, dt);
  if (s.session) {
    const motion=sessionMove(s,input,dt);
    if (!s.session.field?.player.rescue) walk(s,motion,dt,streetMotor);
    else input={x:0,y:0};
    if (s.tour?.walking) return;
    input = liveActivities(s, input, dt);
    pressure(s, dt);
    if (s.session.mode === 'free') input = stepLight(s, input, dt);
    stepSession(s, input, dt, effects, streetMotor);
    liveContact(s, dt);
    finishArcade(s, dt);
    stepResponse(s,dt);
    if (s.tour) resolveObstacles(s,dt);
    stepRecovery(s,dt);
    if (s.tour?.supplies && !s.session.field?.player.rescue) collectSupplies(s,dt);
    // An interrupted transfer must not award the district to police.
    if (!s.player.custodyPose) scoreTour(s,dt);
    return;
  }
  walk(s, input, dt);
  if (s.civic) {
    const previousAge = s.art?.age ?? -1;
    if (!s.seconds) {
      s.outcome = 'timeout';
      notify(s, 'lose');
    } else stepCivic(s, input, dt, goal(s).near);
    updateView(s, previousAge);
    return;
  }
  stepActivities(s, input, dt);
  pressure(s, dt);
  if (s.seconds > 0 && s.resolve > 0) stepContact(s, dt, effects);
  finishArcade(s, dt);
  stepResponse(s,dt);
  if (s.outcome) return;
  if (s.seconds <= 0 || s.resolve <= 0) {
    s.outcome = s.resolve <= 0 ? 'dispersed' : 'timeout';
    notify(s, 'lose');
    finishArcade(s, 0);
    return;
  }
  stepPatrol(s, dt);
  advance(s, input, dt);
  if (s.contact.surrenderTime) finishArcade(s, 0);
}

export function joinTour(s) {
  if (!joinDistrict(s, begin)) return false;
  endTraffic(s);
  return true;
}
