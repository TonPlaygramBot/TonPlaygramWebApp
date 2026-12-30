import { sprayTiming } from './sprayTiming.mjs';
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

// Turn the rendered officer towards the player along the shorter arc.
// Both on-foot patrols and the standing ranks keep their walking heading.
export function sprayYaw(yaw, officer, player, age) {
  const {raise,emit,lower}=sprayTiming;
  const amount=smooth(1+age/raise)*(1-smooth((age-emit)/lower));
  const turn=Math.atan2(officer.x-player.x,officer.z-player.z)-yaw;
  return yaw+Math.atan2(Math.sin(turn),Math.cos(turn))*amount;
}

export const warningWeight = risk => smooth(risk / (warningTime / arrestTime * .56));

// Sample both participants from the same encounter. An input pulse carries
// the recoil, while the slower transfer continues through the sustained
// hold. With reduced motion, keep the held pose and skip secondary beats.
/** @param {{id:number, hold:number, press:number, turn:number, finish:number}} [previous] */
export function contestFrame(out, contact, role, calm, previous = undefined) {
  out.hold = out.press = out.turn = out.release = out.finish = 0;
  if (!contact || !role) return out;
  const player = role === 'player' || role === 'owner';
  if (player && contact.ownerId < 0) {
    if (!calm && contact.releasedId >= 0 && contact.respite > 0) {
      const age = (1-contact.respite)*respiteTime;
      // A separation may start during the warning or at full extension.
      // Carry the last visible pose through the opening of the hands.
      const from = previous?.id===contact.releasedId ? previous : null;
      const open = smooth(age/.14), fade = smooth((.55-age)/.41);
      out.hold = fade * (open+(1-open)*(from?.hold ?? 1));
      out.press = (1-open)*(from?.press ?? .24);
      out.turn = (1-open)*(from?.turn ?? 0);
      out.finish = (1-open)*(from?.finish ?? 0);
      out.release = open * fade;
    }
    return out;
  }
  const risk = player ? contact.risk : contact.marcherRisk;
  if (!risk) return out;
  const warning = warningTime/arrestTime;
  const progress = Math.min(1,Math.max(0,(risk-warning)/(1-warning)));
  out.hold = smooth((risk-warning)/.34);
  out.finish = player ? smooth((risk-.84)/.16) : 0;
  const pulse = !calm && player && contact.resistance > 0 ?
    Math.sin(Math.PI*smooth(contact.pressAge/resistRepeat))*(.46+.54*contact.resistance) : 0;
  const strain = player ? Math.max(contact.tug || 0,pulse) : contact.marcherTug || 0;
  const effort = calm ? 0 : 1-out.finish;
  out.press = effort * Math.max(pulse, out.hold * (.24 + .76*strain));
  out.turn = effort * out.hold * Math.sin(progress*3*Math.PI) * (.32+.68*strain);
  if (previous && role==='player') {
    previous.id=contact.ownerId;
    previous.hold=out.hold;
    previous.press=out.press;
    previous.turn=out.turn;
    previous.finish=out.finish;
  }
  return out;
}

// Return the torso along the same shortest arc as the hands. Waiting for
// the action to disappear snaps the whole body to its walking direction.
function actionBlend(action, lead) {
  const start = smooth(action.age / Math.max(.001,lead*action.wind));
  if (!action.recovery) return start;
  const end = action.age-action.wind-action.active-action.follow;
  return start*(1-smooth(end/action.recovery));
}

export function ensembleYaw(a) {
  const v = a.duel, action = v?.action;
  if (!Number.isFinite(v?.facing)) return a.yaw;
  const guard = a.unit === 'fnsh' ? smooth((v.guard || 0)*5) : 0;
  const weight = action ? Math.max(guard,actionBlend(action,.78)) : guard;
  if (!weight) return a.yaw;
  const turn = -v.facing - a.yaw;
  return a.yaw + Math.atan2(Math.sin(turn),Math.cos(turn))*weight;
}

// The NPC fades in from locomotion rather than starting in a carry pose.
export function joinWeight(action) {
  return actionBlend(action,.44);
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
    panic:0,flinchBeat:0,extinguisher:false,fireAim:0,fireSpray:0,
    sprint:0,gait:0,cycle:0,brace:0,unwind:0,settle:0,pivot:0,lateral:0,
    care:0, temple:0, limp:0, assist:0, assistSpan:0, assistSide:0, collapsed:0,
    custodyPose:/** @type {import('./custody.mjs').CustodyPose|null} */(null),
    dropped:false, limping:false, escort:false, supportGrip:0, link:-1, inside:0, duck:0, passage:false,
    legHit:/** @type {import('./arcadePhysics.mjs').LegHit|null} */(null),
    bend:0, hop:0, plant:0, compress:0,
    partnerId:-1, pairTime:0, pairYaw:0, pairEffort:0,
    active:false, warn:0, advance:0, cover:0, retreat:0, fatigue:0, breath:0, beacon:0,
    pair:0, held:0, reach:0, effort:0, tug:0, span:0, yaw:0, glance:0, nod:0, lean:0
  };
}

