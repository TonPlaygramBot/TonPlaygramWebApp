import { AID_POST, aidPostDistance } from './aidPost.mjs';
import { toLocal, toWorld } from './cityWalk.mjs';

// A short, non-graphic recovery layer. The contact solver remains the
// authority for points, armour, knockdown and whether contact happened.
const names = {
  strain:'Krah i lënduar', limp:'Këmbë e lënduar', dazed:'Trullosje',
  heat:'Djegie', fall:'Humbje ekuilibri', eyes:'Irritim i syve'
};
const treatmentTime = 2;
export const regroupLoad = .6;
export function createCondition() {
  return {kind:'', source:'', load:0, remaining:0, grace:0, treatment:0, visits:0, thanks:0};
}

// An episode has one deadline. A distinct impact can deepen it but cannot
// keep restarting it. A fall still owns the pose and its existing timer.
function accumulate(c,source,kind,seconds,amount) {
  if (!c || c.grace || !(amount>0)) return;
  c.treatment=0;
  c.thanks=0;
  const before=c.load||0;
  if (!c.remaining) c.remaining=seconds;
  if (c.kind!=='fall' && (!c.kind || amount>=before)) {
    c.kind=kind;
    c.source=source;
  }
  c.load=Math.min(1,before+amount);
}

// Called only by the accepted crowd collision branches, never for proximity.
export function noteCollision(c) {
  accumulate(c,'collision','strain',4,.28);
}

// The wave owns the one-contact latch and fall pose. Resolve armour once
// against the same impact as health, then let field care handle recovery.
export function noteWater(s, actor, range) {
  const player=actor===s.player;
  const patient=player ? s.session.field.player : actor;
  const v=player ? s.duel.player : actor.duel;
  const c=player ? s.tour.care : actor.condition;
  if (patient.immune || c.grace || v.fall || v.withdraw || v.rejoin) return false;
  const strength=Math.max(0,Math.min(1,(10-range)/5));
  const damage=24+Math.round(14*strength);
  const stats=player ? s : actor;
  const absorbed=Math.min(player ? s.armor : v.armor,damage);
  if (player) s.armor-=absorbed;
  v.armor=player ? s.armor : v.armor-absorbed;
  v.health=Math.max(1,v.health-(damage-absorbed));
  stats.resolve=Math.max(0,stats.resolve-Math.ceil((damage-absorbed)/2));
  stats.stamina=v.stamina=Math.max(0,stats.stamina-damage);
  v.balance=Math.max(1,(player ? v.balance : actor.balance)-damage);
  if (!player) actor.balance=v.balance;
  accumulate(c,'water','fall',player ? 10 : 7,.72+.23*strength);
  return true;
}

// The surface solver owns occlusion, vertical clearance and re-entry.
// One contact per exposure, even if several rings overlap on the ground.
export function noteHeat(s,actor) {
  if (!s.tour?.care || !s.session?.field || s.paused || s.outcome) return;
  const player=actor===s.player;
  const patient=player ? s.session.field.player : actor;
  const pose=player ? s.duel.player : actor.duel;
  if (patient.immune || pose.withdraw || pose.rejoin || pose.fall) return;
  accumulate(player ? s.tour.care : actor.condition,'flare','heat',5,.44);
}

export function conditionStride(c) {
  if (!c?.remaining) return 1;
  const loss=c.kind==='limp' || c.kind==='fall' ? .34 : c.kind==='eyes' ? .12 : .19;
  return 1-(loss+.18*(c.load||0))*Math.min(1,c.remaining);
}

export function noteIncident(s,e) {
  if (!s.tour?.care || !s.session?.field || s.paused || s.outcome || e.result!=='hit' || e.material!=='body' ||
      e.kind==='bloom' || e.variant==='mist') return;
  const player=e.target===-1;
  const a=player ? s.session.field.player : s.duel.actors[e.target];
  if (!a || a.immune || a.hidden || a.visible===false || a.held) return;
  const c=player ? s.tour.care : a.condition;
  const scale=e.group ? .4 : 1;
  if (e.kind==='flare') return accumulate(c,'flare','heat',6,.74*scale);
  if (e.kind==='nova') return accumulate(c,'nova','dazed',6.5,.48*scale);
  const stone=e.kind==='chalk' || e.pebble;
  // Armour can absorb an entire stone or pad. Group echoes are already
  // charged against resolve and never take health.
  if (!(e.points>0)) return;
  const height=e.y-(a.level||0);
  const kind=height<.75 ? 'limp' : height>1.48 ? 'dazed' : 'strain';
  accumulate(c,stone ? 'stone' : e.kind||'pad',kind,kind==='limp' ? 6 : 4,
    Math.min(.55,.15+.025*e.points));
}

function clear(c) {
  c.kind=c.source='';
  c.load=c.remaining=c.treatment=0;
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
  if (!c || !(dt>0) || !Number.isFinite(dt)) return;
  c.grace=Math.max(0,c.grace-dt);
  c.thanks=Math.max(0,c.thanks-dt);
  if (c.remaining>0) {
    const before=c.remaining;
    c.remaining=before-dt<1e-9 ? 0 : before-dt;
    c.load=(c.load||0)*(c.remaining/before);
    if (!c.remaining) {
      c.kind=c.source='';
      c.grace=1;
    }
  }
  if (c.grace) return;
  if (p?.injury>0 && c.kind!=='fall') {
    c.kind='fall';
    c.source||='fall';
    c.load=Math.max(.46,c.load||0);
    c.remaining=p.injury;
    c.treatment=c.thanks=0;
  } else if (p?.eyeSting>0 && !c.remaining) accumulate(c,'eyes','eyes',p.eyeSting,.18);
}

const distance=s=>aidPostDistance(toWorld(s.tour.district,s.player));
export function symptomLabel(c) {
  return c?.remaining && names[c.kind] ? names[c.kind]+' '+Math.ceil(c.remaining)+' s' : '';
}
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
  const symptom=symptomLabel(c);
  return (symptom ? symptom+' · ' : '')+'Ndihma · Rinia '+Math.ceil(d)+' m '+arrow;
}
