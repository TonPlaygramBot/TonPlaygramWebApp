import { assemblyZ, chapterRows, startFormation, stepFormation, unitSizes } from './formation.mjs';
import { blurFactor, hasBonus } from './gear.mjs';
import { keepInLane } from './streetLayout.mjs';

export const crowdSize = 16;
export const warningTime = .84;
export const arrestTime = 2.8;
export const marcherTime = 2.35;
const idleGap = 6.4;
const clamp01 = value => Math.min(1, Math.max(0, value));
const wave = timer => Math.sin(Math.PI * timer / .58);

export function startContact(stage, firstStop) {
  const formation = startFormation(unitSizes[stage]);
  const state = {
    formation, line: firstStop.z - idleGap, pace: 0,
    officers: formation.members.map(() => ({ x: 0, z: 0, advance: 0, stride: 0 })),
    risk: 0, distress: 0, officer: -1, warned: false, stung: false, nextWarning: 0,
    marcherIndex: -1, marcherRisk: 0, attending: -1, detained: 0, recovery: 0,
    followers: Array.from({ length: crowdSize }, (_, i) => ({
      x: (i % 2 ? 1 : -1) * (2.25 + Math.floor(i / 2) % 3 * 1.6),
      z: 1.5 + Math.floor(i / 2) * .87, visible: i < 10 + stage, held: false, exit: 0
    }))
  };
  positionOfficers(state);
  return state;
}

function positionOfficers(state, dt = 0) {
  // Bend the ends of the row to keep the group inside the march lane.
  for (let i = 0; i < state.officers.length; i++) {
    const member = state.formation.members[i];
    const flank = Math.max(0, Math.abs(member.x) - 5.35);
    const officer = state.officers[i];
    if (dt > 0) {
      // The officer involved in the encounter takes a step out of the row,
      // then returns to the same spot when the warning clears.
      const risk = i === state.officer ? state.risk : i === state.attending ? state.marcherRisk : 0;
      const change = Math.max(-dt, Math.min(dt, .4 * clamp01((risk - .19) * 6) - officer.advance));
      officer.advance += change;
      officer.stride += (Math.abs(change) / dt - officer.stride) * (1 - Math.exp(-12 * dt));
    }
    officer.x = member.x - Math.sign(member.x) * flank * .73;
    officer.z = state.line + member.z - flank + officer.advance;
  }
}

function moveLine(s, dt) {
  const c = s.contact, clash = s.clash;
  stepFormation(c.formation, chapterRows(s), dt);
  const gap = clash.active ? 4.1 + clash.ground * 3 + wave(clash.call) - wave(clash.counter) * .85 : idleGap;
  const desired = Math.max(assemblyZ, s.chapter.stops[s.index].z - gap);
  const delta = Math.max(-dt * 5.3, Math.min(dt * 3.5, desired - c.line));
  c.line += delta;
  c.pace += (Math.min(1, Math.abs(delta) / (dt * 2.2)) - c.pace) * (1 - Math.exp(-12 * dt));
  positionOfficers(c, dt);
}

// The nearest actual silhouette counts, including the gaps at the edges of
// a row. Keep approaching characters on the near side of an occupied space.
function nearby(person, officers) {
  let best = 2.12 ** 2, index = -1;
  for (let i = 0; i < officers.length; i++) {
    const officer = officers[i];
    const dx = person.x - officer.x, dz = person.z - officer.z;
    if (Math.abs(dx) < .73 && dz > -.4 && dz < 1.08) person.z = officer.z + 1.08;
    const d = dx * dx + dz * dz;
    if (d < best) {
      index = i;
      best = d;
    }
  }
  return index;
}

function warn(s) {
  if (s.elapsed < s.contact.nextWarning) return;
  s.contact.nextWarning = s.elapsed + .85;
  s.events.push('lineWarning');
}

function playerContact(s, dt) {
  const c = s.contact, p = s.player;
  c.distress = Math.max(0, c.distress - dt / (1.55 * (hasBonus(s.equipped, 'goggles') ? blurFactor : 1)));
  const before = p.z;
  c.officer = nearby(p, c.officers);
  if (before < p.z) p.vz = Math.max(0, p.vz);
  if (c.officer < 0) {
    c.risk = Math.max(0, c.risk - dt * 1.65);
    if (!c.risk) c.warned = c.stung = false;
    return;
  }
  c.risk = clamp01(c.risk + dt / arrestTime);
  if (!c.warned && c.risk >= .04) {
    c.warned = true;
    warn(s);
  }
  if (!c.stung && c.risk >= warningTime / arrestTime) {
    c.stung = true;
    c.distress = 1;
    s.stagger = Math.max(s.stagger, .32);
    s.events.push('disoriented');
  }
  if (c.risk >= 1 - 1e-9) {
    c.risk = 1;
    s.outcome = 'arrested';
    s.events.push('lose');
  }
}

function crowdContact(s, dt) {
  const c = s.contact, p = s.player, clash = s.clash;
  const blend = 1 - Math.exp(-4 * dt);
  const surge = clash.active ? 1.35 + clash.ground * 1.7 + wave(clash.call) - wave(clash.counter) -
    (clash.broken ? 1.8 : 0) : 0;
  const leading = clamp01((5.4 - (p.z - c.line)) / 1.6);
  c.recovery = Math.max(0, c.recovery - dt);
  let candidate = -1, attending = -1;
  for (let i = 0; i < c.followers.length; i++) {
    const person = c.followers[i];
    if (person.held) {
      person.exit = Math.max(0, person.exit - dt);
      person.visible = person.exit > 0;
      continue;
    }
    const row = Math.floor(i / 2);
    const lane = p.x + (i % 2 ? 1 : -1) *
      ((clash.active ? 1.25 : 2.25) + row % 3 * 1.6 + .22 * Math.sin(s.elapsed + i));
    person.visible = i < 10 + s.joined + s.stage && Math.abs(lane) < 9.6;
    // Front marchers can enter the warning area before Turi. Keeping
    // their positions in the simulation makes outcomes independent of FPS.
    const forward = row === 0 ? Math.max(surge, 2.92 * leading) : surge;
    person.x += (lane - person.x) * blend;
    person.z += (p.z + 1.5 + row * .87 - forward - person.z) * blend;
    keepInLane(person, s.stage, s.trucks);
    if (!person.visible) continue;
    const officer = nearby(person, c.officers);
    if (officer < 0 || c.recovery || officer === c.officer) continue;
    if (candidate === -1 || i === c.marcherIndex) {
      candidate = i;
      attending = officer;
    }
  }
  c.attending = attending;
  if (candidate !== c.marcherIndex) {
    c.marcherIndex = candidate;
    c.marcherRisk = 0;
  }
  if (candidate < 0) return;
  const old = c.marcherRisk;
  c.marcherRisk = clamp01(old + dt / marcherTime);
  if (!c.warned && old < .06 && c.marcherRisk >= .06) warn(s);
  if (c.marcherRisk < 1 - 1e-9) return;
  const person = c.followers[candidate];
  person.held = true;
  person.exit = 1.15;
  c.detained++;
  c.marcherIndex = c.attending = -1;
  c.marcherRisk = 0;
  c.recovery = 5;
  const loss = Math.min(6, s.resolve);
  s.resolve -= loss;
  s.notice = 'Marcher arrested  ·  Resolve −' + loss;
  s.noticeTime = 2.25;
  s.events.push('marcherHeld');
}

export function stepContact(s, dt) {
  if (s.civic || s.outcome || dt <= 0) return;
  moveLine(s, dt);
  playerContact(s, dt);
  if (!s.outcome) crowdContact(s, dt);
}
