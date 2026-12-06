// Match HUD only. Compare observed values; never infer who caused the change.
const amount=n=>Number.isFinite(n)?Math.max(0,Math.min(100,n)):0;
export function royaleVitals(health,armor){
 return {health:amount(health),armor:amount(armor)};
}
export function royaleVitalFeedback(previous,current){
 if(!previous||!current)return null;
 const delta=(a,b)=>Math.abs(a-b)>=.95?Math.sign(a-b)*Math.max(1,Math.round(Math.abs(a-b))):0;
 const health=delta(current.health,previous.health),armor=delta(current.armor,previous.armor);
 if(!health&&!armor)return null;
 return {health,armor,kind:health<0?'health-loss':armor<0?'shield-loss':'recovery'};
}
