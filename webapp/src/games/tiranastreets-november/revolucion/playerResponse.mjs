import { blurFactor, gloveFiltersMist, hasBonus, mistFactor } from './gear.mjs';
import { inMist } from './mistLight.mjs';

// Only the active player's response is sampled. The HUD and rig are readers
// of these fixed-step values, never sources of damage or action timers.
export function createResponse() {
  return {
    wet:0, mist:0, veil:0, sting:0, breath:0, haze:false, inCloud:false,
    eyeAge:0, pepperAge:-1, pepper:0, contact:0, blocked:false, bearing:0, pulse:0
  };
}

function ease(n) {
  const t=Math.max(0,Math.min(1,n));
  return t*t*(3-2*t);
}

// One exposure per burst. The lens belongs to the player, so leaving
// the officer's reach ends the jet without instantly restoring vision.
// Allow a clear interval even if several officers act in succession.
export function pepperExposure(s) {
  if (s.feedback.pepperAge < 0 && !hasBonus(s.equipped,'mask')) s.feedback.pepperAge=0;
}

function pepperResponse(s,dt) {
  const r=s.feedback;
  if (r.pepperAge<0) return;
  const goggles=hasBonus(s.equipped,'goggles');
  // Advance the same envelope faster with goggles, including a mid-hit pickup.
  r.pepperAge+=dt/(goggles ? blurFactor : 1);
  const age=r.pepperAge;
  if (hasBonus(s.equipped,'mask') || age>=2.6) {
    r.pepperAge=-1;
    r.pepper=0;
    return;
  }
  // Leave time to see the stream leave the nozzle before the eyes close.
  r.pepper=ease((age-.08)/.19)*ease((1.9-age)/1.22)*(goggles ? .55 : 1);
}

// Sample the incoming direction on contact. Keep the stronger reaction
// through its peak, even if a second effect resolves in the same frame.
export function contactResponse(r,dx,dz,blocked=false) {
  if (r.contact>.32 && (!r.blocked || blocked)) return;
  r.contact=blocked ? .34 : .54;
  r.blocked=blocked;
  r.bearing=Math.atan2(-dx,dz);
}

// The first exposure clouds the lens for up to 2.6 seconds. Clear air
// shortens the tail. Saturating the clock prevents the same sustained
// cloud from cycling the effect once a player has regained sight.
const eyeDuration=2.6;
function eyeResponse(s,exposed,dt) {
  const r=s.feedback, p=s.session.field?.player;
  const protectedEyes=hasBonus(s.equipped,'goggles') || gloveFiltersMist(s) || p?.immune>0;
  // A short exit or a treatment must not start another vignette on
  // re-entering the same plume. The field team marks it until it clears.
  const eyes=exposed && !protectedEyes && (!p?.eyesExposed || r.eyeAge>0 && p.eyeSting>0);
  const treating=p?.eyeSting>0 && p.help>.2;
  if (eyes || r.eyeAge>0) r.eyeAge=Math.min(eyeDuration,r.eyeAge+dt);
  const remaining=eyes ? eyeDuration-r.eyeAge : 2-r.eyeAge;
  const fade=ease(remaining/1.1);
  if (protectedEyes || treating) {
    r.veil=Math.max(0,Math.min(fade,r.veil-dt*(protectedEyes ? 4 : 1.45)));
  } else if (eyes) {
    r.veil=Math.min(fade,r.veil+dt*2.1);
  } else {
    r.veil=Math.min(fade,Math.max(0,r.veil-dt*(r.eyeAge<.35 ? 2.4 : .42)));
  }
  if (!r.veil && !r.inCloud) r.eyeAge=0;
}

export function stepResponse(s,dt) {
  if (!(dt>0)) return;
  const r=s.feedback;
  pepperResponse(s,dt);
  const close=s.slip.age>=0;
  r.wet=ease(s.wet/3.6)*(close ? 1 : .54);

  // The same footprint and clearance used by the moving pickup apply
  // to the player. Exposure builds gradually and decays after leaving.
  const cloud=s.session?.mode==='free' && inMist(s);
  r.inCloud=!!cloud && !gloveFiltersMist(s);
  const masked=hasBonus(s.equipped,'mask');
  if (s.session?.mode==='free') {
    // Eye and breathing tracks are independent game bonuses. The old
    // pickup still clears exposure, and the full helmet covers both.
    const c=s.session.camera;
    const exposed=r.inCloud && c.kind!=='overview';
    const focus=exposed && !masked;
    eyeResponse(s,exposed,dt);
    c.focusLoad=focus ? Math.min(1,c.focusLoad+dt*1.6) : Math.max(0,c.focusLoad-dt*2.3);
  }
  const mist=Math.max(!r.haze ? ease(s.blur/1.7) : 0, r.inCloud ? 1 : 0)*(masked ? mistFactor : 1);
  // A blocked spray must not slow the Career motor under a clear lens.
  const sting=masked && s.session?.config?.career ? 0 :
    Math.max(s.contact.distress, r.haze ? ease(s.blur/1.7) : 0);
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
