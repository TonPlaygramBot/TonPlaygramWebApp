import { AID_POST, aidPostDistance } from './aidPost.mjs';
import { toLocal, toWorld } from './cityWalk.mjs';

// A short, non-graphic recovery layer. The contact solver is the sole
// authority for points, armour, knockdown, and whether contact happened.
const names = {
  strain:'Krah i lënduar', limp:'Këmbë e lënduar', dazed:'Trullosje',
  heat:'Djegie', fall:'Humbje ekuilibri', eyes:'Irritim i syve'
};
const treatmentTime = 2;
export function createCondition() {
  return {kind:'', remaining:0, grace:0, treatment:0, visits:0, thanks:0};
}
function mark(c,kind,seconds) {
  // A continuous effect is one episode. Repeated samples cannot
  // perpetually restart the limp. A fall may supersede a lighter symptom.
  if (c.grace || (c.remaining && kind!=='fall') || c.kind==='fall') return;
  c.treatment=0;
  c.thanks=0;
  c.kind=kind;
  c.remaining=seconds;
}
export function conditionStride(c) {
  if (!c?.remaining) return 1;
  const loss=c.kind==='limp' || c.kind==='fall' ? .34 : c.kind==='eyes' ? .12 : .19;
  return 1-loss*Math.min(1,c.remaining);
}

export function noteIncident(s,e) {
  if (!s.tour?.care || !s.session?.field || e.result!=='hit' || e.material!=='body' ||
      e.kind==='bloom' || e.variant==='mist') return;
  const player=e.target===-1;
  const a=player ? s.session.field.player : s.duel.actors[e.target];
  if (!a || a.immune) return;
  const v=player ? s.duel.player : a.duel;
  if (!(e.points>0 || v?.flareCue>0)) return;
  const c=player ? s.tour.care : a.condition;
  if (!c) return;
  c.treatment=0;
  const kind=v?.flareCue>0 ? 'heat' : e.y<.75 ? 'limp' : e.y>1.48 ? 'dazed' : 'strain';
  mark(c,kind,kind==='limp' ? 6 : 4);
}

function clear(c) {
  c.kind='';
  c.remaining=c.treatment=0;
  c.grace=4;
}
export function assist(s,p,player) {
  const c=player ? s.tour?.care : p.condition;
  if (!c) return;
  clear(c);
  const v=player ? s.duel.player : p.duel;
  if (v) {
    v.health=Math.min(100,v.health+15);
    v.balance=Math.min(100,v.balance+20);
    if (!player) p.balance=v.balance;
  }
}

export function tickCondition(c,p,dt) {
  if (!c || !(dt>0)) return;
  c.grace=Math.max(0,c.grace-dt);
  c.thanks=Math.max(0,c.thanks-dt);
  if (c.remaining>0) {
    c.remaining=Math.max(0,c.remaining-dt);
    if (!c.remaining) {
      c.kind='';
      c.grace=1;
    }
  }
  if (p?.injury>0) mark(c,'fall',p.injury);
  else if (p?.eyeSting>0) mark(c,'eyes',p.eyeSting);
}

const distance=s=>aidPostDistance(toWorld(s.tour.district,s.player));
const needsHelp=(s,c)=>c.remaining>0 || s.duel.player.health<100 ||
  s.session.field.player.injury>0 || s.session.field.player.eyeSting>0;

export function stepRecovery(s,dt) {
  const c=s.tour?.care;
  if (!c || !s.session.field || s.outcome || s.paused || !(dt>0)) return;
  const p=s.session.field.player, v=s.duel.player;
  tickCondition(c,s.tour.walking ? null : p,dt);
  if (!needsHelp(s,c) || s.tour.ride?.active>=0 || s.session.camera.kind==='spectator' ||
      s.contact.risk || s.slip.age>=0 || v.action || v.fall || v.stun || v.reaction ||
      Math.hypot(s.player.vx,s.player.vz)>.32 || distance(s)>AID_POST.radius) {
    c.treatment=0;
    return;
  }
  c.treatment+=dt;
  if (c.treatment+1e-8<treatmentTime) return;
  clear(c);
  c.thanks=3;
  c.visits++;
  p.injury=p.eyeSting=p.exposure=p.help=0;
  p.retreat=false;
  p.immune=4;
  v.health=v.balance=100;
  s.blur=0;
  s.stamina=100;
  s.events.push('pickup');
}

export function recoveryLabel(s) {
  const c=s.tour?.care;
  if (!c || !s.session.field || s.session.camera.kind==='spectator') return '';
  if (c.thanks) return 'Ndihma u dha · Parku Rinia';
  const d=distance(s);
  if (d<=AID_POST.radius) {
    if (!needsHelp(s,c)) return AID_POST.name;
    if (s.tour.ride?.active>=0) return 'Zbrit për ndihmë';
    return c.treatment ? 'Ndihma e parë · '+Math.floor(100*c.treatment/treatmentTime)+'%' : 'Ndalo për ndihmë';
  }
  if (d>22 && !needsHelp(s,c)) return '';
  const local=toLocal(s.tour.district,AID_POST);
  const yaw=Math.atan2(local.x-s.player.x,s.player.z-local.z)-s.session.camera.yaw;
  const arrow='↑↗→↘↓↙←↖'[(Math.round(4*yaw/Math.PI)%8+8)%8];
  const symptom=c.remaining ? names[c.kind]+' '+Math.ceil(c.remaining)+' s · ' : '';
  return symptom+'Ndihma · Rinia '+Math.ceil(d)+' m '+arrow;
}
