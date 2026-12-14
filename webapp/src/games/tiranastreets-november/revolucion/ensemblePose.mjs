import { officerCue } from './officerMotion.mjs';
import { arrestTime, warningTime, resistRepeat, respiteTime } from './contact.mjs';
import { lineWeight } from './responseBeat.mjs';
import { novaBraceTime } from './officerCondition.mjs';

// This layer only samples the simulation. The close rig and the instanced
// silhouettes share a clock even when a player pauses or changes camera.
const smooth = t => {
  t = Math.min(1, Math.max(0,t));
  return t*t*(3-2*t);
};

export const warningWeight = risk => smooth(risk / (warningTime / arrestTime * .56));

// Sample both participants from the same encounter. An input pulse carries
// the recoil, while the slower transfer continues through the sustained
// hold. With reduced motion, keep the held pose and skip secondary beats.
export function contestFrame(out, contact, role, calm) {
  out.hold = out.press = out.turn = out.release = 0;
  if (!contact || !role) return out;
  const player = role === 'player' || role === 'owner';
  if (player && contact.ownerId < 0) {
    if (!calm && contact.releasedId >= 0 && contact.respite > 0) {
      const age = (1-contact.respite)*respiteTime;
      out.release = smooth(age/.14) * smooth((.55-age)/.41);
    }
    return out;
  }
  const risk = player ? contact.risk : contact.marcherRisk;
  if (!risk) return out;
  const warning = warningTime/arrestTime;
  const progress = Math.min(1,Math.max(0,(risk-warning)/(1-warning)));
  out.hold = smooth((risk-warning)/.34);
  if (calm) return out;
  const pulse = player && contact.resistance > 0 ?
    Math.sin(Math.PI*smooth(contact.pressAge/resistRepeat))*(.46+.54*contact.resistance) : 0;
  const strain = player ? Math.max(contact.tug || 0,pulse) : contact.marcherTug || 0;
  out.press = Math.max(pulse, out.hold * (.24 + .76*strain));
  out.turn = out.hold * Math.sin(progress*3*Math.PI) * (.32+.68*strain);
  return out;
}

export function ensembleYaw(a) {
  const v = a.duel, action = v?.action;
  if (!Number.isFinite(v?.facing)) return a.yaw;
  const weight = action ? smooth(action.age / Math.max(.001,action.wind*.78)) :
    a.unit === 'fnsh' ? smooth((v.guard || 0) * 5) : 0;
  if (!weight) return a.yaw;
  const turn = -v.facing - a.yaw;
  return a.yaw + Math.atan2(Math.sin(turn),Math.cos(turn))*weight;
}

// The NPC fades in from locomotion rather than starting in a carry pose.
export function joinWeight(action) {
  const start = smooth(action.age / Math.max(.001,.44*action.wind));
  const end = action.age - action.wind - action.active - action.follow;
  return start * (1-smooth(end/Math.max(.001,action.recovery)));
}

// Write to a persistent per-rig scratch frame. Panel contact has a sharp
// but small initial deflection, then a slower return through the torso.
// A Nova block also shifts weight through the legs after the initial spring.
// Both countdowns belong to accepted contacts, never to a frame callback.
export function panelFrame(out, state, calm, lateral, signal = 0, carry = 0) {
  const guard = (state?.guard ?? 0) * (1-signal);
  const age = .24 - (state?.panelHit || 0);
  const spring = calm ? 0 : smooth(age/.038) * (1-smooth((age-.038)/.175));
  const brace = state?.novaBrace || 0;
  const weight = calm || !brace ? 0 : guard * smooth((novaBraceTime-brace)/.16) * smooth(brace/.36);
  const seat = calm ? 0 : Math.max(.72*weight,smooth(age/.084) * (1-smooth((age-.084)/.156)));
  const free = Math.max(signal,carry,1-smooth(guard/.20))*(1-guard);
  out.seat = seat;
  out.x = -.35*free + .025*lateral*spring;
  out.y = .77 + .34*guard - .027*seat;
  out.z = -.366 + .066*free + Math.max(.034*spring,.033*weight);
  out.yaw = .84*free + .10*lateral*spring;
  out.pitch = .041*(1-guard) + .102*spring - .044*seat - .029*weight;
  out.roll = -.056*free - .099*lateral*spring;
  return out;
}

