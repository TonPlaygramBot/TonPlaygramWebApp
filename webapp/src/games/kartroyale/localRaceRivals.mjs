import {pointAhead} from './circuitMetrics.mjs';

// Opt-in local races only. These profiles do not
// alter the speed envelope, item inventory, physics or racer save records.
const roles=Object.freeze(['inside','sprinter','patient','inside','sprinter']);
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
 if(!localBattleRival(racer,true)||typeof trackId!=='string'||!trackId)return undefined;
 let hash=2166136261;
 for(let i=0;i<trackId.length;i++)hash=Math.imul(hash^trackId.charCodeAt(i),16777619)>>>0;
 return roles[(racer.slot-1+hash%roles.length)%roles.length];
}
