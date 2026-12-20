// A short co-operative arcade round. The invitation stores a fixed world
// point, never an actor reference. Each colour token still has to reach it.
import { chorusInterval, chorusPulses } from './nova.mjs';
import { nearbyActors } from './crowdSim.mjs';
import { novaClearance, occupied } from './crowdLights.mjs';
import { clearPath } from './arcadePhysics.mjs';

const styles = ['chalk','nova','ink','flare','bloom'];
const cap = {chalk:5,nova:2,ink:4,flare:2,bloom:3};

export function giveColours(agents,seed) {
  for (const a of agents) {
    if (a.faction !== 'marcher') continue;
    const slot = (a.id + seed) % styles.length;
    for (const [i,kind] of styles.entries()) {
      // Two specialities per marcher. Adjacent members have different
      // combinations even when the seed and the starting street repeat.
      a.duel.ammo[kind] = i === slot || i === (slot+2)%styles.length ? cap[kind] : 0;
    }
  }
}

export function newChorus() {
  return { id:0, caller:/** @type {number | null} */ (null), kind:'', until:0, next:0, members:/** @type {number[]} */ ([]),
    contacts:0, blocks:0, momentum:0, ground:0, hold:0, last:'', repeat:0 };
}

function ready(a,kind) {
  const v=a.duel;
  return a.faction==='marcher' && !a.helper && !a.injury && !a.eyeSting && !occupied(a) &&
    !a.dispersing && !a.starBreak && !a.distress && !a.slipping &&
    a.state!=='stumble' && a.state!=='recover' && a.state!=='surrender' &&
    !v.action && !v.rest && !v.stun && !v.fall && !v.reach && !v.reaction && v.health>0 &&
    a.morale>=30 && a.stamina>=24 && a.balance>=28 && (kind==='pad' || v.ammo[kind]>0);
}

function open(s) {
  const u=s.session;
  return u?.mode==='free' && !s.tour?.walking && !s.duel.practice && !s.outcome &&
    !s.contact.risk && !s.contact.respite && u.director.event!=='disperse' &&
    u.camera.kind!=='spectator' && u.camera.kind!=='overview';
}

// The caller owns the remaining pulses of a player-led round. Ordinary
// interruption preserves any unspent charge and leaves airborne shots alone.
export function cancelNovaReply(s,a) {
  const action=a.duel?.action;
  if (action?.kind!=='nova' || !action.group) return false;
  const d=s.duel, r=d.chorus;
  return occupied(a) || a.helper || a.injury || a.eyeSting ||
    (r.caller===-1 && r.id===action.round && d.player.action?.id!==r.id);
}

// Only start a round on the accepted release. A cancelled wind-up, a
// spent item, or a glance away from the gathering cannot issue an invitation.
export function invite(s,leader,action,view,start) {
  if (!open(s) || action.group || (action.author>=0 && leader.faction!=='marcher')) return;
  const d=s.duel, round=d.chorus, kind=action.kind;
  if (s.elapsed<round.next) return;
  const nova=kind==='nova' && action.author===-1;
  let point;
  if (action.lead) point=action.point;
  else if (kind==='pad') {
    point={x:leader.x+Math.sin(action.author<0 ? d.player.facing : leader.duel.facing),
      y:1.12,z:leader.z-Math.cos(action.author<0 ? d.player.facing : leader.duel.facing)};
  } else {
    const centre=view.center;
    if (centre.material && centre.target==null) return;
    const focus=s.session.director.focus;
    const distance=Math.hypot(leader.x-focus.x,leader.z-focus.z);
    if (centre.target==null && ((focus.x-leader.x)*view.x+(focus.z-leader.z)*view.z < distance*.65 ||
      Math.abs(view.y)>.36 || distance>16)) return;
    point=centre.target!=null ? {x:centre.x,y:centre.y,z:centre.z} :
      {x:leader.x+view.x*(distance+2),y:1.1,z:leader.z+view.z*(distance+2)};
  }
  const length=Math.hypot(point.x-leader.x,point.z-leader.z);
  const rightX=(leader.z-point.z)/(length||1), rightZ=(point.x-leader.x)/(length||1);
  const side=a=>(a.x-leader.x)*rightX+(a.z-leader.z)*rightZ;
  const members=[];
  nearbyActors(s.session.crowd,leader,10,a=>{
    if (a.id===action.author || !ready(a,kind) ||
      (a.x-leader.x)**2+(a.z-leader.z)**2>100 ||
      Math.abs((a.level||0)-(leader.level||0))>.25 || !clearPath(s,a,leader)) return;
    if (kind==='pad' && a.danger>1.8) return;
    if (nova && (Math.abs(side(a))<novaClearance || !clearPath(s,a,point))) return;
    members.push(a);
  });
  // Nearby characters with a fresh stance get priority. The rotating
  // ordering keeps the first row from monopolising every call.
  const rank=a=>Math.sin(a.phase+action.id)*.45+a.stamina/100+a.morale/130;
  members.sort((a,b)=>rank(b)-rank(a) || a.id-b.id);
  if (nova && members.length>1) {
    // Give the opposite flank a turn before taking a third responder.
    const opposite=members.findIndex(a=>side(a)*side(members[0])<0);
    if (opposite>1) members.splice(1,0,members.splice(opposite,1)[0]);
  }
  const max=kind==='nova'?3:Math.min(5,2+Math.floor(d.actors.length/30));
  const chosen=[];
  for (const a of members) {
    const v=a.duel;
    const spread=nova ? Math.sign(side(a))*(.38+.23*Math.sin(a.phase)) : 0;
    const x=point.x+(nova ? rightX*spread : kind==='pad' ? 0 : Math.sin(a.phase)*.72);
    const z=point.z+rightZ*spread;
    if (Math.hypot(x-a.x,z-a.z)<.45 || !start(s,v,a.id,kind)) continue;
    const act=v.action;
    act.group=true;
    act.round=action.id;
    act.point={x,y:point.y,z};
    v.facing=Math.atan2(x-a.x,a.z-z);
    if (v.brain) v.brain.moving=v.brain.defending=false;
    if (kind==='nova') {
      v.pitch=Math.atan2(point.y-1.25,Math.hypot(x-a.x,z-a.z));
      // One shared beat, including when frames skip several simulation ticks.
      act.wind=chorusInterval*2;
      act.active=chorusInterval*chorusPulses;
    } else {
      act.wind+=.085*chosen.length;
      if (kind==='ink') act.charge=.58;
    }
    chosen.push(a.id);
    if (chosen.length===max) break;
  }
  if (!chosen.length) return;
  Object.assign(round,{id:action.id,caller:action.author,kind,members:chosen,contacts:0,blocks:0,momentum:0,
    until:s.elapsed+3.2,next:s.elapsed+(kind==='nova'?3.4:2.6)});
  if (kind!=='pad') {
    round.last=kind;
    round.repeat=s.elapsed+7;
  }
}