// One scratch record per simulation identity, independent of the currently
// borrowed skeleton. No animation callbacks advance the two-person sequence.
export function streetPose() {
  return {
    sprint:0,gait:0,cycle:0,brace:0,unwind:0,settle:0,pivot:0,lateral:0,
    active:false, warn:0, advance:0, cover:0, retreat:0, fatigue:0, breath:0, beacon:0,
    pair:0, held:0, reach:0, effort:0, tug:0, span:0, yaw:0, glance:0, nod:0, lean:0
  };
}

function ease(value, target, blend) {
  const next = value + (target-value)*blend;
  return next < .001 && !target ? 0 : next;
}

export function sampleStreetPose(out, a, agents, contact, elapsed, dt, calm, beacon = 0) {
  const v = a.duel;
  const officer = a.faction === 'police';
  const partner = a.id === contact?.marcherId && !officer ? agents?.[contact.attendingId] :
    a.id === contact?.attendingId && officer ? agents?.[contact.marcherId] : null;
  const owner = officer && a.id === contact?.ownerId;
  const risk = partner ? contact.marcherRisk : 0;
  const officerReach = officer ? v?.reach : partner?.duel?.reach;
  const attention = warningWeight(risk);
  out.pair = attention;
  out.reach = attention * (officerReach || 0);
  out.effort = out.reach * (contact?.marcherEffort || 0);
  out.tug = calm ? 0 : out.reach * (contact?.marcherTug || 0);
  out.held = a.held ? smooth(a.heldTime/.35) : 0;
  out.yaw = ensembleYaw(a);
  out.span = 0;
  if (partner && attention) {
    // Both bodies look at the same contact. Limit the wrist targets to
    // the rig's reach instead of scaling bones if the two drift apart.
    const x = a.x-partner.x, z = a.z-partner.z;
    const turn = Math.atan2(x,z)-out.yaw;
    out.yaw += Math.atan2(Math.sin(turn),Math.cos(turn))*attention;
    out.span = Math.min(.59,Math.max(.27,.5*Math.hypot(x,z)));
  }
  // The only history needed is the short fade between discrete intentions.
  // Use dt rather than a fixed fraction per frame so a paused cast holds.
  const blend = 1-Math.exp(-13*dt);
  const busy = !!(v?.action || v?.fall || v?.stun || v?.panelHit || partner ||
    owner || a.id===contact?.releasedId);
  const mode = !busy && officer && !v?.withdraw ? v?.brain?.mode : '';
  // The travelling star can finish a gesture just as another animation
  // takes ownership of the same hands. Let contact and recovery win.
  out.beacon = !busy && officer && a.unit==='fnsh' && !v?.withdraw && !v?.reach &&
    !v?.guard && !a.dispersing && !a.paired && !a.held ? beacon : 0;
  out.warn = owner ? warningWeight(contact.risk) : busy || v?.guard ? 0 : ease(out.warn,mode === 'warn' ? 1 : 0,blend);
  out.advance = busy ? 0 : ease(out.advance,mode === 'approach' ? 1 : officer ? lineWeight(a,elapsed) : 0,blend);
  const cover = mode === 'cover' ? v.brain.ward?.level ?? 1 : 0;
  out.cover = busy ? 0 : ease(out.cover,cover,blend);
  out.retreat = ease(out.retreat,officer && v?.withdraw > 0 ? smooth(v.withdraw/.46) : 0,blend);
  // Free Protest uses 0..100 for both effort budgets. Keep these independent
  // of the 0..1 Story cast and never spend stamina from a render callback.
  const energy = Math.min(a.stamina ?? 100,v?.stamina ?? 100);
  out.fatigue = calm || busy ? 0 : smooth((48-energy)/40);
  out.breath = out.fatigue*Math.sin(elapsed*4.8+a.id*2.4);
  const flow = calm || busy || a.held || a.touching || a.stance || out.beacon || v?.guard ? null : a.passing;
  out.glance=flow?.glance ?? 0;
  out.nod=flow?.nod ?? 0;
  out.lean=flow?.lean ?? 0;
  out.active = Math.max(Math.abs(out.glance),out.nod,Math.abs(out.lean),out.warn,out.advance,out.cover,out.retreat,out.fatigue,out.pair,out.held,out.beacon)>.01;
  officerCue(out,a,contact,elapsed,calm);
  return out;
}
