import { createCondition } from './recovery.mjs';
// A single pooled field crew covers the closest gathering. Each district
// retains its own camera positions and story between visits.
import { clearPath } from './arcadePhysics.mjs';
import { limitStep } from './crowdLights.mjs';
import { keepInLane } from './streetLayout.mjs';
import { slickScale, waterContact } from './waterCycle.mjs';

// Keep the right-hand press van clear of the forward cab and theatre trees.
export const mediaBay = Object.freeze({x:7.5, z:-4.3, yaw:Math.PI, halfWidth:1, halfDepth:2.5});
export function keepByVan(a) {
  const dz = Math.abs(a.z-mediaBay.z);
  if (dz < 3.6) a.x = Math.min(a.x,mediaBay.x-1.36+Math.max(0,dz-2.5)*1.6);
}

export function createPress() {
  const crew=[-2.5,-5.55,5.65].map((x,index)=>({
    x,z:index===0 ? -4.95 : -7.65, vx:0, vz:0, yaw:0, filming:false,
    condition:createCondition(), slipAge:-1, wet:0, rest:0, stagger:0, injury:0, immune:0,
    eyeSting:0, assigned:-1, help:0, filmTime:0, falls:0
  }));
  return { van:mediaBay, crew, focus:{x:0,z:-10}, story:'gather', hold:0 };
}

function findStory(press, s, dt) {
  const u=s.session, f=press.focus, d=s.duel;
  press.hold-=dt;
  // Briefly hold the composition across successive particles or contacts.
  if (press.hold>0) return;
  press.hold=.35;
  let effect;
  for (let i=d.effects.length-1;i>=0;i--) {
    const e=d.effects[i];
    if (e.age<.35 && e.result!=='miss') {effect=e; break;}
  }
  const wave=s.hazards.find(h=>h.type==='water' && h.age>=0);
  const helping=u.crowd.agents.find(a=>a.aiding>.05);
  const pair=u.crowd.agents.find(a=>a.touching && a.side>0);
  const light=d.light.phase==='cloud' || d.light.phase==='arrive';
  const subject=effect ?? (s.slip.age>=0 || s.contact.risk ? s.player : null) ??
    helping ?? pair ?? (light ? d.light : wave) ?? u.director.focus;
  press.story=subject===u.director.focus ? u.director.event :
    subject===helping ? 'aid' : subject===wave ? 'rain' : subject===d.light ? 'mist' : 'contact';
  f.x=subject.x;
  f.z=subject.z;
}

function giveSpace(p,a,dt) {
  const x=p.x-a.x,z=p.z-a.z,d2=x*x+z*z;
  if (d2>1.12) return;
  const d=Math.sqrt(d2);
  const push=Math.min(1,7*dt)*(.96-d);
  if (push<=0) return;
  p.x+=d ? x/d*push : push;
  p.z+=d ? z/d*push : 0;
}

// The operators record independently of the player's camera. They may
// lose a shot to a wave, stand up and find a new angle on the same beat.
export function stepPress(s,dt,effects) {
  const press=s.session.field?.press;
  if (!press || dt<=0) return;
  findStory(press,s,dt);
  const f=press.focus;
  // Frame a wave from the middle of the spray fringe. The reporter still
  // has to walk there and can slip if the foam arrives first.
  const reporterOffset=press.story==='rain' ? effects.water.width*(1+slickScale)/2 :
    2.25-.8*Math.sin(s.elapsed*.6);
  for (let i=0;i<press.crew.length;i++) {
    const p=press.crew[i];
    p.rest=Math.max(0,p.rest-dt);
    p.wet=Math.max(0,p.wet-dt);
    p.stagger=Math.max(0,p.stagger-dt*2);
    if (p.slipAge>=0 && (p.slipAge+=dt)>=1.65) p.slipAge=-1;
    for (const h of s.hazards) {
      if (h.type!=='water') continue;
      const state=waterContact(p,h,effects.water);
      if (state!=='dry') p.wet=3.6;
      if (state!=='slip' || p.rest) continue;
      p.slipAge=0;
      p.falls++;
      p.stagger=1;
      p.rest=3.3;
      p.vz=3.7;
      p.vx=(p.x-h.x)*.6;
      if (!p.immune) p.injury=7;
    }
    const down=p.slipAge>=0 || p.injury>0;
    const dx=f.x-p.x, dz=f.z-p.z;
    const side=i===2?1:-1;
    // Alternate the two sideline cameras for a closer cutaway. They
    // stay at different depths and never follow the player's controls.
    const closeUp=i && i===(1+Math.floor(s.elapsed/19)%2)
      ? Math.max(0,Math.sin((s.elapsed%19)*Math.PI/14))**2 : 0;
    const tx=i ? side*(5.45+.44*Math.sin(.76*s.elapsed+i)-3.28*closeUp) :
      Math.max(-4.85,Math.min(4.85,f.x-reporterOffset));
    const tz=Math.max(-65,Math.min(1.3,f.z+(i ? 3.3+i*.52-2.5*closeUp : 4.15)));
    const x=tx-p.x,z=tz-p.z, dist=Math.hypot(x,z);
    const speed=down || dist<.28 ? 0 : Math.min(1.7,(i ? 2.55 : 3.45)/dist);
    const blend=1-Math.exp(-(down?4:6)*dt);
    p.vx+=(x*speed-p.vx)*blend;
    p.vz+=(z*speed-p.vz)*blend;
    limitStep(p,s,dt);
    p.x+=p.vx*dt; p.z+=p.vz*dt;
    if (!down) {
      for (const a of s.session.crowd.agents) giveSpace(p,a,dt);
      for (const other of press.crew) if (other!==p) giveSpace(p,other,dt);
    }
    giveSpace(p,s.player,dt);
    keepInLane(p,s.stage,s.trucks);
    keepByVan(p);
    p.z=Math.max(-69,Math.min(2.5,p.z));
    const angle=Math.atan2(-dx,-dz)-p.yaw;
    p.yaw+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-7*dt));
    p.filming=!down && Math.cos(angle)>.76 && dist<9 && clearPath(s,p,f);
    if (p.filming) p.filmTime+=dt;
  }
}
