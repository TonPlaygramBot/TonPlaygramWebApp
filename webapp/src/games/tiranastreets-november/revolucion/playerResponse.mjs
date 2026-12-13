import { hasBonus, mistFactor } from './gear.mjs';
import { inMist } from './mistLight.mjs';

// Only the active player's response is sampled. The HUD and rig are readers
// of these fixed-step values, never sources of damage or action timers.
export function createResponse() {
  return {
    wet:0, mist:0, veil:0, sting:0, breath:0, haze:false, inCloud:false,
    contact:0, blocked:false, bearing:0, pulse:0
  };
}

function ease(n) {
  const t=Math.max(0,Math.min(1,n));
  return t*t*(3-2*t);
}

// Sample the incoming direction on contact. Keep the stronger reaction
// through its peak, even if a second effect resolves in the same frame.
export function contactResponse(r,dx,dz,blocked=false) {
  if (r.contact>.32 && (!r.blocked || blocked)) return;
  r.contact=blocked ? .34 : .54;
  r.blocked=blocked;
  r.bearing=Math.atan2(-dx,dz);
}

export function stepResponse(s,dt) {
  if (!(dt>0)) return;
  const r=s.feedback;
  const close=s.slip.age>=0;
  r.wet=ease(s.wet/3.6)*(close ? 1 : .54);

  // The same footprint and clearance used by the moving pickup apply
  // to the player. Exposure builds gradually and decays after leaving.
  const cloud=s.session?.mode==='free' && inMist(s);
  r.inCloud=!!cloud && !s.starMist.glove.taken;
  const mask=hasBonus(s.equipped,'mask') ? mistFactor : 1;
  if (s.session?.mode==='free') {
    // Eye and breathing tracks are independent game bonuses. The old
    // pickup still clears exposure, and the full helmet covers both.
    const c=s.session.camera;
    const exposed=r.inCloud && c.kind!=='overview';
    const eyes=exposed && !hasBonus(s.equipped,'goggles');
    const focus=exposed && !hasBonus(s.equipped,'mask');
    r.veil=eyes ? Math.min(1,r.veil+dt*2.1) : Math.max(0,r.veil-dt*1.35);
    c.focusLoad=focus ? Math.min(1,c.focusLoad+dt*1.6) : Math.max(0,c.focusLoad-dt*2.3);
  }
  const mist=Math.max(!r.haze ? ease(s.blur/1.7) : 0, r.inCloud ? 1 : 0)*mask;
  const sting=Math.max(s.contact.distress, r.haze ? ease(s.blur/1.7) : 0);
  r.sting=Math.max(sting, r.sting-dt*3.5);
  r.mist=Math.max(r.mist-dt*.96,Math.min(mist,r.mist+dt*1.65));
  r.breath=r.mist>0 ? r.breath+dt : 0;

  r.contact=Math.max(0,r.contact-dt);
  const life=r.blocked ? .34 : .54;
  r.pulse=ease((life-r.contact)/.055)*ease(r.contact/(life-.075));
}

// Keep direction, camera and dodge responsive. A damp sleeve alone has
// no cost. Overlap takes the strongest slow instead of multiplying them.
export function strideScale(s) {
  const r=s.feedback;
  const slip=s.slip.age;
  const rising=slip<0 ? 0 : .78*(1-ease((slip-.55)/.75));
  return 1-Math.max(rising,.23*r.mist,.31*r.sting,r.blocked ? 0 : .25*r.pulse);
}
