import {normalizeDispatch} from './districtDispatch.mjs';
import {normalizeRoadRecords} from './roadTrials.mjs';
import {normalizeCarriedSlots} from '../shared/carriedLoadout.mjs';
import {ACTION_CHAPTER_IDS} from './actionChapters.mjs';
import {OPERATION_IDS} from '../shared/streetOperations.mjs';
import {normalizeCheckpoint,normalizePickupState} from './checkpointCore.mjs';
import {normalizeCityEconomy} from './CityEconomySimulation.mjs';
import {createMissionDirector, missionGrade} from './missionDirectorCore.mjs';
import {ensureStarterWeapons} from '../shared/weapons.mjs';
import {reserveCapacity} from '../shared/ammunition.mjs';
/** Local, fictional street economy. No account, TPG or room APIs belong here. */
export const STREET_SAVE_KEY = 'tirana-streets:street-career:v1';
export const CHAPTER_IDS = Object.freeze([
  'first-shift', 'lana-run', 'after-hours', 'express', 'capital-circuit',
  'city-lights', 'rinia-rescue', 'boulevard-defense', 'five-star-escape',
  'air-rescue', 'sky-patrol', ...OPERATION_IDS, ...ACTION_CHAPTER_IDS
]);
// Contacts unlock independent story strands. Existing completed chapters remain valid.
export const MISSION_REQUIREMENTS = Object.freeze({
  'first-shift': [], 'lana-run': ['first-shift'], 'express': ['first-shift'],
  'rinia-rescue': ['first-shift'], 'air-rescue': ['first-shift'],
  'after-hours': ['lana-run'], 'capital-circuit': ['lana-run', 'express'],
  'city-lights': ['after-hours'], 'boulevard-defense': ['rinia-rescue'],
  'five-star-escape': ['city-lights', 'boulevard-defense'], 'sky-patrol': ['air-rescue'],
  'echo-vault': ['rinia-rescue'], 'relay-delivery': ['echo-vault'], 'silent-beacon': ['relay-delivery']
});
const number = (n, fallback, max) => Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : fallback;
const plain = o => !!o && typeof o === 'object' && !Array.isArray(o);
const difficulties = new Set(['easy', 'normal', 'hard']);
const rewardScale = { easy: .8, normal: 1, hard: 1.25 };
export function createCampaign(missions, weapons, starter) {
  const byId = new Map(missions.map(m => [m.id, m]));
  const arsenal = new Map(weapons.map(w => [w.id, w]));
  if (!arsenal.has(starter) || CHAPTER_IDS.some(id => !byId.has(id))) throw Error('Incomplete street-career catalog');
  const chapters = Object.freeze(CHAPTER_IDS.map(id => byId.get(id)));
  const available = (p, id) => byId.has(id) && CHAPTER_IDS.includes(id) &&
    (p.completed.includes(id) || (MISSION_REQUIREMENTS[id] || []).every(key => p.completed.includes(key)));
  function loadout(raw) {
    const inventory = Object.create(null);
    if (plain(raw?.inventory)) for (const [id, w] of arsenal) {
      const own = raw.inventory[id];
      if (!Object.hasOwn(raw.inventory, id) || !plain(own)) continue;
      inventory[id] = {ammo: Math.floor(number(own.ammo, 0, w.magazine)), reserve: Math.floor(number(own.reserve, 0, reserveCapacity(w)))};
    }
    if (!Object.keys(inventory).length) {
      const w = arsenal.get(starter);
      inventory[starter] = {ammo: w.magazine, reserve: w.magazine * 3};
    }
    if(arsenal.has(starter)&&arsenal.has('combatKnife'))ensureStarterWeapons({inventory});
    const preferred = raw?.weapon === '' ? '' : raw?.weapon === 'fpsGunAttack' ? starter : Object.hasOwn(inventory, raw?.weapon) && arsenal.get(raw.weapon)?.category!=='equipment' ? raw.weapon : Object.hasOwn(inventory,starter) ? starter : Object.keys(inventory).find(id=>arsenal.get(id)?.category!=='equipment') || '';
    const carriedSlots=normalizeCarriedSlots(raw?.carriedSlots,inventory,arsenal,preferred);
    const weapon=carriedSlots.includes(preferred)?preferred:'';
    const holsteredWeapon=carriedSlots.includes(raw?.holsteredWeapon)?raw.holsteredWeapon:weapon;
    return {cash: Math.floor(number(raw?.cash, 750, 10000000)), inventory, weapon, holsteredWeapon, carriedSlots};
  }
  function fresh() { return {version: 1, completed: [], dispatch:normalizeDispatch(null), roadTrials:{}, best: {}, records: {}, loadout: loadout(null), active: null, explore:null, economy:normalizeCityEconomy(null),worldPickups:normalizePickupState(null)}; }
  function normalize(raw) {
    const p = fresh();
    if (!plain(raw) || raw.version !== 1) return p;
    // v1 saves migrate without losing completed missions when branches unlock out of order.
    for (const id of CHAPTER_IDS) {
      if (!Array.isArray(raw.completed) || !raw.completed.includes(id) || !available(p,id)) continue;
      p.completed.push(id);
      if (Number.isFinite(raw.best?.[id]) && raw.best[id] >= 0) p.best[id] = Math.min(86400, raw.best[id]);
      const record = raw.records?.[id];
      if (plain(record) && ['gold','silver','bronze'].includes(record.grade))
        p.records[id] = {grade:record.grade,runs:Math.floor(number(record.runs,1,100000)),integrity:number(record.integrity,100,100)};
    }
    if(typeof raw.lastPack==='string'&&/^career-[a-f0-9]{64}$/.test(raw.lastPack))p.lastPack=raw.lastPack;
    p.dispatch=normalizeDispatch(raw.dispatch);
    p.roadTrials=normalizeRoadRecords(raw.roadTrials);
    p.loadout = loadout(raw.loadout);
    p.economy = normalizeCityEconomy(raw.economy);
    p.worldPickups = normalizePickupState(raw.worldPickups || raw.active?.phase || raw.explore);
    p.explore=normalizeCheckpoint(raw.explore,loadout,1);
    const a = raw.active;
    if (plain(a) && available(p, a.id)) {
      p.active = {id: a.id, difficulty: difficulties.has(a.difficulty) ? a.difficulty : 'normal', checkpoint: loadout(a.checkpoint),
        worldPickups:normalizePickupState(a.worldPickups || raw.explore || p.worldPickups)};
      const phase=normalizeCheckpoint(a.phase,loadout,byId.get(a.id)?.stops?.length||0);if(phase)p.active.phase=phase;
    }
    return p;
  }
  function begin(raw, id, difficulty = 'normal') {
    const p = normalize(raw);
    if (p.active || !available(p, id) || !difficulties.has(difficulty)) return null;
    // Mission starts are the durable retry checkpoint; damage/ammo are reset by the engine.
    p.active = {id, difficulty, checkpoint: loadout(p.loadout),worldPickups:normalizePickupState(p.worldPickups)};
    return p;
  }
  function resolve(raw, state, playerId) {
    const p = normalize(raw), a = p.active, player = state?.players?.[playerId];
    if (!a || state?.missionId !== a.id || state.mode !== 'solo' || state.phase !== 'finished' || !player || !player.finished || player.failed || player.health <= 0 || !Number.isFinite(player.finishTime) || player.finishTime < 0 || state.difficulty !== a.difficulty) return null;
    const first = !p.completed.includes(a.id);
    if (first) p.completed.push(a.id);
    p.best[a.id] = Math.min(p.best[a.id] ?? Infinity, player.finishTime);
    if (state.streetMission?.id === a.id && state.streetMission.director?.version === 1) {
      const director = createMissionDirector(state.streetMission.director);
      const grade = missionGrade(director,player.finishTime,byId.get(a.id).time || 600);
      const previous = p.records[a.id], ranks = {gold:3,silver:2,bronze:1};
      p.records[a.id] = {grade:previous && ranks[previous.grade]>ranks[grade]?previous.grade:grade,
        runs:Math.min(100000,(previous?.runs || 0)+1),integrity:Math.max(previous?.integrity || 0,director.integrity)};
    }
    p.loadout = loadout(player);
    if (first) p.loadout.cash = Math.min(10000000, p.loadout.cash + Math.round(byId.get(a.id).reward * rewardScale[a.difficulty]));
    p.active = null;
    return p;
  }
  function abandon(raw) {
    const p = normalize(raw);
    if (p.active) {
      p.loadout = loadout(p.active.checkpoint);
      p.worldPickups = normalizePickupState(p.active.worldPickups);
    }
    p.active = null;
    return p;
  }
  function saveExplore(raw, player) {
    const p = normalize(raw);
    if (p.active) return p;
    p.loadout = loadout(player);
    return p;
  }
  function apply(player, raw) {
    const l = loadout(raw);
    player.cash = l.cash; player.weapon = l.weapon; player.inventory = l.inventory;
    player.carriedSlots = l.carriedSlots; player.holsteredWeapon = l.holsteredWeapon;
    player.reloadAt = 0; player.nextShot = 0;
  }
  function load(storage) {
    try { return normalize(JSON.parse(storage?.getItem(STREET_SAVE_KEY) || 'null')); }
    catch { return fresh(); }
  }
  function save(storage, p) {
    try { if (!storage) return false; storage.setItem(STREET_SAVE_KEY, JSON.stringify(normalize(p))); return true; }
    catch { return false; }
  }
  return {chapters, available, fresh, normalize, begin, resolve, abandon, saveExplore, apply, load, save};
}
