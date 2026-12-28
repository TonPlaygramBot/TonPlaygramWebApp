import {roadLampGLSL,type RaceHeadlights} from './RaceHeadlights';
import * as T from 'three';
import type { Racer } from './simulation.mjs';
import {racingRearWheelContacts,racingSprayEnergy,racingTyreSlip,racingTyresDown,type ContactMap} from './raceWetContact.mjs';
import {landingPuffCount,landingPuffPose} from './landingTyreVfx.mjs';
import {rollingKart} from './KartMotion';
const COUNT = 192;
type SmokeKind = 0 | 1 | 2; // contact haze, hot exhaust, damaged engine
const amount=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
const finite=(x:number|undefined,fallback=0)=>Number.isFinite(x)?x!:fallback;
const electric=new Set(['photon','vortex','aegis','ion-02','forge-06']);
/** Arcade visual cues only; no change to terrain, forces or state. */
export function kartSmokeCue(r:Racer,reduced=false,slip=racingTyreSlip(r)):{kind:SmokeKind,rate:number}|null{
  if(!racingTyresDown(r))return null;
  if(![r.x,r.z,r.yaw,r.speed].every(Number.isFinite))return null;
  const boosted=r.speed>3&&!r.braking&&(r.boosting===true||
    finite(r.throttle)>.1&&(finite(r.turbo)>0||r.input?.boost&&finite(r.boost)>1));
  const scale=reduced?.35:1;
  if(slip>0)return {kind:0,rate:(10+23*slip)*scale};
  if(finite(r.health,100)<25)return {kind:2,rate:(6+amount((25-r.health)*.29,0,7))*scale};
  if(boosted&&!electric.has(r.kartId))return {kind:1,rate:18*scale};
  return null;
}
/** One GPU draw, bounded storage, no meshes or textures allocated per frame. */
export class TyreSmoke {
  private positions = new Float32Array(COUNT * 3);
  private alpha = new Float32Array(COUNT);
  private size = new Float32Array(COUNT);
  private age = new Float32Array(COUNT).fill(10);
  private velocity = new Float32Array(COUNT * 3);
  private kind = new Float32Array(COUNT);
  private seeds = Float32Array.from({length: COUNT}, (_,i) => ((i*31+7)%127)/127);
  private cursor = 0;
  private airborne = new Set<string>();
  private rolling = new Set<string>();
  private sprayEnergy = new Float32Array(COUNT);
  private landing = new Uint8Array(COUNT);
  private credits = new Map<string, number>();
  private drySide = new Map<string, number>();
  private wetCredits = new Map<string,[number,number]>();
  private wetTyres = new Map<string,number>();
  private geometry = new T.BufferGeometry();
  private material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { pixelScale: { value: 500 } },
    vertexShader: `attribute float opacity; attribute float size; attribute float kind; attribute float seed;
      varying float a; varying float e; varying float noiseSeed;
      uniform float pixelScale;
      void main(){a=opacity;e=kind;noiseSeed=seed;vec4 p=modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(size*pixelScale/max(1.,-p.z),1.,90.);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying float a; varying float e; varying float noiseSeed;
      void main(){if(a<=0.)discard; vec2 p=gl_PointCoord*2.-1.;
      float t=noiseSeed*6.283;vec2 q=vec2(cos(t)*p.x-sin(t)*p.y,sin(t)*p.x+cos(t)*p.y);
      if(e>2.5){
       float edge=1.-smoothstep(.05,1.,length(q*vec2(.66,1.5)));
       gl_FragColor=vec4(vec3(.84,.84,.81),a*edge*edge);return;
      }
      float wisps=.83+.11*sin(q.x*14.+q.y*8.+t)+.06*sin(q.y*17.-q.x*12.+t*2.);
      float edge=1.-smoothstep(.08,1.,length(q*vec2(1.,1.12))+.14*(1.-wisps));
      vec3 color=e>1.5?vec3(.25,.27,.28):e>.5?vec3(.51,.59,.63):vec3(.72,.73,.73);
      gl_FragColor=vec4(color,a*edge*edge*wisps);}`
  });
  readonly mesh: T.Points;
  constructor(private reducedMotion = false, lamps?:RaceHeadlights) {
    if(lamps) {
      const m=this.material;
      m.uniforms.rrLamp=lamps.lamp;
      m.uniforms.rrRange=lamps.range;
      m.vertexShader=roadLampGLSL+'\nvarying float rrLit;\n'+m.vertexShader.replace('a=opacity;',
        'rrLit=kind>2.5 && opacity>0. ? rrLampWeight(position.xz) : 0.; a=opacity;');
      m.fragmentShader='varying float rrLit;\n'+m.fragmentShader.replace('vec3(.84,.84,.81),a*edge*edge',
        'mix(vec3(.84,.84,.81),vec3(1.,.97,.88),rrLit),min(1.,a*(1.+.55*rrLit))*edge*edge');
    }
    this.geometry.setAttribute('kind', new T.BufferAttribute(this.kind, 1).setUsage(T.DynamicDrawUsage));
    this.geometry.setAttribute('seed', new T.BufferAttribute(this.seeds, 1));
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
    this.setRange(0, 0);
  }
  private setRange(start: number, count: number) {
    this.geometry.setDrawRange(start, count);
    this.mesh.visible = count > 0;
  }
  update(dt: number, racers: Racer[], wetSurface?:(x:number,z:number)=>number, patches?:ContactMap) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    const startCursor = this.cursor;
    const present = new Set(racers.map((r) => r.id));
    for (const id of this.credits.keys())
      if (!present.has(id)) {this.credits.delete(id);this.drySide.delete(id);}
    for(const id of this.wetCredits.keys())if(!wetSurface||!present.has(id)){
      this.wetCredits.delete(id);this.wetTyres.delete(id);
    }
    for (const id of this.airborne)
      if (!present.has(id)) this.airborne.delete(id);
    for (const id of this.rolling)
      if (!present.has(id)) this.rolling.delete(id);
    for (const r of racers) {
      if(rollingKart(r)){
        this.rolling.add(r.id);
        this.credits.delete(r.id);this.drySide.delete(r.id);
        this.airborne.delete(r.id);
        this.wetCredits.delete(r.id);this.wetTyres.delete(r.id);
        continue;
      }
      // Consume the transition once, even on repeated network snapshots.
      // A wet landing uses the normal splash below instead of dry smoke.
      const recovered=this.rolling.delete(r.id);
      const down=racingTyresDown(r);
      const dust=recovered && down && !this.reducedMotion && r.speed>4;
      const count = !down?0:dust?4:landingPuffCount(this.airborne.has(r.id), r, this.reducedMotion);
      const slip=racingTyreSlip(r);
      const wheels=patches?patches.get(r.id):(wetSurface||slip||count)?racingRearWheelContacts(r,wetSurface,4):null;
      if (r.airborne === true) this.airborne.add(r.id);
      else this.airborne.delete(r.id);
      for (let j = 0; j < count; j++) {
        const patch=wheels?.[j%2];
        if(!patch)continue;
        const i = this.cursor++ % COUNT, k = i * 3;
        const [,,,vx,vy,vz] = landingPuffPose(r,j);
        // Preserve the seed sequence across mixed wet/dry touchdowns.
        if(patch.depth){
          this.age[i]=10;this.landing[i]=0;
          continue;
        }
        this.positions[k]=patch.x; this.positions[k+1]=patch.y+.02; this.positions[k+2]=patch.z;
        this.velocity[k]=vx; this.velocity[k+1]=vy; this.velocity[k+2]=vz;
        this.kind[i]=0; this.landing[i]=1; this.age[i]=0;
      }
      let wet=0;
      if(wetSurface&&wheels&&down&&Math.abs(r.speed)>=6){
        let amounts=this.wetCredits.get(r.id);
        if(!amounts){amounts=[0,0];this.wetCredits.set(r.id,amounts);}
        const old=this.wetTyres.get(r.id)||0,sin=Math.sin(r.yaw),cos=Math.cos(r.yaw);
        const speed=Math.min(65,Math.abs(r.speed)),travel=Math.sign(r.speed);
        const lateral=amount(r.speed*Math.sin(finite(r.velocityYaw,r.yaw)-r.yaw),-12,12);
        for(let j=0;j<wheels.length;j++){
          const {x,y,z,side,depth}=wheels[j];
          if(!depth){amounts[j]=0;continue;}
          const bit=1<<j;
          wet|=bit;
          const energy=racingSprayEnergy(speed,depth,slip);
          const entry=(old&bit)||this.reducedMotion?0:energy>.4?2:1;
          const credit=amounts[j]+dt*(4+22*energy)*(this.reducedMotion?.32:1);
          const shots=Math.min(this.reducedMotion?1:3,Math.floor(credit));
          amounts[j]=credit-Math.floor(credit);
          for(let q=0;q<Math.max(shots,entry);q++){
            const i=this.cursor++%COUNT,k=i*3,seed=this.seeds[i];
            this.kind[i]=3;this.landing[i]=0;this.age[i]=0;
            this.sprayEnergy[i]=energy;
            this.positions[k]=x;this.positions[k+1]=y+.025;this.positions[k+2]=z;
            // A low lateral fan follows each sidewall. Slip sweeps the
            // droplets away from the direction the contact is sliding.
            const outside=side*(.55+energy*(1.65+seed))-.048*lateral;
            const behind=travel*(.48+speed*(.045+.048*energy)*(1-.25*slip));
            this.velocity[k]=cos*outside-sin*behind;
            this.velocity[k+1]=.92+energy*1.16+seed*.36;
            this.velocity[k+2]=-sin*outside-cos*behind;
          }
        }
        this.wetTyres.set(r.id,wet);
      }else if(this.wetCredits.has(r.id)){
        this.wetCredits.delete(r.id);this.wetTyres.delete(r.id);
      }
      const cue=kartSmokeCue(r,this.reducedMotion,slip);
      const contact=cue?.kind===0;
      const dry=contact&&wheels?Number(!wheels[0].depth)+Number(!wheels[1].depth):0;
      let credit=cue?(this.credits.get(r.id)||0)+dt*cue.rate*(contact?dry*.5:1):0;
      while(cue&&credit>=1){
        credit--;
        const i=this.cursor++%COUNT, k=i*3;
        const sin=Math.sin(r.yaw),cos=Math.cos(r.yaw);
        this.kind[i]=cue.kind;this.landing[i]=0;this.age[i]=0;
        let side=i%2?1:-1;
        if(contact&&wheels){
          // Alternate per kart, independent of the shared particle cursor.
          const j=dry===1?Number(!!wheels[0].depth):this.drySide.get(r.id)||0;
          const point=wheels[j];
          this.drySide.set(r.id,1-j);
          side=point.side;
          this.positions[k]=point.x;this.positions[k+1]=point.y+.02;this.positions[k+2]=point.z;
        }else{
          const mountX=amount(finite(r.bodyWidth,1.48)*.43,.38,.82)*(cue.kind===1?.46:.36);
          const mountZ=amount(finite(r.bodyLength,2)*.5,.7,1.5)*(cue.kind===1?.91:.51);
          this.positions[k]=r.x+cos*mountX-sin*mountZ;
          this.positions[k+1]=finite(r.groundY)+finite(r.jumpHeight)+(cue.kind===1?.44:.47);
          this.positions[k+2]=r.z-sin*mountX-cos*mountZ;
        }
        const movement=finite(r.velocityYaw,r.yaw),speed=amount(r.speed,-75,75),spread=.35+this.seeds[i]*.4;
        this.velocity[k]=-Math.sin(movement)*speed*.046+cos*side*spread;
        this.velocity[k+1]=(contact?.28:cue.kind===1?.43:.66)+this.seeds[i]*.24;
        this.velocity[k+2]=-Math.cos(movement)*speed*.046-sin*side*spread;
      }
      this.credits.set(r.id, credit);
    }
    // Even a quiet frame must track landings, wet entries and fractional emission credit.
    const emitted = this.cursor !== startCursor;
    if (!emitted && this.geometry.drawRange.count === 0) return;
    let first = COUNT, last = -1;
    for (let i = 0; i < COUNT; i++) {
      this.age[i] += dt;
      const age = this.age[i],
        k = i * 3;
      const isLanding=this.landing[i]===1, damage=this.kind[i]===2, spray=this.kind[i]===3;
      const energy=this.sprayEnergy[i];
      const life=spray?.14+energy*.23+this.seeds[i]*.065:isLanding?.48:damage?1.42:.92+this.seeds[i]*.30;
      this.alpha[i]=age<life?Math.min(1,age*(spray?40:isLanding?24:12))*(1-age/life)*(spray?.36+.42*energy:isLanding?.60:damage?.49:.36):0;
      this.size[i]=(spray?.052+.06*energy:isLanding?.18:damage?.20:.15)+Math.min(age,life)*(spray?.39:isLanding?1.1:damage?.64:.77);
      if(spray&&age<life)this.velocity[k+1]-=9.81*dt;
      if (this.alpha[i] > 0) {
        if (first === COUNT) first = i;
        last = i;
        for (let j = 0; j < 3; j++)
          this.positions[k + j] += this.velocity[k + j] * dt;
      }
    }
    if (last < 0) {
      this.setRange(0, 0);
      return;
    }
    // Keep slot order for blending and seed selection, including across a wrap.
    this.setRange(first, last - first + 1);
    const attributes = this.geometry.attributes;
    attributes.position.needsUpdate = true;
    attributes.opacity.needsUpdate = true;
    attributes.size.needsUpdate = true;
    if (emitted) attributes.kind.needsUpdate = true;
  }
  clear() {
    this.age.fill(10);
    this.alpha.fill(0);
    this.setRange(0, 0);
    this.credits.clear();this.wetCredits.clear();this.wetTyres.clear();
    this.airborne.clear();this.rolling.clear();this.drySide.clear();
  }
  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
