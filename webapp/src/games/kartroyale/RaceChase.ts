import type {Vector3} from 'three';
import type {Racer, Track} from './simulation.mjs';
import {LandingResponse} from './KartMotion';

const clamp = (n:number, lo:number, hi:number) => Math.max(lo,Math.min(hi,n));
const shortest = (yaw:number) => Math.atan2(Math.sin(yaw),Math.cos(yaw));

/** Single lens budget, in vertical degrees. KartMotion already eases turbo. */
export function raceLensGain(pace:number, boost:number, draft=0) {
  return clamp(3*pace+1.25*boost-.65*draft,0,4.25);
}

/** Body-mounted eyes already inherit the full chassis travel. Let the neck
 * absorb the sharpest part once, and ignore cosmetic travel on old snapshots. */
export function cockpitHeave(r:Racer, height:number, sprung:boolean, reduced:boolean) {
  const travel=Number.isFinite(height)?height:0;
  const ride=!reduced && r.suspension ? clamp(travel*.62,-.045,.085) : 0;
  return ride-(sprung?travel:0);
}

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
  // Give the boom time to lift before the driver starts turning.
  let left=Math.min(36,8+r.speed*.72)-(1-u)*length;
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
  private slip = 0;
  private push = 0;
  private pace = 0;
  private tow = 0;
  private bend = 0;
  private airborne = 0;
  private primed = false;
  private readonly touchdown = new LandingResponse();
  bank = 0;
  fovExtra = 0;

  reset() {
    this.primed=false;
    this.bank=this.fovExtra=0;
    this.touchdown.reset();
  }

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
    const surge = reduced ? 0 : clamp(boost,0,1)*forward;
    const bend = circuit && !reduced ? nextBend(circuit,r) : 0;
    if(cut)this.touchdown.reset(r.landingImpact);
    const land=this.touchdown.sample(r,step,reduced);

    this.pace += (speed-this.pace)*smooth;
    // Draw closer as the wake builds, then pull away with the powertrain
    // when the draft pays out. No shake or discontinuity on releasing gas.
    const tow=reduced ? 0 : clamp((r.slipstream||0)/1.5,0,1)*speed;
    this.tow += (tow-this.tow)*smooth;
    this.turn += (turn-this.turn)*smooth;
    this.slip += (slip-this.slip)*smooth;
    this.push += (acceleration-this.push)*smooth;
    this.bend += (bend-this.bend)*smooth;
    this.airborne += (jump-this.airborne)*smooth;
    // Rotate into the bend before the driver turns, and compensate for part
    // of the orbit lag once steering starts. Keep the kart's nose visible
    // when it slides across its actual direction of travel.
    const lead=clamp(this.turn*.105+this.bend*.21,-.22,.22);
    const angle = yaw+this.slip*.22+lead;
    const delta=shortest(angle-this.heading);
    this.heading=angle-(cut || Math.abs(delta)>1.2 ? 0 :
      clamp(delta*Math.exp(-step*11),-.14,.14));
    this.primed=true;

    // Drop slightly on a fast straight. Lift over the driver's shoulder for
    // tight exits, so the leading kart and road markings stay visible.
    const corner=clamp(Math.abs(this.bend)*1.4+Math.abs(this.turn)*.45,0,1);
    const straight=this.pace*(1-corner);
    const braking=Math.max(0,-this.push);
    // Shorten the boom as the lens widens. A long pullback on top of the
    // wider lens made the rear axle shrink by a fifth at full throttle.
    const boom=(portrait?6.85:6.35)-.24*this.pace+.06*surge+.09*this.push-.14*this.tow;
    const height=(portrait?3.05:2.9)-.72*straight-.08*this.push+.21*corner+.09*braking
      -.54*this.airborne-.19*land;
    eye.set(kart.x-Math.sin(this.heading)*boom,kart.y+height,kart.z-Math.cos(this.heading)*boom);

    // Aim farther into the travel direction than the boom turns. This keeps
    // the nose and the exit distinct while countersteering.
    const look = this.heading+clamp(shortest(yaw-this.heading)+this.slip*.42+this.turn*.15+this.bend*.315,
      portrait?-.12:-.21,portrait?.12:.21);
    // The lens rides less of the jump than the kart. Keep the horizon
    // stable and the landing patch in frame while the chassis pitches over.
    const reach=5.6+this.pace*3.3-3.05*corner;
    target.set(kart.x+Math.sin(look)*reach,kart.y+1.02-.29*corner-.68*this.airborne-.06*land,
      kart.z+Math.cos(look)*reach);
    this.bank=this.turn*.008;
    this.fovExtra=raceLensGain(this.pace,surge,this.tow);
  }
}
