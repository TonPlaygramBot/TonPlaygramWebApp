import { sweep } from './arcadePhysics.mjs';
import { bayWeight, startAtBay } from './crowdLayout.mjs';

// Choose existing identities once, without using the event director's
// random sequence. Even small street groups cover both sides of the line.
export function chooseVisitors(agents,trucks) {
  let left, right, count = 0;
  for (const a of agents) {
    if (a.unit !== 'fnsh') continue;
    count++;
    if (a.offset < 0) {
      if (!left || a.depth-a.offset > left.depth-left.offset) left = a;
    } else if (!right || a.depth+a.offset > right.depth+right.offset) right = a;
  }
  if (right && count >= 2 && !trucks?.[1]?.fixedPost) right.baySide = 1;
  if (left && count >= (trucks ? 10 : 4) && !trucks?.[0]?.fixedPost) left.baySide = -1;
  if (!trucks) return;
  // Only the two primary vehicles get permanent attendants. Pick from
  // the same side and prefer the back row. Temporary visitors keep their
  // own posts, and can visit a reserve later as the gathering goes by.
  function assign(index) {
    const t=trucks[index];
    let pick, best=-Infinity;
    for (const a of agents) {
      if (a.unit!=='fnsh' || a.baySide || a.fleetSlot>=0 || a.offset*t.x<0) continue;
      const score=a.depth+.17*Math.abs(a.offset);
      if (score>best) { best=score; pick=a; }
    }
    if (!pick) return;
    pick.fleetSlot=index;
    startAtBay(pick,t,agents);
    return pick;
  }
  if (count>=2) assign(0);
  if (count>=6 && assign(1)) return;
  // Where there is no dedicated right attendant, the visiting officer
  // starts at that door and can then walk along the side of the cab.
  if (right?.baySide) startAtBay(right,trucks[1],agents);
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
    if (t.fixedPost || t.state !== 'parked' || t.visible === false || t.offStreet || t.x*side < 7 ||
        Math.abs(t.z-a.z) > (t.reserveUnit ? 9 : 16) || !bayWeight(frame.focus,t)) continue;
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
  goal.x = side*Math.min(Math.abs(t.x)>10 ? 8.3 : 5.8, Math.abs(t.x)-2.9+.13*Math.cos(phase));
  goal.z = t.career && !t.reserveUnit ? t.z-4.55+.32*Math.sin(phase) : t.z-.96+.88*Math.max(-1,Math.min(1,1.75*Math.sin(phase)));
  if (frame.blockers && sweep(frame.blockers,a,goal,.34,null)) return;
  a.bayIndex = index;
  return goal;
}
