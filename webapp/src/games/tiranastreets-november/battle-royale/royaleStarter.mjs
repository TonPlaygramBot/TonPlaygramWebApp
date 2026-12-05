import {applyStartingLoadout, DEFAULT_LOADOUT} from '../startingLoadout.mjs';

export function applyRoyaleStarter(player) {
  player.inventory = {};
  return applyStartingLoadout(player, DEFAULT_LOADOUT, true);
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
