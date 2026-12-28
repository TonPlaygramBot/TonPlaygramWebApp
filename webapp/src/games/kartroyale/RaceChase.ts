import type {Vector3} from 'three';
import type {Racer, Track} from './simulation.mjs';
import {LandingResponse} from './KartMotion';

const clamp = (n:number, lo:number, hi:number) => Math.max(lo,Math.min(hi,n));
const shortest = (yaw:number) => Math.atan2(Math.sin(yaw),Math.cos(yaw));

/** Read a chord of road ahead of the kart's own segment. Use metres, not
 * point counts, so sparsely sampled roads and the closing bend work alike.
 * Don't aim back at the centreline when a kart changes lanes. A stale
 * network projection or an off-course kart simply retains driver framing. */
function nextBend(track:Track, r:Racer):number {
  if (r.speed<4 || r.reversing || r.rollTime>0 || r.wallContact || r.collision>0) return 0;
  const points=track.points, n=points.length, i=r.index;
  const a=points[i];
  if (!a || n<3 || !Number.isFinite(r.x) || !Number.isFinite(r.z)) return 0;
  const b=points[(i+1)%n];
  const dx=b.x-a.x, dz=b.z-a.z;
  const length=Math.hypot(dx,dz);
  if (length<.001) return 0;
  const u=clamp(((r.x-a.x)*dx+(r.z-a.z)*dz)/(length*length),0,1);
  const x=a.x+u*dx, z=a.z+u*dz;
  const heading=Math.atan2(dx,dz);
  if (Math.hypot(r.x-x,r.z-z)>(a.width??track.width)*.64 ||
      Math.cos((r.velocityYaw??r.yaw)-heading)<.58) return 0;
  // About half a second of driving plus the length of the camera boom.
  let left=Math.min(31,7+r.speed*.58)-(1-u)*length;
  for(let j=1;left>0 && j<Math.min(n,48);j++){
    const p=points[(i+j)%n], q=points[(i+j+1)%n];
    const span=Math.hypot(q.x-p.x,q.z-p.z);
    if (left<=span) {
      const t=left/span;
      const vx=p.x+t*(q.x-p.x)-x, vz=p.z+t*(q.z-p.z)-z;
      const change=shortest(Math.atan2(vx,vz)-heading);
      return clamp(change,-.8,.8)*clamp((r.speed-4)/7,0,1);
    }
    left-=span;
  }
  return 0;
}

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
  private tow = 0;
  private bend = 0;
  private airborne = 0;
  private primed = false;
  private readonly touchdown = new LandingResponse();
  bank = 0;
  fovExtra = 0;

  reset() { this.primed=false; }

  pose(eye:Vector3, target:Vector3, kart:Vector3, yaw:number, r:Racer, dt:number,
      boost:number, reduced:boolean, portrait:boolean, circuit?:Track) {
    const cut = !this.primed || reduced;
    const step = Number.isFinite(dt) ? clamp(dt,0,.1) : 0;
    const smooth = cut ? 1 : 1-Math.exp(-step*8);
    const forward = clamp(r.speed/10,0,1);
    const speed = reduced ? 0 : clamp(r.speed/39,0,1);
    const turn = reduced ? 0 : clamp((r.yawRate||0)*forward,-1.4,1.4);
    const slip = (Number.isFinite(r.velocityYaw) && !reduced)
      ? clamp(shortest(r.velocityYaw-yaw),-.56,.56)*forward : 0;
    const acceleration = reduced ? 0 : clamp((r.acceleration||0)/32,-1,1);
    const jump = reduced ? 0 : clamp(r.jumpHeight||0,0,2.8);
    const surge = reduced ? 0 : clamp(boost,0,1);
    const bend = circuit && !reduced ? nextBend(circuit,r) : 0;
    if(cut)this.touchdown.reset(r.landingImpact);
    const land=this.touchdown.sample(r,step,reduced);

    this.pace += (speed-this.pace)*smooth;
    // Draw closer as the wake builds, then pull away with the powertrain
    // when the draft pays out. No shake or discontinuity on releasing gas.
    const tow=reduced ? 0 : clamp((r.slipstream||0)/1.5,0,1)*speed;
    this.tow += (tow-this.tow)*smooth;
    this.turn += (turn-this.turn)*smooth;
    this.push += (acceleration-this.push)*smooth;
    this.bend += (bend-this.bend)*smooth;
    this.airborne += (jump-this.airborne)*smooth;
    // Rotate into the bend before the driver turns, and compensate for part
    // of the orbit lag once steering starts. Keep the kart's nose visible
    // when it slides across its actual direction of travel.
    const lead=clamp(this.turn*.105+this.bend*.21,-.22,.22);
    const angle = yaw+slip*.27+lead;
    const delta=shortest(angle-this.heading);
    this.heading=angle-(cut || Math.abs(delta)>1.2 ? 0 :
      clamp(delta*Math.exp(-step*11),-.14,.14));
    this.primed=true;

    // Drop slightly on a fast straight. Lift over the driver's shoulder for
    // tight exits, so the leading kart and road markings stay visible.
    const corner=clamp(Math.abs(this.bend)*1.4+Math.abs(this.turn)*.45,0,1);
    const straight=this.pace*(1-corner);
    const braking=Math.max(0,-this.push);
    const boom=(portrait?6.85:6.35)+.72*corner+.52*surge+.29*this.push-.38*this.tow;
    const height=(portrait?3.05:2.9)-.51*straight-.12*this.push+.66*corner+.13*braking
      -.54*this.airborne-.19*land;
    eye.set(kart.x-Math.sin(this.heading)*boom,kart.y+height,kart.z-Math.cos(this.heading)*boom);

    const look = this.heading+clamp(shortest(yaw-this.heading)+this.turn*.15+this.bend*.315,
      portrait?-.12:-.21,portrait?.12:.21);
    // The lens rides less of the jump than the kart. Keep the horizon
    // stable and the landing patch in frame while the chassis pitches over.
    const reach=5.6+this.pace*3.3-2.25*corner;
    target.set(kart.x+Math.sin(look)*reach,kart.y+1.02-.68*this.airborne-.06*land,
      kart.z+Math.cos(look)*reach);
    this.bank=this.turn*.013;
    this.fovExtra=surge*4.1+straight*1.7+corner*(portrait?3:1.5)-this.tow*1.6;
  }
}
