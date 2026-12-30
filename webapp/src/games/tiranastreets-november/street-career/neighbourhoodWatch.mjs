// The existing foot patrols keep their routes, partner IDs and duty clock.
// These assignments only exist in a local Career with an active city calendar.
const watches=new WeakMap();
const margin=55;

function away(streets,p,pad=margin) {
  for(const r of streets) {
    const x=p.x-r.x,z=p.z-r.z;
    const across=x*r.c-z*r.s,along=x*r.s+z*r.c;
    if(across*across+Math.max(0,along,-r.length-along)**2<=pad*pad)return false;
  }
  return true;
}

export function updateWatch(state,streets,active=true) {
  const previous=watches.get(state);
  if(!active||state.mode!=='solo'||state.missionId!=='free-roam'){
    if(previous){
      for(const [actor,original] of previous.roles)Object.assign(actor,original);
      watches.delete(state);
    }
    return;
  }
  if(previous){previous.streets=streets;return;}
  const roles=new Map(), pairs=new Map();
  for(const n of state.npcs){
    if(!n.patrol||n.kind!=='police'||n.role!=='street-patrol'||!n.squadId||n.path?.length!==2)continue;
    const pair=pairs.get(n.squadId)??[];
    pair.push(n);
    pairs.set(n.squadId,pair);
  }
  let index=0;
  for(const [a,b] of pairs.values()){
    if(!b)continue;
    const [from,to]=a.path;
    // A midpoint expanded by half the route covers both ends and any
    // crossing in between, even on a diagonal or a long pavement.
    const span=Math.hypot(to.x-from.x,to.z-from.z);
    if(!away(streets,{x:(from.x+to.x)/2,z:(from.z+to.z)/2},margin+span/2))continue;
    for(const n of [a,b])roles.set(n,{role:n.role,forceCharacter:n.forceCharacter});
    a.role='plainclothes';
    const fast=index++%2===0;
    b.role=fast?'shqiponja':'operacionale';
    b.forceCharacter=fast?'shqiponja_officer':'fnsh_officer';
  }
  watches.set(state,{streets,roles});
}

export function watchOnDuty(state,n){
  const w=watches.get(state);
  return !!w?.roles.has(n);
}

// The crowd's playable edge is narrower than the duty margin for patrols.
// Use every active road closure, including ones whose cast is still loading.
export const MARCH_BOUNDARY = 40;
export function inActiveProtest(state,p) {
  const watch=watches.get(state);
  return !!watch && state.missionId==='free-roam' && !away(watch.streets,p,MARCH_BOUNDARY);
}

export function quietStreet(state,p) {
  const w=watches.get(state);
  return !!w && state.missionId==='free-roam' && away(w.streets,p);
}

// A witnessed, recent offence by someone on foot can start the ordinary
// warning / surrender flow. Never replace armed combat or an active arrest.
export function watchIncident(player,now) {
  const age=now-player.lastCrime;
  return age>=0 && age<3 && player.wanted>0 && player.wanted<=100 &&
    !player.arrest && !player.carId && !player.aircraftId &&
    (!player.weapon||player.weapon==='punch');
}