// The final .74 seconds are reserved for the patient to rise alone.
function gripFade(person) {
  const remaining=person?.extraction || person?.knockedOut;
  return remaining ? smooth((remaining-.74)/.35) : person?.limping ? 1 : 0;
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
  // Completion clears both IDs at once. Only a confirmed detention carries
  // the last shared pose into the exit. Cancelling, falling or borrowing a
  // rig for a different actor must never start an arrest animation.
  const continuing = !calm && !partner && !owner && out.partnerId>=0 &&
    a.state!=='stumble' && a.state!=='recover' && !(a.slipAge>=0) &&
    !v?.action && !v?.fall && (officer ? agents?.[out.partnerId]?.held : a.held);
  const exit = continuing ? 1-smooth((elapsed-out.pairTime)/.36) : 0;
  out.pair = attention || exit;
  out.reach = exit || attention * (officerReach || 0);
  out.effort = out.reach * (exit ? out.pairEffort : contact?.marcherEffort || 0);
  out.tug = calm || exit ? 0 : out.reach * (contact?.marcherTug || 0);
  out.held = a.held ? smooth(a.heldTime/.35)*(1-exit) : 0;
  out.yaw = ensembleYaw(a);
  if (partner && attention) {
    // Both bodies look at the same contact. Limit the wrist targets to
    // the rig's reach instead of scaling bones if the two drift apart.
    const x = a.x-partner.x, z = a.z-partner.z;
    const turn = Math.atan2(x,z)-out.yaw;
    out.yaw += Math.atan2(Math.sin(turn),Math.cos(turn))*attention;
    out.span = Math.min(.59,Math.max(.27,.5*Math.hypot(x,z)));
    out.partnerId = out.reach ? partner.id : -1;
    out.pairTime = elapsed;
    out.pairYaw = out.yaw;
    out.pairEffort = out.effort;
  } else if (exit) {
    const turn = out.pairYaw-out.yaw;
    out.yaw += Math.atan2(Math.sin(turn),Math.cos(turn))*exit;
  } else {
    out.partnerId = -1;
    out.span = 0;
  }
  // Ease discrete intentions with dt so a paused cast holds.
  const blend = 1-Math.exp(-13*dt);
  const patient=a.evac && agents?.[a.evac.patient];
  out.dropped=!!(a.equipmentDropped || a.knockedOut);
  out.limping=!!a.limping;
  out.legHit=out.limping ? a.legHit ?? null : null;
  out.duck=a.duck || 0;
  out.passage=!!a.boarding;
  out.escort=!!patient?.limping;
  out.collapsed=a.knockedOut ? smooth((1.3-v.fall)/.42)*smooth(v.fall/.68) : 0;
  const release=gripFade(patient);
  out.assist=patient ? smooth(a.evac.grip)*release : 0;
  out.supportGrip=out.limping ? smooth(a.supportGrip || 0)*gripFade(a) : 0;
  const partnerInAid=out.assist ? patient : out.supportGrip ? agents?.[a.crew?.[0]] : null;
  out.link=partnerInAid?.id ?? -1;
  out.assistSpan=out.assistSide=out.inside=0;
  if (partnerInAid) {
    const x=a.x-partnerInAid.x, z=a.z-partnerInAid.z;
    // A walking pair travels shoulder-to-shoulder. The two rescuers of a
    // seated patient instead turn inward and take opposite upper arms.
    if (out.assist) {
      const turn=(out.escort ? patient.yaw : Math.atan2(x,z))-out.yaw;
      out.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*out.assist;
    }
    const c=Math.cos(out.yaw),sn=Math.sin(out.yaw);
    out.inside=Math.sign(-x*c+z*sn) || 1;
    if (out.escort || out.limping) {
      out.assistSide=-x*c+z*sn;
      out.assistSpan=x*sn+z*c;
    } else {
      const arm=Math.sign(x*Math.cos(patient.yaw)-z*Math.sin(patient.yaw))*.31;
      const dx=arm*Math.cos(patient.yaw)-.075*Math.sin(patient.yaw)-x;
      const dz=-arm*Math.sin(patient.yaw)-.075*Math.cos(patient.yaw)-z;
      out.assistSide=dx*c-dz*sn;
      out.assistSpan=Math.min(.66,Math.max(.32,-dx*sn-dz*c));
    }
  }
  const busy = !!(a.custodyPose || a.boarding || a.evac || a.limping || out.dropped || v?.action || v?.fall || v?.stun || v?.panelHit || partner ||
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
  // Passers already look at their neighbour. Yield to that cue and any
  // care animation before leading an ordinary turn with the upper body.
  const turn=flow && !a.aiding && !a.receiving && !a.injury &&
    !a.eyeSting && !a.helper && !a.paired && a.state!=='react' ? a.gait?.turn ?? 0 : 0;
  out.glance=Math.max(-.65,Math.min(.65,(flow?.glance ?? 0)+.49*turn));
  out.nod=flow?.nod ?? 0;
  out.lean=Math.max(-1,Math.min(1,(flow?.lean ?? 0)-.42*turn));
  // Look first, then nod as the arm rises. Passing and care already have
  // a subject, and reduced motion retains just the raised hand.
  if (flow && !flow.remaining && a.answerAt>=0 && !a.aiding && !a.receiving &&
      !a.injury && !a.eyeSting && !a.paired && !a.scattered && a.state!=='react') {
    const age=elapsed-a.answerAt;
    const look=smooth((age+.13)/.22)*(1-smooth((age-.19)/.57));
    out.glance+=(a.answerTurn-out.glance)*look;
    out.nod+=.145*smooth(age/.15)*(1-smooth((age-.15)/.32));
  }
  // Fleeing marchers briefly check over one shoulder. Phase comes from the
  // person, speed from the gait, never from the camera or a borrowed rig.
  // The head leads the torso. A foot plant, pass or impact has precedence.
  if (flow && !officer && a.pyramidRunning && a.gait?.run && !a.helper && !a.paired &&
      !a.aiding && !a.receiving && !a.injury && !a.eyeSting && !a.condition?.remaining &&
      !a.rescue && !flow.remaining && !v?.reaction && !v?.reach && a.slipAge<0 &&
      a.state!=='react' && a.state!=='stumble' && a.state!=='recover') {
    const age=(elapsed+a.phase*1.37)%3.8;
    const look=a.gait.run*a.gait.stride*smooth(age/.29)*(1-smooth((age-.45)/.43));
    const side=a.id%2 ? 1 : -1;
    out.glance+=(side*1.02-out.glance)*look;
    out.lean+=(-side*.32-out.lean)*look;
    out.nod+=.065*look;
  }
  // During recovery a helper, arrest or active impact owns the hands.
  // Load and remaining time are shared simulation values, independent
  // of which detailed skeleton is currently closest to the camera.
  const injury=a.condition;
  const yielding=busy || a.aiding || a.supportFor>=0 || a.held || v?.reaction || v?.guard ||
    v?.reach || a.helper || out.beacon || a.state==='stumble' || a.state==='recover' || a.slipAge>=0;
  out.care=yielding || !injury?.remaining ? 0 :
    smooth(injury.remaining/.59)*(.54+.46*smooth((injury.load||0)/.55));
  out.temple=injury?.kind==='dazed' || injury?.kind==='eyes' ? out.care : 0;
  out.limp=injury?.kind==='limp' || injury?.kind==='fall' ? out.care : 0;
  out.active = !!a.boarding || out.limping || out.dropped || Math.max(out.assist,out.care,Math.abs(out.glance),out.nod,Math.abs(out.lean),out.warn,out.advance,out.cover,out.retreat,out.fatigue,out.pair,out.held,out.beacon)>.01;
  officerCue(out,a,contact,elapsed,calm);
  out.panic=officer && !out.dropped && !a.evac && !a.limping && !a.boarding && !a.custodyPose &&
    !v?.fall && v?.flareCue ? smooth(v.flareCue/.46) : 0;
  out.flinchBeat=calm || !out.panic ? 0 : Math.sin(elapsed*10.6+a.id*.45);
  out.extinguisher=!!a.extinguishing;
  out.fireAim=a.extinguishing?.aim ?? 0;
  out.fireSpray=a.extinguishing?.spray ?? 0;
  if (out.extinguisher || out.panic) {
    out.active=true;
    out.yaw=a.yaw;
    out.care=out.beacon=out.cover=out.warn=0;
  }
  out.custodyPose=a.custodyPose ?? null;
  if (out.custodyPose) {
    out.active=true;
    out.yaw=a.yaw;
    out.link=-1;
    out.partnerId=-1;
    out.pair=out.held=out.tug=0;
  }
  return out;
}
