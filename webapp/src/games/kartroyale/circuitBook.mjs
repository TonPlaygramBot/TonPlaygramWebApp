import {ghostKey} from './ghostLap.mjs';

// Local circuit records are separate from credits, cups, ghosts and ranked rooms.
// Record whole laps, never a stitched-together lap from unrelated sector bests.
export const bookKey='tirana.racing.circuits.v1';
const positive = n => Number.isFinite(n) && n > 0;
export function legalLap(lap) {
  return lap?.valid === true && positive(lap.time) && Array.isArray(lap.sectors) &&
    lap.sectors.length===4 && lap.sectors.every(positive) &&
    Math.abs(lap.time-lap.sectors.reduce((a,b)=>a+b,0))<.001;
}

export const recordId = (id,wet) => (wet?'rain/':'dry/')+id;

export function readBook(storage) {
  const records={};
  try {
    const data=JSON.parse((storage??globalThis.localStorage).getItem(bookKey)??'{}');
    for(const [id,r] of Object.entries(data)) {
      if(!/^(dry|rain)\/[a-z0-9_-]{1,120}$/i.test(id) || !Number.isInteger(r?.place) ||
        r.place<1 || r.place>6) continue;
      const best=legalLap(r.best)?r.best:null;
      records[id]={place:r.place,clean:r.clean===true,best,...paceFor(best,r.pace)};
    }
  }catch{}
  return records;
}

export function storeBook(book,storage) {
  try { (storage??globalThis.localStorage).setItem(bookKey,JSON.stringify(book)); return true; }
  catch { return false; }
}

// Only regular three-lap local AI finishes award marks. Other formats retain
// their own records, rules, opponents and rewards.
export function scoreCircuit(book,result,wet) {
  if(!result || result.online || result.rush || result.openSprint || result.nightBoulevard || result.timeTrial ||
    result.battleCareerMission || result.captainDuel || result.actionCareer || result.combat || result.cityJob) return;
  const index=result.racers.findIndex(p=>p.id===result.playerId);
  const me=result.racers[index];
  if(!me?.finished || me.retired || index>5 || !positive(me.finishTime) ||
     me.telemetry?.completed!==3 || me.telemetry.laps?.length!==3) return;
  const key=recordId(result.trackId,wet), old=book[key];
  const laps=me.telemetry.laps.filter(legalLap);
  const fastest=laps.reduce((t,l)=>!t||l.time<t.time?l:t,null);
  const improved=!!fastest && (!old?.best || fastest.time<old.best.time);
  const entry={place:Math.min(old?.place??6,index+1),
    clean:!!old?.clean || laps.some(l=>l.clean),best:improved?fastest:old?.best??null,
    ...paceFor(improved?fastest:old?.best,improved?result.bestPace:old?.pace)};
  return {book:{...book,[key]:entry},entry,previous:old?.best??null,improved};
}

export function sectorReference(benchmark, laps) {
  let best=benchmark;
  for (const lap of laps??[]) if(legalLap(lap)&&(!best||lap.time<best.time)) best=lap;
  return best;
}

export function liveSplit(timing, benchmark) {
  if(!timing?.valid || !timing.sectors.length || timing.sectors.length>4) return;
  const reference=sectorReference(benchmark,timing.laps);
  if(!reference || !timing.sectors.every(positive))return;
  const index=timing.sectors.length-1;
  const delta=timing.sectors.reduce((sum,s,i)=>sum+s-reference.sectors[i],0);
  return {index,delta:Math.round(delta*100)/100};
}

// Only local AI races opt in. Store first-passage times, never positions or
// inputs. A missing or incompatible pace trace leaves the original lap intact.
const MAX_MARKS=640;
function paceFor(lap,trace) {
  if(!lap || trace?.time!==lap.time || typeof trace.key!=='string' || trace.key.length>256 ||
     !Array.isArray(trace.ms) || trace.ms.length<32 || trace.ms.length>MAX_MARKS ||
     trace.ms[0]!==0 || !trace.ms.every((n,i)=>Number.isSafeInteger(n)&&n>=0&&
       n<=Math.round(lap.time*1000)&&(!i||n>=trace.ms[i-1])))return {};
  return {pace:trace};
}

/** Observe the same fixed ticks, ordered gates and continuous distance that
 * decide the race. Each lap has at most 640 stamps, even if the driver stops.
 * Lap zero is the grid run-up. The finish tick already belongs to lap N+1. */
export function createCircuitPace(track,entry){
  const key=ghostKey(track,'circuit-pace');
  const count=Math.max(32,Math.min(MAX_MARKS,Math.round(track.length/5)));
  const stored=paceFor(entry?.best,entry?.pace).pace;
  let target=stored?.key===key&&stored.ms.length===count?stored:undefined;
  let bestTime=entry?.best?.time??Infinity,referenceLap=0;
  let lap=0,ms,mark=0,display;
  function sample(r,time){
    const timing=r.telemetry;
    if(r.lap!==lap){
      const last=timing?.lastLap;
      if(lap>0 && r.lap===lap+1 && legalLap(last) && last.time<bestTime){
        // Never compare to a slower lap if the new record lacks a full trace.
        bestTime=last.time;referenceLap=lap;
        target=ms?.length===count?paceFor(last,{key,time:last.time,ms}).pace:undefined;
      }
      lap=r.lap;ms=lap>0&&!r.finished?[0]:undefined;mark=0;display=undefined;
    }
    if(!ms||!timing?.valid||r.retired||r.finished){
      ms=undefined;display=undefined;return;
    }
    const fraction=r.progress-(lap-1),index=Math.floor(fraction*count);
    const elapsed=time-r.lapStartedAt;
    if(!(index>=mark&&index<count&&elapsed>=0)){
      display=undefined;return;
    }
    if(index===mark)return;
    // Several nearby marks can be crossed on a sharp bend in a single tick.
    const stamp=Math.round(elapsed*1000);
    while(mark<index)ms[++mark]=stamp;
    display=target?{delta:(stamp-target.ms[mark])/1000,referenceLap}:undefined;
  }
  return {sample,get live(){return display;},get best(){return referenceLap?target:undefined;}};
}

// Compare two complete legal laps. This is never a synthetic record assembled
// from the best sectors of different laps.
export function compareRacePace(laps,previous){
  const valid=laps.filter(legalLap).sort((a,b)=>a.time-b.time);
  const fastest=valid[0],saved=legalLap(previous),other=saved?previous:valid[1];
  if(!fastest||!other)return;
  const changes=fastest.sectors.map((s,i)=>Math.round((s-other.sectors[i])*100)/100);
  return {lap:laps.indexOf(fastest)+1,referenceLap:saved?0:laps.indexOf(other)+1,
    delta:Math.round((fastest.time-other.time)*100)/100,changes};
}

// The sum is a practice target only. It never enters the circuit book or
// supplies live comparisons, which must refer to a single measured lap.
export function sessionSectorPlan(laps) {
  const valid = laps.filter(legalLap);
  if (valid.length < 2) return;
  const best = sectorReference(null, valid);
  const splits = best.sectors.map((time, i) => {
    const source = valid.reduce((a, b) => b.sectors[i] < a.sectors[i] ? b : a);
    return { sector:i + 1, lap:laps.indexOf(source) + 1, time:source.sectors[i],
      saving:time - source.sectors[i] };
  });
  const focus = splits.reduce((a, b) => b.saving > a.saving ? b : a);
  return {
    ideal:splits.reduce((sum, s) => sum + s.time, 0),
    focus:focus.saving >= .005 ? focus : undefined
  };
}
