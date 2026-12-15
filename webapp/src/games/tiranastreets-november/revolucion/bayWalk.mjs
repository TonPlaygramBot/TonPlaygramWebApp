import { sweep } from './arcadePhysics.mjs';
import { bayWeight } from './crowdLayout.mjs';

// Choose existing identities once, without using the event director's
// random sequence. Small street groups always retain at least one FNSH
// participant in the gathering.
export function chooseVisitors(agents) {
  let left, right, count = 0;
  for (const a of agents) {
    if (a.unit !== 'fnsh') continue;
    count++;
    if (a.offset < 0) {
      if (!left || a.depth-a.offset > left.depth-left.offset) left = a;
    } else if (!right || a.depth+a.offset > right.depth+right.offset) right = a;
  }
  if (right && count >= 2) right.baySide = 1;
  if (left && count >= 4) left.baySide = -1;
}

function available(a,frame) {
  const s = frame.blockers, v = a.duel;
  if ((s?.session?.mode ?? frame.mode) !== 'free' || frame.event === 'disperse' ||
      a.depth < 1.1 && (frame.event === 'clash' || a.tension >= 70)) return false;
  if (a.hidden || a.visible === false || a.state === 'stumble' || a.state === 'recover' ||
      a.dispersing || a.paired || a.held || a.closing || a.surge || a.regroup ||
      a.starBreak || a.distress || a.slipping || a.balance < 35 || a.stamina < 30 ||
      a.danger < 2 || Math.abs(a.level ?? 0) > .3) return false;
  if (v && (v.action || v.reach || v.fall || v.stun || v.withdraw || v.rejoin ||
      v.reaction || v.painted || v.yieldTime || v.brain?.moving ||
      v.brain?.ward?.active || v.brain?.target != null)) return false;
  const light = s?.duel?.light;
  if (s?.contact?.ownerId === a.id || s?.contact?.replyId === a.id ||
      light?.emitterId === a.id && light.phase === 'signal') return false;
  return a.x*a.baySide >= 0 && (a.x-frame.player.x)**2+(a.z-frame.player.z)**2 >= 2.4**2;
}

// A temporary walking goal sampled synchronously by move(). Keep the
// actor's normal moving destination intact for when the vehicle departs.
const goal = {x:0,z:0};
export function visitBay(a, frame) {
  const previous = a.bayIndex;
  a.bayIndex = -1;
  if (!available(a,frame)) return;
  // The road may have two parked vehicles on the same side. Stay with
  // the current one until the gathering has moved closer to the next.
  const side = a.baySide;
  let best = 15, index = -1;
  for (let i=0; i<frame.trucks.length; i++) {
    const t = frame.trucks[i];
    if (t.state !== 'parked' || t.visible === false || t.offStreet || t.x*side < 7 ||
        Math.abs(t.z-a.z) > 16 || !bayWeight(frame.focus,t)) continue;
    const distance = Math.abs(t.z-frame.focus.z) - (previous === i ? 2 : 0);
    if (distance < best) {
      best = distance;
      index = i;
    }
  }
  if (index < 0) return;
  // A few paces, then a pause at either end. Keep the target inside
  // the same rounded walking boundary that handles a moving truck.
  const t = frame.trucks[index];
  const phase = frame.time*(.53+a.phase*.036)+a.phase;
  goal.x = side*Math.min(5.8, Math.abs(t.x)-2.9+.13*Math.cos(phase));
  goal.z = t.z+1.55*Math.max(-1,Math.min(1,1.75*Math.sin(phase)));
  if (frame.blockers && sweep(frame.blockers,a,goal,.34,null)) return;
  a.bayIndex = index;
  return goal;
}