// After an invitation, a rested marcher can lead a single reprise on a
// later clash beat. No recursive invitations or activity in a quiet street.
export function reprise(s,start) {
  const d=s.duel,r=d.chorus;
  if (r.caller===-1 && r.last==='nova' && s.elapsed<r.until && d.player.action?.id!==r.id)
    r.last='';
  if (!r.last || r.repeat>s.elapsed || r.next>s.elapsed || !open(s)) return;
  if (s.elapsed>r.repeat+6) { r.last=''; return; }
  if (s.session.director.event!=='clash' || d.player.action) return;
  const focus=s.session.director.focus;
  const leader=d.actors.find(a=>ready(a,r.last) && Math.hypot(a.x-focus.x,a.z-focus.z)<5 &&
    Math.hypot(a.x-s.player.x,a.z-s.player.z)<10 && clearPath(s,a,focus));
  if (!leader) { r.next=s.elapsed+.5; return; }
  const kind=r.last;
  r.last='';
  if (!start(s,leader.duel,leader.id,kind)) return;
  const act=leader.duel.action;
  leader.duel.facing=Math.atan2(focus.x-leader.x,leader.z-focus.z+1.6);
  act.point={x:focus.x,y:1.1,z:focus.z-1.6};
  act.group=true;
  act.round=act.id;
  act.lead=true;
}

export function answer(s,actor,act,start) {
  if (!act.lead || !open(s)) return;
  const r=s.duel.chorus;
  invite(s,actor,{...act,group:false},null,start);
  r.last='';
  if (r.id===act.id) r.members.unshift(actor.id);
}

// One gameplay reaction per participant per round. Further lights still
// leave visible and audible contacts. No health, armor or score farming.
export function groupContact(s,action,c,a) {
  const r=s.duel.chorus, v=a?.duel;
  if (!v || a.faction!=='police' || a.held || a.paired) return;
  const blocked=c.material==='shield';
  if (r.id===action.round) {
    if (blocked) r.blocks++;
    else r.contacts++;
  }
  if (action.round<=v.lastRound) return;
  v.lastRound=action.round;
  v.dx=c.dx; v.dz=c.dz;
  v.panelHit=blocked ? .24 : 0;
  v.reaction=blocked ? .24 : .32;
  if (blocked) v.stamina=Math.max(0,v.stamina-4);
  else {
    v.morale=Math.max(0,v.morale-4);
    v.yieldTime=.68;
    v.yieldX=c.dx; v.yieldZ=c.dz;
  }
  if (r.id!==action.round) return;
  if (!blocked && action.kind!=='flare') {
    r.ground=Math.min(2.6,r.ground+.56);
    r.hold=s.elapsed+2.8;
  }
  // One short morale lift per successful round, independent of roster size.
  if (!blocked && !r.momentum) {
    r.momentum=1;
    s.resolve=Math.min(100,s.resolve+2);
  }
}
