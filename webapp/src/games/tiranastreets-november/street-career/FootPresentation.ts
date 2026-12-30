import type {StreetSimulation} from './StreetSimulation.mjs';

type Travel = Pick<StreetSimulation, 'body' | 'player'>;

function walking({body:b, player:p}:Travel) {
  return b.grounded && !b.action && !b.resting && !b.aim && !b.guard &&
    b.interaction==='free' && !p.carId && !p.aircraftId && !p.arrest && p.health>0;
}

/** One completed, collision-resolved footstep. The visual sample never
 * predicts a point beyond the solver's endpoint or writes to the motor. */
export class FootPresentation {
  private previous?:Travel['player'];
  private view = '';
  private x = 0;
  private z = 0;
  private y = 0;
  private gait = 0;
  private step = 0;
  private readonly pose = {x:0,z:0,y:0,gait:0};

  private quickFrames = 0;
  private highRefresh = false;

  reset() {
    this.previous=undefined;
    this.quickFrames=0;
    this.highRefresh=false;
  }

  // Avoid toggling interpolation on/off for every slightly late RAF.
  // One dropped callback on a 90 Hz display still has a valid last step.
  pace(delta:number) {
    if (!(delta>0 && delta<.05)) this.reset();
    else {
      this.quickFrames=Math.min(4,Math.max(0,this.quickFrames+(delta<.015?1:-1)));
      if (this.quickFrames===4) this.highRefresh=true;
      if (!this.quickFrames) this.highRefresh=false;
    }
    return this.highRefresh;
  }

  /** Called immediately before the LAST physics tick of the frame. */
  begin(sim:Travel, view:string, step:number) {
    if (!walking(sim)) {this.previous=undefined; return;}
    this.previous=sim.player;
    this.view=view;
    this.x=sim.player.x;
    this.z=sim.player.z;
    this.y=sim.body.y;
    this.gait=sim.body.gait;
    this.step=step;
  }

  sample(sim:Travel, view:string, remainder:number) {
    const {player:p, body:b}=sim;
    const dx=p.x-this.x, dz=p.z-this.z, dy=b.y-this.y;
    // Entering a car, a warp, a scripted shove or a blocked step should
    // snap back to the actual state. Never reuse an earlier segment.
    if (p!==this.previous || view!==this.view || !walking(sim) ||
        !(remainder>=0 && remainder<this.step) || Math.abs(dy)>.12 ||
        !(dx*dx+dz*dz>0 && dx*dx+dz*dz<.0625) ||
        !(Math.abs(dx-b.travelX*this.step)<1e-6 && Math.abs(dz-b.travelZ*this.step)<1e-6)) {
      this.previous=undefined;
      return;
    }
    const t=remainder/this.step;
    this.pose.x=this.x+t*dx;
    this.pose.z=this.z+t*dz;
    this.pose.y=this.y+t*dy;
    this.pose.gait=this.gait+t*(b.gait-this.gait);
    return this.pose;
  }
}
