// Career races have their own starting supplies. A grid or solo time does not
// qualify, even on an otherwise identical surface and kart.
import {ghostKey, loadGhost} from './ghostLap.mjs';
import {legalLap} from './circuitBook.mjs';

export const timingPreference = 'racingRoyal.careerTiming.enabled';
export const careerArchive = 'racingRoyal.careerTiming.v1';
export const careerGhostKey = (track,kart) => 'career.' + ghostKey(track,kart);
const maxEntries = 12;
const maxChars = 520000;
function archive(storage) {
  try {
    const raw = storage?.getItem(careerArchive);
    if (raw && raw.length <= maxChars) {
      const data = JSON.parse(raw);
      if (Array.isArray(data)) return data.filter(r=>typeof r?.key==='string' && r.key.startsWith('career.')).slice(0,maxEntries);
    }
  } catch {}
  return [];
}
function validGhost(g) {
  if (!g || !Array.isArray(g.samples) || !legalLap({...g,valid:true}) || g.samples.at(-1)?.[0]!==g.time) return false;
  return !!loadGhost({getItem:()=>JSON.stringify(g)},'record');
}

export function readCareerGhost(storage,key) {
  const ghost = archive(storage).find(r=>r.key===key)?.ghost;
  return validGhost(ghost) ? ghost : null;
}

// Write only on a matched, finished race, after saving XP. Return the original
// full-resolution samples for this review. Only persisted positions are rounded.
export function finishCareerTiming(storage,track,kart,result) {
  if (!result?.lapGhost || result.trackId!==track.id || result.online || result.timeTrial ||
      !Array.isArray(result.recordedLaps) || !Array.isArray(result.racers)) return null;
  const me = result.racers.find(r=>r?.id===result.playerId);
  if (!me?.finished || me.ai || me.retired || me.disconnected || me.kartId!==kart ||
      !(me.finishTime>0 && Number.isFinite(me.finishTime))) return null;
  const seen = new Set();
  const entries = result.recordedLaps.filter(entry=>{
    const n=entry?.lap, ghost=entry?.ghost;
    if (!Number.isInteger(n) || n<0 || n>3 || seen.has(n) || !validGhost(ghost)) return false;
    if (n>0) {
      const actual = me.telemetry?.laps?.[n-1];
      if (!legalLap(actual) || actual.time!==ghost.time || actual.sectors.some((s,i)=>s!==ghost.sectors[i])) return false;
    }
    seen.add(n);
    return true;
  });
  const laps = entries.filter(e=>e.lap>0).sort((a,b)=>a.ghost.time-b.ghost.time);
  if (!laps.length) return null;
  const best = laps[0], key = careerGhostKey(track,kart);
  const prior = entries.find(e=>e.lap===0), other = prior || laps[1];
  const deltas = other && best.ghost.sectors.map((s,i)=>s-other.ghost.sectors[i]);
  const weak = deltas ? deltas.indexOf(Math.max(...deltas)) : -1;
  const report = {
    entries, best, other, deltas,
    focus:weak>=0 && deltas[weak]>=.005 ? weak+1 : null,
    improved:!prior || best.ghost.time<prior.ghost.time,
    saved:true
  };
  if (!report.improved) return report;
  const previous = readCareerGhost(storage,key);
  if (previous && previous.time<=best.ghost.time) return {...report,improved:false};
  const ghost = {...best.ghost,samples:best.ghost.samples.map(([t,x,z,yaw,y])=>
    [t,Math.round(x*100)/100,Math.round(z*100)/100,Math.round(yaw*1000)/1000,Math.round(y*100)/100])};
  const shelf = [{key,ghost},...archive(storage).filter(r=>r.key!==key)].slice(0,maxEntries);
  try {
    let raw = JSON.stringify(shelf);
    while (raw.length>maxChars && shelf.length>1) {
      shelf.pop();
      raw = JSON.stringify(shelf);
    }
    if (!storage || raw.length>maxChars) return {...report,saved:false};
    storage.setItem(careerArchive, raw);
  } catch { report.saved=false; }
  return report;
}
