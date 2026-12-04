import * as T from 'three';
import type { Racer } from './simulation.mjs';
import {landingPuffCount,landingPuffPose} from './landingTyreVfx.mjs';
const COUNT = 192;
/** One GPU draw, bounded storage, no meshes or textures allocated per frame. */
export class TyreSmoke {
  private positions = new Float32Array(COUNT * 3);
  private alpha = new Float32Array(COUNT);
  private size = new Float32Array(COUNT);
  private age = new Float32Array(COUNT).fill(10);
  private velocity = new Float32Array(COUNT * 3);
  private exhaust = new Float32Array(COUNT);
  private cursor = 0;
  private clock = 0;
  private airborne = new Set<string>();
  private landing = new Uint8Array(COUNT);
  private credits = new Map<string, number>();
  private geometry = new T.BufferGeometry();
  private material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { pixelScale: { value: 500 } },
    vertexShader: `attribute float opacity; attribute float size; attribute float exhaust; varying float a; varying float e;
      uniform float pixelScale;
      void main(){a=opacity;e=exhaust;vec4 p=modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(size*pixelScale/max(1.,-p.z),1.,90.);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying float a; varying float e; void main(){vec2 p=gl_PointCoord*2.-1.;
      float d=length(p);float edge=1.-smoothstep(.12,1.,d);
      float wisps=.82+.18*sin(p.x*12.+p.y*7.);
      gl_FragColor=vec4(mix(vec3(.72,.74,.75),vec3(.46,.57,.64),e),a*edge*edge*wisps);}`
  });
  readonly mesh: T.Points;
  constructor(private reducedMotion = false) {
    this.geometry.setAttribute('exhaust', new T.BufferAttribute(this.exhaust, 1).setUsage(T.DynamicDrawUsage));
    this.geometry.setAttribute(
      'position',
      new T.BufferAttribute(this.positions, 3).setUsage(T.DynamicDrawUsage)
    );
    this.geometry.setAttribute(
      'opacity',
      new T.BufferAttribute(this.alpha, 1).setUsage(T.DynamicDrawUsage)
    );
    this.geometry.setAttribute(
      'size',
      new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage)
    );
    this.mesh = new T.Points(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }
  update(dt: number, racers: Racer[]) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    this.clock += dt;
    const present = new Set(racers.map((r) => r.id));
    for (const id of this.credits.keys())
      if (!present.has(id)) this.credits.delete(id);
    for (const id of this.airborne)
      if (!present.has(id)) this.airborne.delete(id);
    for (const r of racers) {
      const count = landingPuffCount(this.airborne.has(r.id), r, this.reducedMotion);
      if (r.airborne === true) this.airborne.add(r.id);
      else this.airborne.delete(r.id);
      for (let j = 0; j < count; j++) {
        const i = this.cursor++ % COUNT, k = i * 3;
        const [x,y,z,vx,vy,vz] = landingPuffPose(r,j);
        this.positions[k]=x; this.positions[k+1]=y; this.positions[k+2]=z;
        this.velocity[k]=vx; this.velocity[k+1]=vy; this.velocity[k+2]=vz;
        this.exhaust[i]=0; this.landing[i]=1; this.age[i]=0;
      }
      const boosting = r.speed > 3 && !r.braking && (r.boosting === true ||
        (r.throttle > .1 && (r.turbo > 0 || r.input?.boost && r.boost > 1)));
      const smoking =
        !r.retired &&
        !r.finished &&
        !r.disconnected &&
        !(r.rollTime > 0) &&
        !r.airborne &&
        (boosting || (r.drifting && Math.abs(r.speed) > 8) ||
          (r.acceleration < -15 && Math.abs(r.speed) > 5) ||
          r.health < 25);
      let credit = smoking ? (this.credits.get(r.id) || 0) + dt * (r.drifting ? 30 : 22) : 0;
      while (credit >= 1) {
        credit--;
        const i = this.cursor++ % COUNT,
          side = i % 2 ? 1 : -1;
        const s = Math.sin(r.yaw),
          c = Math.cos(r.yaw),
          k = i * 3;
        const electric = ['photon', 'vortex', 'aegis'].includes(r.kartId);
        const exhaust = boosting && !r.drifting && !electric;
        this.exhaust[i] = Number(exhaust);
        this.landing[i] = 0;
        this.positions[k] = r.x + c * (exhaust ? .36 : side * .80) - s * (exhaust ? 1.28 : .78);
        this.positions[k + 1] = (r.groundY||0)+(r.jumpHeight||0)+(exhaust ? .53 : .15) + (r.suspension?.height || 0);
        this.positions[k + 2] = r.z - s * (exhaust ? .36 : side * .80) - c * (exhaust ? 1.28 : .78);
        this.velocity[k] = -s * r.speed * 0.06 + Math.sin(i * 2.4) * 0.25;
        this.velocity[k + 1] = 0.4 + (i % 5) * 0.06;
        this.velocity[k + 2] = -c * r.speed * 0.06;
        this.age[i] = 0;
      }
      this.credits.set(r.id, credit);
    }
    for (let i = 0; i < COUNT; i++) {
      this.age[i] += dt;
      const age = this.age[i],
        k = i * 3;
      const isLanding=this.landing[i]===1, life=isLanding ? .48 : 1.35;
      this.alpha[i] = age < life ? Math.min(1, age * (isLanding ? 24 : 12)) * (1 - age / life) * (isLanding ? .60 : .48) : 0;
      this.size[i] = isLanding ? .18 + Math.min(age,life)*1.1 : .22 + Math.min(age,life)*.75;
      if (this.alpha[i] > 0)
        for (let j = 0; j < 3; j++)
          this.positions[k + j] += this.velocity[k + j] * dt;
    }
    for (const key of ['position', 'opacity', 'size', 'exhaust'])
      this.geometry.attributes[key].needsUpdate = true;
  }
  clear() {
    this.age.fill(10);
    this.alpha.fill(0);
    this.geometry.attributes.opacity.needsUpdate = true;
    this.credits.clear();
    this.airborne.clear();
  }
  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
