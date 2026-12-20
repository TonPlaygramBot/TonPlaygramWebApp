// Match-local commitments. The city supplies item size, capacity and reload
// duration. The arena still decides tag value, target budget and line of sight.
import { WEAPON_BY_ID } from '../shared/weapons.mjs';
import { royaleOpponentMuzzle } from '../street-career/royaleHeldMotion.mjs';
import { entrantStep } from './royaleFooting.mjs';

const styles={
 sidearm:  {reach:9, prepare:0,    cadence:1,    move:1.65},
 smg:      {reach:8, prepare:-.06, cadence:.82,  move:2.1},
 shotgun:  {reach:7, prepare:.08,  cadence:1.16, move:1.55},
 rifle:    {reach:12,prepare:.11,  cadence:.96,  move:1.3},
 marksman: {reach:15,prepare:.26,  cadence:1.28, move:1.05}
};
const styleFor=id=>styles[WEAPON_BY_ID.get(id)?.category]??styles.sidearm;
const magazineFor=id=>WEAPON_BY_ID.get(id)?.magazine??16;
const clock=(sim,now)=>Number.isFinite(sim.state.elapsed)?sim.state.elapsed:now;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export function canTake(bot,pickup){
 const category=WEAPON_BY_ID.get(pickup.weapon)?.category;
 if(category&&!styles[category])return false;
 if(pickup.kind==='ammo')return !!bot.weapon&&bot.weapon===pickup.weapon&&pickup.ammo>0;
 return pickup.ammo!==0;
}

export function equipEntrant(bot,id,available){
 bot.weapon=bot.loadedWeapon=id;
 bot.upgrade=null;
 const capacity=magazineFor(id);
 bot.rounds=Math.min(capacity,available??capacity);
 // A finite personal supply. The player inventory and saves stay separate.
 bot.reserve=capacity*2;
 bot.reloadUntil=bot.reloadEnd=0;
 bot.aimTarget=null;
}

// A starter sidearm keeps a dry drop playable. Prefer a nearby visible
// alternative on quiet turns, yielding to unarmed entrants and live threats.
// Carry a selected item between scans instead of surveying the map every tick.
export function nearbyUpgrade(bot,pickups,owners,arena,now,world,cars){
 if(now>=(bot.scanItemAt??0)){
  let best=10,item=null;
  bot.scanItemAt=now+.85;
  for(const p of pickups){
   if(!p.weapon||p.collected||owners.has(p.id)||p.id===bot.skipPickup||p.kind==='ammo'||
      Math.abs(p.x-bot.x)>best||Math.abs(p.z-bot.z)>best||Math.abs((p.y??bot.y)-bot.y)>1.3)continue;
   const d=distance(bot,p);
   if(d<best&&WEAPON_BY_ID.has(p.weapon)&&styleFor(p.weapon)!==styles.sidearm&&
      canTake(bot,p)&&distance(p,arena.center)<arena.radius-3){item=p;best=d;}
  }
  bot.upgrade=item&&world.clear({x:bot.x,y:bot.y+1.1,z:bot.z},
     {x:item.x,y:(item.y??bot.y)+1.1,z:item.z},cars())?item:null;
 }
 const p=bot.upgrade;
 if(!p||p.collected||p.id===bot.skipPickup||owners.has(p.id)||!pickups.includes(p))return null;
 owners.set(p.id,bot.id);
 return {type:'pickup',point:p};
}

export function needsSupply(bot){
 return !bot.weapon||bot.rounds===0&&bot.reserve===0;
}

