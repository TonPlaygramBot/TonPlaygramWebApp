export const MAX_SEATS = 30;
const PLANE_SECONDS = 14;
const DESCENT_SECONDS = 5;

export const BOT_PROFILES = Object.freeze([
  Object.freeze({id:'scout', avatar:'runner', priority:'explore', launchAt:.24}),
  Object.freeze({id:'collector', avatar:'mechanic', priority:'collect', launchAt:.43}),
  Object.freeze({id:'steady', avatar:'courier', priority:'regroup', launchAt:.65}),
  Object.freeze({id:'wanderer', avatar:'traveler', priority:'explore', launchAt:.81})
]);

// Presentation labels are abstract avatar slots, not loaded character assets.
const PLAYABLE = row => row.status === 'landed';
const active = row => row.status !== 'out';

function checkedPads(pads, resolvePad) {
  if (!Array.isArray(pads) || typeof resolvePad !== 'function')
    throw new TypeError('A drop-pad list and a ground resolver are required');
  const ids=new Set();
  return pads.flatMap(pad => {
    if (typeof pad?.id !== 'string' || !pad.id || ids.has(pad.id) ||
      typeof pad.label !== 'string' || !pad.label.trim()) return [];
    const pose=resolvePad(pad);
    if (!pose || ![pose.x,pose.y,pose.z].every(Number.isFinite)) return [];
    ids.add(pad.id);
    return [{id:pad.id,label:pad.label,x:pose.x,y:pose.y,z:pose.z}];
  });
}

export function newRound({seatCount=30,pads,resolvePad,seed=0}={}) {
  if (!Number.isInteger(seatCount) || seatCount<2 || seatCount>MAX_SEATS)
    throw new RangeError('Battle Royale requires 2–30 seats');
  if (!Number.isSafeInteger(seed)) throw new TypeError('Round seed must be an integer');
  const locations=checkedPads(pads,resolvePad);
  if (locations.length<2) throw new RangeError('At least two resolved drop pads are required');
  const offset=((seed%locations.length)+locations.length)%locations.length;
  const entrants=Array.from({length:seatCount},(_,index)=>{
    const profile=index?BOT_PROFILES[(index-1)%BOT_PROFILES.length]:null;
    return {id:index?`bot-${index}`:'player', profileId:profile?.id??null,
      avatar:profile?.avatar??'selected-player', status:'aboard',
      padId:locations[(offset+index)%locations.length].id,
      departAt:profile?PLANE_SECONDS*profile.launchAt+(index%3)*.1:PLANE_SECONDS,
      landsAt:null};
  });
  return {status:'running',elapsed:0,planeSeconds:PLANE_SECONDS,entrants,
    pads:locations,result:null};
}

function beginDrop(row,padId,elapsed) {
  return {...row,padId,status:'descending',landsAt:elapsed+DESCENT_SECONDS};
}

export function selectDropPad(round,padId) {
  if (round.status!=='running'||!round.pads.some(p=>p.id===padId)||
    round.entrants[0].status!=='aboard') return round;
  return {...round,entrants:[{...round.entrants[0],padId},...round.entrants.slice(1)]};
}

export function jump(round) {
  if (round.status!=='running'||round.entrants[0].status!=='aboard') return round;
  return {...round,entrants:[beginDrop(round.entrants[0],round.entrants[0].padId,round.elapsed),...round.entrants.slice(1)]};
}

// Time advances by simulation seconds. Use absolute deadlines so large steps
// and small steps do not change launch order or move landing deadlines.
export function stepRound(round,seconds) {
  if (!Number.isFinite(seconds)||seconds<0) throw new RangeError('Invalid simulation step');
  if (round.status!=='running'||seconds===0) return round;
  const elapsed=round.elapsed+Math.min(seconds,60);
  const entrants=round.entrants.map(row=>{
    let next=row;
    if (row.status==='aboard'&&elapsed>=row.departAt)
      next=beginDrop(row,row.padId,row.departAt);
    if (next.status==='descending'&&elapsed>=next.landsAt)
      return {...next,status:'landed'};
    return next;
  });
  return resolveResult({...round,elapsed,entrants});
}

// An engine adapter submits all accepted removals per simulation tick.
// Never accept aboard/airborne removals, unknown IDs, or duplicate scoring.
export function settleEntrants(round,ids) {
  if (round.status!=='running'||!Array.isArray(ids)) return round;
  const removed=new Set(ids);
  if (!round.entrants.some(row=>PLAYABLE(row)&&removed.has(row.id))) return round;
  const entrants=round.entrants.map(row=>PLAYABLE(row)&&removed.has(row.id)?{...row,status:'out'}:row);
  return resolveResult({...round,entrants});
}

function resolveResult(round) {
  const left=round.entrants.filter(active);
  if (left.length>1 || (left.length===1&&!PLAYABLE(left[0]))) return round;
  return {...round,status:'finished',result:left.length===1?
    {type:'winner',winnerId:left[0].id}:{type:'draw',winnerId:null}};
}

export function abortRound(round) {
  return round.status==='running'?{...round,status:'aborted',result:{type:'abort',winnerId:null}}:round;
}

export function botIntent(round,id,{inPlayArea=true,pickupAvailable=false}={}) {
  const row=round.entrants.find(e=>e.id===id);
  if (round.status!=='running'||!row||!PLAYABLE(row)||row.profileId===null) return null;
  const profile=BOT_PROFILES.find(p=>p.id===row.profileId);
  if (!inPlayArea) return 'return-to-play-area';
  if (pickupAvailable && profile.priority==='collect') return 'collect';
  return profile.priority==='collect'?'explore':profile.priority;
}
