import {applyStartingLoadout, DEFAULT_LOADOUT, LUDO_STARTING_EQUIVALENTS, STARTING_WEAPON_CHOICES, validStartingLoadout} from '../startingLoadout.mjs';

import {WEAPON_BY_ID} from '../shared/weapons.mjs';

export const ROYALE_DEFAULT_LOADOUT = DEFAULT_LOADOUT;
export const ROYALE_LOADOUT_CHOICES = Object.freeze(STARTING_WEAPON_CHOICES
  .filter(id => !Object.hasOwn(LUDO_STARTING_EQUIVALENTS,id) && WEAPON_BY_ID.has(id))
  .map(id => Object.freeze({id,label:WEAPON_BY_ID.get(id).label})));
const allowed = new Set(ROYALE_LOADOUT_CHOICES.map(c=>c.id));
export const validRoyaleLoadout = ids =>
  validStartingLoadout(ids) && Array.from(ids).every(id=>allowed.has(id));

export function canPickRoyaleItem(ids,slot,id) {
  return Number.isInteger(slot) && slot>=0 && slot<3 && validRoyaleLoadout(ids) &&
    validRoyaleLoadout(ids.map((current,index)=>slot===index?id:current));
}

/** Local match only; no account inventory, balance, or ownership changes. */
export function applyRoyaleStarter(player, ids=ROYALE_DEFAULT_LOADOUT) {
  if(!validRoyaleLoadout(ids))return false;
  player.inventory = {};
  return applyStartingLoadout(player, ids, true);
}

const TOTAL_CHARGES = 3;
const RADIUS = 5;
/** Match-local arcade ability, separate from the three carried slots. */
export class RoyaleGrenades {
  remaining = TOTAL_CHARGES;
  pending = null;
  canUse(sim) {
    const {player:p,body:b}=sim;
    return !!(this.remaining && !this.pending && !sim.paused && p.health>0 && !p.carId &&
      !p.aircraftId && b.grounded && !b.action && b.interaction==='free');
  }
  use(sim) {
    if(!this.canUse(sim))return false;
    const {yaw}=sim.body;
    const from=sim.eye(),direction={x:-Math.sin(yaw),y:0,z:-Math.cos(yaw)};
    const hit=sim.world.cast(from,direction,12,sim.cars());
    const distance=Math.max(0,hit.distance-.25);
    const x=from.x+direction.x*distance,z=from.z+direction.z*distance;
    const y=sim.world.surface(x,z,from.y)+.4;
    if(![x,y,z].every(Number.isFinite))return false;
    this.pending={point:{x,y,z},at:sim.state.elapsed+.62};
    this.remaining--;
    sim.combat.emit('launch',from,{toX:x,toY:y,toZ:z,weapon:'polyHandGrenade01Attack'});
    return true;
  }
  step(sim) {
    const pending=this.pending;
    if(!pending||sim.state.elapsed<pending.at)return;
    this.pending=null;
    sim.combat.emit('blast',pending.point,{radius:RADIUS});
    sim.combat.blast(pending.point,RADIUS,42,sim.player);
  }
}
