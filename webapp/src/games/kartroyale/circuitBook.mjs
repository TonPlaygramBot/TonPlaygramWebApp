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
      records[id]={place:r.place, clean:r.clean===true, best:legalLap(r.best)?r.best:null};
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
  if(!result || result.online || result.openSprint || result.nightBoulevard || result.timeTrial ||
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
    clean:!!old?.clean || laps.some(l=>l.clean),best:improved?fastest:old?.best??null};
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
