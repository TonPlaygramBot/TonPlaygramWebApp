import { contactResponse } from './playerResponse.mjs';

export const batonLimit = 3;
const impactAt = b => b.wind + .5*b.active;
export function takedownFall(b) {
  return b.count===batonLimit && b.age>=0 ? Math.max(0,1.3-(b.age-impactAt(b))) : 0;
}

// This is also the pose clock for the existing officer rig. It never enters
// the arcade action queue, which would apply a second impact to the player.
export function startBaton() {
  return {
    kind:'pad', variant:/** @type {const} */ ('jab'),
    wind:.34, active:.12, follow:.16, recovery:.38,
    age:-1, ownerId:-1, count:0, yaw:0, assault:false
  };
}

export function resetBaton(b) {
  b.age = b.ownerId = -1;
  b.count = b.yaw = 0;
  b.assault = false;
}

// The contact owner has already passed the shared checks for visibility,
// obstacles, condition and dashes. Commit to a bearing during each windup
// so a sidestep can miss even before the pair separates completely.
export function stepBaton(s, officer, dt) {
  const c = s.contact, b = c.baton;
  if (b.age < 0) {
    b.ownerId = officer.id;
    b.yaw = officer.yaw;
    b.age = 0;
    return 'swing';
  }
  const impact = impactAt(b);
  const before = b.age;
  b.age += dt;
  if (before < impact-1e-9 && b.age >= impact-1e-9) {
    const dx = s.player.x-officer.x, dz = s.player.z-officer.z;
    const forward = -dx*Math.sin(b.yaw)-dz*Math.cos(b.yaw);
    const side = dx*Math.cos(b.yaw)-dz*Math.sin(b.yaw);
    if (forward<=0 || Math.abs(side)>.46 || Math.hypot(dx,dz)>1.24) return 'miss';
    contactResponse(s.feedback,dx,dz,c.braced);
    if (c.braced) return 'block';
    b.count++;
    if (s.session.config.career) {
      s.stagger=Math.max(s.stagger,b.count===batonLimit ? 1.3 : .2);
      s.events.push('hit');
    }
    s.events.push('clashBeat');
  }
  // Finish the visible follow-through before the ordinary arrest pose.
  // Each contact gives feedback, never another stun or health deduction.
  const duration = s.session.config.career && b.count===batonLimit ? impact+1.3 :
    b.wind+b.active+b.follow+b.recovery;
  if (b.age >= duration-1e-9) {
    if (b.count >= batonLimit) {
      b.age = -1;
      return 'hold';
    }
    b.age = Math.max(0,b.age-duration);
    b.yaw = Math.atan2(officer.x-s.player.x,officer.z-s.player.z);
  }
  return 'swing';
}