// Timestamps exposed to the rig use the render clock epoch. Decisions only
// advance on a match step, even in a replay harness with a static state clock.
export function prepareMagazine(bot,sim,now){
 if(!bot.weapon)return styles.sidearm;
 if(bot.loadedWeapon!==bot.weapon)equipEntrant(bot,bot.weapon);
 const capacity=magazineFor(bot.weapon);
 if(bot.reloadEnd&&bot.reloadEnd<=now){
  const refill=Math.min(capacity-bot.rounds,bot.reserve);
  bot.rounds+=refill;
  bot.reserve-=refill;
  bot.reloadUntil=bot.reloadEnd=0;
 }
 const safeToTopUp=bot.rounds<=capacity*.4&&!bot.observed&&now-bot.lastUse>2.4;
 if(!bot.reloadEnd&&bot.reserve>0&&(!bot.rounds||safeToTopUp)){
  const duration=WEAPON_BY_ID.get(bot.weapon)?.reload??1.4;
  bot.reloadEnd=now+duration;
  bot.reloadUntil=clock(sim,now)+duration;
  bot.aimTarget=null;
 }
 return styleFor(bot.weapon);
}

// Hits carry only a source id. An unseen attacker supplies no coordinates,
// cannot refresh the last seen point and cannot be targeted through cover.
export function reactToHit(bot,now){
 if(bot.royaleHitBy){
  bot.alertId=bot.royaleHitBy;
  bot.upgrade=null;
  bot.royaleHitBy=null;
  bot.alertUntil=now+2.8;
  bot.evadeUntil=now+.92;
  bot.scanAt=now;
  bot.runner.resetUntil=0;
  bot.runner.focused=0;
  if(bot.skipContest===bot.alertId)bot.skipContest=null;
 }else if(now>=bot.alertUntil)bot.alertId=null;
}

// Use the same local muzzle anchor as SharedHumans. Check the short barrel travel too,
// since the chest ray alone can miss a nearby high ledge.
export function commitTag(sim,bot,target,targetY,cars,now){
 const from=royaleOpponentMuzzle(bot);
 const end={x:target.x,y:targetY+1.1,z:target.z};
 const chest={x:bot.x,y:bot.y+1.1,z:bot.z};
 // Keep the start inside the segment when two contestants touch.
 const origin=!WEAPON_BY_ID.has(bot.weapon)||distance(bot,target)<distance(bot,from)+.1?chest:from;
 if(origin!==chest&&(!sim.world.clear(chest,origin,cars)||!sim.world.clear(origin,end,cars))){
  // Reposition rather than silently waiting with a ready trigger.
  bot.aimTarget=null;
  bot.shiftUntil=now+.55;
  return false;
 }
 bot.rounds--;
 bot.lastUse=now;
 bot.firedAt=bot.royaleVisualSettleAt=clock(sim,now);
 sim.combat?.emit?.('shot',origin,{toX:end.x,toY:end.y,toZ:end.z,owner:bot.id,weapon:bot.weapon});
 return true;
}

// A short lateral step follows a contact or a committed shot. Steer with
// the same supported substeps as the street runner. Never slide through a
// vehicle or another actor, take a blind shot or drift out of the ring.
export function stepAside(bot,target,arena,world,cars,actors,now,dt,style){
 const evade=now<bot.evadeUntil;
 if(bot.runner.tired||arena.radius<=6)return;
 if(!evade&&(now<bot.recoverUntil||!(now<bot.shiftUntil)))return;
 const speed=evade?3.25:style.move;
 const forward=Math.atan2(target.z-bot.z,target.x-bot.x);
 const spacing=distance(bot,target)<style.reach*.46 ? .33 : 0;
 for(let retry=0;retry<2;retry++){
  const turn=(bot.side===1?1:-1)*(retry?-1:1);
  const q=entrantStep(world,bot,forward+turn*(Math.PI/2+spacing),speed*dt,cars);
  const d=distance(q,bot);
  if(d<.04||d>speed*dt+.04||distance(q,arena.center)>arena.radius-1.8)continue;
  if(actors.some(a=>a!==bot&&a.health>0&&Math.abs((a.y??q.y)-q.y)<1.5&&distance(q,a)<.85))continue;
  if(retry)bot.side=1-bot.side;
  bot.x=q.x;bot.z=q.z;bot.y=q.y;
  bot.speed=d/dt;
  bot.motion='walk';
  bot.royaleExertion=evade?'run':'walk';
  if(bot.anim!=='aim')bot.anim=evade?'run':'walk';
  return;
 }
}
