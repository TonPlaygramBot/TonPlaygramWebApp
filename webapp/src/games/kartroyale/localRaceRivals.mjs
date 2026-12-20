import {jumpRamps} from './jumpRamps.mjs';
import {pointAhead,circuitDistance} from './circuitMetrics.mjs';

// Opt-in local races only. These profiles do not
// alter the speed envelope, item inventory, physics or racer save records.
const roles=Object.freeze(['inside','sprinter','patient','inside','sprinter']);
const circuitRoles=Object.freeze(['inside','sprinter','late-braker','inside','sprinter']);
export function localBattleRival(racer,enabled){
 if(enabled!==true||racer.ai!==true||racer.id!==`ai-${racer.slot}`)return undefined;
 return roles[racer.slot-1];
}
const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
export function rivalDefensiveSide(role,track,near,speed){
 if(role!=='inside'||speed<8)return 0;
 const turn=angle(pointAhead(track,near,Math.max(14,Math.min(27,speed*.85))).yaw,near.yaw);
 if(Math.abs(turn)<.15||Math.abs(turn)>1.1)return 0;
 // Positive yaw turns toward +X from +Z, opposite the signed lane offset.
 return -Math.sign(turn);
}
export function rivalAllowsBoost(role,track,near,racer){
 if(!role)return true;
 // The base AI still enforces its own speed, braking, hazard and nitro
 // reserves. This rule only redistributes *when* each rival spends nitro.
 const time=role==='sprinter'?.9:role==='inside'?1.2:1.45;
 const horizon=Math.max(16,Math.min(52,racer.speed*time));
 const half=pointAhead(track,near,horizon*.52).yaw,end=pointAhead(track,near,horizon).yaw;
 const allowance=role==='sprinter'?.12:role==='inside'?.09:.06;
 return Math.abs(angle(half,near.yaw))<allowance&&Math.abs(angle(end,half))<allowance&&
   (role!=='patient'||racer.speed>18);
}

export function localTrackRival(racer,trackId){
 // Rocket Rush puts the player in the last row. Driver identity and
 // driving style stay together when the five rivals move up one slot.
 const driver=racer.rush ? racer.slot+1 : racer.slot;
 if(!racer.ai || driver<1 || driver>5 || racer.id!=='ai-'+driver ||
    typeof trackId!=='string'||!trackId)return undefined;
 let hash=2166136261;
 for(let i=0;i<trackId.length;i++)hash=Math.imul(hash^trackId.charCodeAt(i),16777619)>>>0;
 return circuitRoles[(driver-1+hash%circuitRoles.length)%circuitRoles.length];
}

// Sprinters wait for enough straight track before starting a new pass. Once
// committed, the base racecraft solver still owns safe clearance and aborts.
export function rivalMayStartPass(role,track,near,speed){
 if(role!=='sprinter')return true;
 const horizon=Math.max(13,Math.min(38,speed*1.05));
 const mid=pointAhead(track,near,horizon*.55).yaw,end=pointAhead(track,near,horizon).yaw;
 return Math.abs(angle(mid,near.yaw))<.17&&Math.abs(angle(end,mid))<.17;
}

export function rivalCornerCorrection(role,r,time,headingError,limit,blocked){
 if(role!=='late-braker'||blocked||!Number.isFinite(time)||!Number.isFinite(limit)||
    r.speed<11||r.speed<=limit*1.045||Math.abs(headingError)<.24)return false;
 // Brief untidy turn-in, then normal correction. Input-only: no speed
 // bonus, extra brake force, forced collision or position change.
 return (time+r.slot*.39)%1.47<.26;
}

// Use the mapped lip on this leg of the circuit, even at a parallel
// street. jumpRamps already caches the decks used by the physics.
export function rivalRampApproach(track,near,racer){
 if(racer.airborne||racer.speed<=8)return Infinity;
 const ramps=jumpRamps(track);
 if(!ramps.length)return Infinity;
 const at=circuitDistance(track,near);
 for(const ramp of ramps){
  const lip=(ramp.distance+ramp.length*.5-at+track.length)%track.length;
  if(lip>Math.max(25,racer.speed)||Math.cos(near.yaw-ramp.yaw)<.995||Math.abs(near.lane)>ramp.width*.5)continue;
  return lip;
 }
 return Infinity;
}
