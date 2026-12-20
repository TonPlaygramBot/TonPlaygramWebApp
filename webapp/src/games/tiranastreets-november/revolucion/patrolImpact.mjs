import { debit } from './impactCost.mjs';
import { noteIncident } from './recovery.mjs';
import { contactResponse } from './playerResponse.mjs';
import { requestRescue } from './fieldRescue.mjs';

// Outside the roster ID space, so the same sweep includes both teams.
// An intervening shield or officer can stop a round without taking damage.
export const patrolAuthor=-2;

export function exposed(s,id) {
  const player=id===-1, a=player ? s.player : s.duel.actors[id];
  if (!a || a.hidden || a.visible===false || a.held || a.paired || a.dispersing || a.helper || a.knockedOut ||
      a.receiving || a.injury || a.eyeSting || a.immune || a.rescue || Math.abs(a.level||0)>.35 ||
      a.state==='stumble' || a.state==='recover' || a.state==='surrender') return;
  if (player) {
    const p=s.session.field.player;
    if (s.contact.risk || s.contact.respite || s.session.dash || s.stagger || p.immune || p.rescue ||
        s.slip.age>=0 || s.session.camera.kind==='spectator' || s.session.camera.kind==='overview') return;
  } else if (a.faction!=='marcher') return;
  const pose=player ? s.duel.player : a.duel;
  if (!pose.fall && !pose.stun && !pose.immunity && !pose.dash && pose.health>0) return a;
}

// The camera crew stands outside the duel roster. Only a low crossing
// occludes the projectile, never a capsule high above a camera operator.
export function pressBetween(s,a,b) {
  const x=b.x-a.x,z=b.z-a.z,len=x*x+z*z;
  for (const p of s.session.field.press.crew) {
    if (p.hidden || p.visible===false) continue;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(len||1)));
    if (a.y+t*(b.y-a.y)<=1.88 && (p.x-a.x-t*x)**2+(p.z-a.z-t*z)**2<.38**2) return true;
  }
  return false;
}

// Called once, at the first physical contact. A cloud has no route to
// this debit. If protection took the entire impact, do not call for aid.
/** @param {'rubber'|'canister'} kind */
export function patrolImpact(s,hit,kind) {
  if (hit.target===null || !s.session?.field || s.session.mode!=='free' ||
      s.tour?.walking || s.paused || s.outcome) return;
  const player=hit.target===-1, a=exposed(s,hit.target);
  if (!a) return;
  const pose=player ? s.duel.player : a.duel;
  const blocked=hit.material==='shield' || player && s.session.guard;
  const power=kind==='canister' ? 10 : 8;
  if (player) {
    contactResponse(s.feedback,hit.dx,hit.dz,blocked);
    s.events.push(blocked ? 'clashCall' : 'hit');
    pose.armor=s.armor;
  }
  // A falling capsule can arrive before the player equips a weapon.
  // Activate the same recovery clock that owns every other contact.
  s.duel.engaged=true;
  pose.dx=hit.dx; pose.dz=hit.dz;
  pose.contactSpan=pose.reaction=blocked ? .24 : .42;
  pose.softContact=blocked || pose.armor>=power;
  if (blocked) { pose.panelHit=.24; return; }
  const points=debit(pose,power,1);
  noteIncident(s,{...hit,result:'hit',kind,points});
  pose.stun=.18;
  pose.immunity=1.12;
  if (player) s.armor=pose.armor;
  const body=player ? s : a;
  body.stamina=pose.stamina=Math.max(0,body.stamina-6);
  if (points>0) requestRescue(s,hit.target,kind);
}
