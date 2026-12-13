import type {Vector3} from 'three';
import type {Racer} from './simulation.mjs';

const clamp = (n:number, lo:number, hi:number) => Math.max(lo,Math.min(hi,n));
const shortest = (yaw:number) => Math.atan2(Math.sin(yaw),Math.cos(yaw));

/**
 * Dampen the boom relative to the kart. Smoothing the camera's world position
 * made every second of filter lag add speed × lag metres to its distance.
 * Only orbit and load transfer lag now, so the kart keeps its size in portrait.
 */
export class RaceChase {
  private heading = 0;
  private turn = 0;
  private push = 0;
  private pace = 0;
  private airborne = 0;
  private primed = false;
  bank = 0;
  fovExtra = 0;

  reset() { this.primed=false; }

  pose(eye:Vector3, target:Vector3, kart:Vector3, yaw:number, r:Racer, dt:number,
      boost:number, reduced:boolean, portrait:boolean) {
    const cut = !this.primed || reduced;
    const step = clamp(dt,0,.1);
    const smooth = cut ? 1 : 1-Math.exp(-step*8);
    const forward = clamp(r.speed/10,0,1);
    const speed = reduced ? 0 : clamp(r.speed/39,0,1);
    const turn = reduced ? 0 : clamp((r.yawRate||0)*forward,-1.4,1.4);
    const slip = (Number.isFinite(r.velocityYaw) && !reduced)
      ? clamp(shortest(r.velocityYaw-yaw),-.56,.56)*forward : 0;
    const acceleration = reduced ? 0 : clamp((r.acceleration||0)/32,-1,1);
    const jump = reduced ? 0 : clamp(r.jumpHeight||0,0,2.8);
    const surge = reduced ? 0 : clamp(boost,0,1);

    this.pace += (speed-this.pace)*smooth;
    this.turn += (turn-this.turn)*smooth;
    this.push += (acceleration-this.push)*smooth;
    this.airborne += (jump-this.airborne)*smooth;
    const angle = yaw+slip*.33;
    // An authoritative reset or camera switch never orbits through the kart.
    const delta=shortest(angle-this.heading);
    this.heading=angle-(cut || Math.abs(delta)>1.2 ? 0 :
      clamp(delta*Math.exp(-step*11),-.14,.14));
    this.primed=true;

    const boom=(portrait?7.45:6.8)+.36*this.pace+.44*surge+.28*this.push;
    const height=(portrait?3.36:3.1)+.22*this.pace-.14*this.push-.27*this.airborne;
    eye.set(kart.x-Math.sin(this.heading)*boom,kart.y+height,kart.z-Math.cos(this.heading)*boom);

    // Read a little into the bend without steering the vehicle. Bound the
    // composition in tight drifts where the nose and travel headings diverge.
    const look = this.heading+clamp(shortest(yaw-this.heading)+this.turn*.105,
      portrait?-.12:-.21,portrait?.12:.21);
    const reach=5.4+this.pace*1.35;
    target.set(kart.x+Math.sin(look)*reach,kart.y+1.02-.39*this.airborne,
      kart.z+Math.cos(look)*reach);
    this.bank=this.turn*.013;
    this.fovExtra=surge*2.6;
  }
}
