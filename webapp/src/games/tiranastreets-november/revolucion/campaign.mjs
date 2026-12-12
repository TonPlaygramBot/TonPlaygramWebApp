import { stepArt } from './artActions.mjs';
import { startClash, stepClash, winningGround } from './clash.mjs';
import { startContact, stepContact } from './contact.mjs';
import { startView, updateView } from './firstPerson.mjs';
import { civicChapter, civicRadius, civicRoute, startCivic, stepCivic } from './civicMission.mjs';
import { cheerItem, startCheerPickup, stepCheer } from './cheer.mjs';
import { armorCapacity, blurFactor, gearFor, hasBonus, mistFactor, staggerFactor } from './gear.mjs';
import { keepInLane } from './streetLayout.mjs';
import { createTrucks, flowSeconds, moveTrucks, nextTruck, supplyWave, waterContact } from './waterCycle.mjs';
import { neonActive, startNeon, stepNeon } from './neon.mjs';

// Distances are in scene units. The march travels towards negative Z.
const stop = (x, z, label, action, hold, kind = 'rally') => ({ x, z, label, action, hold, kind });

export const chapters = [
  {
    place: 'Sheshi Skënderbej', title: 'The first chant', seconds: 85,
    story: 'Tirana, 2027. The election count has gone dark. Turi hears a single voice in the square. “Zgjedhje të lira!” Bring the three groups together to demand a new vote.',
    tip: 'Follow the gold marker. Hold Rally inside each circle to bring the group into the march.',
    report: 'Three voices become a thousand. A reporter wants to take the march live.',
    stops: [
      stop(-3, -12, 'Rally the students', 'Rally', 1.6),
      stop(6, -36, 'Rally the workers', 'Rally', 2.4),
      stop(-4, -65, 'Rally the families', 'Rally', 3)
    ],
    pressure: ['water', 'mist']
  },
  {
    place: 'Bulevardi Dëshmorët e Kombit', title: 'A witness', seconds: 90,
    story: 'Era, a local reporter, has the only recording of the missing tally. Walk her down the boulevard and get the testimony on air.',
    tip: 'Stay close to Era. If you lose her, go back to the blue marker. Hold Record together at each stop.',
    report: 'The tally airs. A call comes in from the Lana. Two marchers are still missing.',
    stops: [
      stop(4, -20, 'Record the shopkeepers', 'Record', 2.6, 'escort'),
      stop(-6, -43, 'Record the march', 'Record', 3.5, 'escort'),
      stop(2, -68, 'Send Era’s report', 'Record', 4, 'escort')
    ],
    pressure: ['drone', 'water', 'pulse']
  },
  {
    place: 'Ura e Lanës', title: 'No one left', seconds: 95,
    story: 'As the crowd spills over the bridge, two marchers get separated from their families. Bring each of them to the volunteers before the march moves on.',
    tip: 'Hold Help to pick up each marcher. Stay together until you reach the green aid circle.',
    report: 'Both families are back together. Beyond the Lana, the Pyramid lights up.',
    stops: [
      stop(-7, -12, 'Find the first marcher', 'Help', 2.5, 'rescue'),
      stop(6, -30, 'Reach the volunteers', 'Reunite', 2, 'deliver'),
      stop(7, -46, 'Find the second marcher', 'Help', 2.5, 'rescue'),
      stop(-5, -67, 'Reach the volunteers', 'Reunite', 2, 'deliver')
    ],
    pressure: ['haze', 'drone', 'water', 'mist']
  },
  {
    place: 'Piramida e Tiranës', title: 'On the air', seconds: 92,
    story: 'The nightly news has gone silent. Students at the Pyramid have set up a public broadcast. Keep the signal alive long enough for Albania to hear the witnesses.',
    tip: 'Hold Live inside each circle. Signal fades when you stop transmitting. Collect street prints to recover resolve.',
    report: 'The whole country is listening. A final crowd is gathering on the boulevard.',
    stops: [
      stop(5, -16, 'Connect to the studio', 'Live', 3, 'broadcast'),
      stop(-6, -40, 'Air the testimony', 'Live', 4.5, 'broadcast'),
      stop(2, -66, 'Broadcast nationwide', 'Live', 6, 'broadcast')
    ],
    pressure: ['pulse', 'drone', 'mist', 'water', 'haze']
  },
  {
    place: 'Kryeministria', title: 'Dorëheqje!', seconds: 100,
    story: 'The square’s chant echoes down the boulevard. Take the petition to the final assembly and lead the call for the prime minister’s resignation.',
    tip: 'Gather the signatures, then lead the final chant. Hold Chant during each call and release for the crowd’s reply.',
    report: 'The prime minister resigns and a fresh election is announced. As dawn breaks over Tirana, Turi hands the microphone back to the crowd.',
    stops: [
      stop(-6, -14, 'Collect signatures', 'Sign', 3.2),
      stop(5, -38, 'Deliver the petition', 'Deliver', 4),
      stop(0, -66, 'Lead the final chant', 'Chant', 4, 'chant')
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
  haze: { label: 'Pepper spray haze', color: 0xff7847, width: 3, depth: 3, life: 3, damage: 15 },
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
export function begin(stage, bonus = false) {
  if (bonus) stage = civicRoute;
  const chapter = bonus ? civicChapter : chapters[stage];
  /** @type {Array<{type: keyof typeof effects, x: number, z: number, age: number, hit: boolean, source?: 'white'|'black'}>} */
  const hazards = [];
  /** @type {Array<'objective' | 'rally' | 'pickup' | 'warning' | 'hit' | 'splash' | 'win' | 'lose' | 'cheer' | 'encore' | 'clashBeat' | 'clashCall' | 'clashCounter' | 'clashBreak' | 'lineWarning' | 'disoriented' | 'marcherHeld' | import('./artActions.mjs').ArtCue | import('./neon.mjs').NeonCue>} */
  const events = [];
  return {
    stage, chapter, index: 0, outcome: '', elapsed: 0, seconds: chapter.seconds,
    civic: bonus ? startCivic() : null,
    player: { x: 0, z: 0, vx: 0, vz: 0 }, companion: !bonus && stage === 1 ? { x: 1.5, z: 1, lost: false, moving: false } : null,
    resolve: 100, stamina: 100, boost: 0, stagger: 0, blur: 0, sprinting: false,
    trucks: bonus ? [] : createTrucks(stage), previousTruck: '', wet: 0,
    clash: startClash(), view: startView(), contact: startContact(stage, chapter.stops[0]),
    slip: { age: -1, x: 0, z: 0 },
    gearPickups: bonus ? [] : gearFor(stage), equipped: { mask: false, goggles: false, helmet: false, vest: false, motorbike: false },
    armor: 0, gearNotice: '', gearNoticeTime: 0,
    cheer: startCheerPickup(stage), neon: startNeon(),
    progress: 0, response: false, chanting: false, joined: 0, pulse: 0, prints: 0,
    nextEffect: 4, sequence: 0, hazards, events, notice: '', noticeTime: 0,
    art: /** @type {import('./artActions.mjs').ArtAction | null} */ (null),
    pickups: (bonus ? [] : [1, -6, 2, -2, 6, -2]).map((x, i) => ({
      x: stage % 2 ? -x : x, z: -6 - 10 * i, type: (i + stage) % prints.length, taken: false
    }))
  };
}

export function goal(state) {
  const stop = state.chapter.stops[state.index];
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
  if (s.elapsed >= s.nextEffect) {
    const list = s.chapter.pressure;
    const type = list[s.sequence++ % list.length];
    const p = s.player;
    s.nextEffect = s.elapsed + 6.2 - s.stage * .65 - s.index * .25;
    if (type === 'water') {
      const truck = nextTruck(s.trucks, s.previousTruck);
      if (truck) {
        s.previousTruck = truck.model;
        // Fixed street cue. Its position doesn't follow Turi or the crowd.
        s.hazards.push({ type, source: truck.model, age: -1.8, hit: false, x: 0, z: truck.homeZ });
        notify(s, 'warning');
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
    h.age += dt;
    if (h.type === 'water') {
      const truck = s.trucks.find(t => t.model === h.source);
      if (!supplyWave(truck, h.age, dt)) {
        h.age = effect.life;
        continue;
      }
      if (h.age < 0) continue;
      h.z += Math.min(h.age, dt) * 6.5;
      const contact = waterContact(s.player, h, effect);
      if (contact !== 'dry') s.wet = 3.6;
      if (contact !== 'slip') continue;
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
      // The recovery pose and splash share one clock and a fixed wet spot.
      s.slip.age = 0;
      s.slip.x = s.player.x;
      s.slip.z = s.player.z;
      notify(s, 'splash');
    }
    else if (h.type !== 'pulse') s.blur = 1.7 * (hasBonus(s.equipped, 'goggles') ? blurFactor : 1);
    const notice = absorbed ? 'Armor −' + absorbed + (loss ? ' · Resolve −' + loss : '') : effect.label + '  −' + loss;
    notify(s, 'hit', notice);
  }
  s.hazards = s.hazards.filter(h => h.age < effects[h.type].life);
}

function walk(s, input, dt) {
  const p = s.player, friend = s.companion;
  const magnitude = Math.hypot(input.x, input.y);
  s.sprinting = input.sprint && magnitude > .1 && (s.boost > 0 || s.stamina > (s.sprinting ? 0 : 18));
  s.stamina = clamp(s.stamina + (s.sprinting && !s.boost ? -27 : 14) * dt, 0, 100);
  const speed = (s.stagger ? 1.2 : s.sprinting ? 7.6 : 4.2) / Math.max(1, magnitude);
  const ease = 1 - Math.exp(-dt * (s.stagger ? 4 : 12));
  p.vx += (input.x * speed - p.vx) * ease;
  p.vz += (-input.y * speed - p.vz) * ease;
  p.x += p.vx * dt;
  p.z = clamp(p.z + p.vz * dt, -72, 3);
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
  if (!s.cheer.taken && distance(p, s.cheer) <= 1.65) {
    s.cheer.taken = true;
    s.gearNotice = cheerItem.name + '  ·  Tap Cheer or press B';
    s.gearNoticeTime = 2.4;
    notify(s, 'pickup');
  }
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
    if (!near || s.clash.ground < winningGround || s.clash.broken || s.stagger) return;
  }
  if (s.progress < stop.hold) return;
  if (stop.kind === 'rescue') s.companion = { x: stop.x, z: stop.z, lost: false, moving: false };
  if (stop.kind === 'deliver') s.companion = null;
  s.joined += 3;
  s.pulse = 1;
  s.resolve = Math.min(100, s.resolve + 12);
  s.chanting = false;
  s.progress = 0;
  const inSync = s.clash.combo >= 2;
  if (inSync) s.seconds += 2;
  s.clash = startClash();
  if (s.index + 1 === s.chapter.stops.length) {
    s.outcome = 'win';
    notify(s, 'win');
  } else {
    s.index++;
    const result = stop.kind === 'rescue' ? 'Together  ·  Reach the green circle' : 'Voices joined  ·  +12 resolve';
    notify(s, 'objective', inSync ? 'In sync ×2  ·  +2s  ·  ' + result : result);
  }
}

// Mutate one live simulation. Callers pause by not stepping, and drain events after each frame.
export function step(s, input, dt) {
  if (s.outcome) return;
  if (s.slip.age >= 0) {
    s.slip.age += dt;
    if (s.slip.age >= slipDuration) s.slip.age = -1;
  }
  for (const field of ['stagger', 'boost', 'blur', 'noticeTime', 'gearNoticeTime', 'pulse', 'wet']) s[field] = Math.max(0, s[field] - dt);
  if (!s.gearNoticeTime) s.gearNotice = '';
  s.elapsed += dt;
  if (!s.civic?.elapsedAtFinish) s.seconds = Math.max(0, s.seconds - dt);
  moveTrucks(s.trucks, dt);
  walk(s, input, dt);
  const previousAge = s.art?.age ?? -1;
  if (s.civic) {
    if (!s.seconds) {
      s.outcome = 'timeout';
      notify(s, 'lose');
    } else stepCivic(s, input, dt, goal(s).near);
    updateView(s, previousAge);
    return;
  }
  stepCheer(s, input.cheer, dt);
  s.art = stepArt(s.art, s.cheer.age < 0 && !neonActive(s.neon) ? input.art : undefined, dt, s.events, s.view.held);
  stepNeon(s, input.neon, dt);
  updateView(s, previousAge);
  pressure(s, dt);
  if (s.seconds > 0 && s.resolve > 0) stepContact(s, dt);
  if (s.outcome) return;
  if (s.seconds <= 0 || s.resolve <= 0) {
    s.outcome = s.resolve <= 0 ? 'dispersed' : 'timeout';
    notify(s, 'lose');
    return;
  }
  advance(s, input, dt);
}
