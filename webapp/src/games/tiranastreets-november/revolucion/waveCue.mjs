import { clearOutlet, sweep } from './arcadePhysics.mjs';
import { regroupDuration } from './supportLine.mjs';
import { supportAdvancing, supportWithdrawing, witnessedAttack } from './supportResponse.mjs';
import { noteWater } from './recovery.mjs';
import { readyTruck, waterDye } from './waterCycle.mjs';
import { ringRadius } from './rallyGuide.mjs';

export const waveSpeed=6.5;
const interval=21;
export const waveRange=10;
function live(s) {
  const u=s?.session;
  return u?.mode==='free' && u.field && !s.duel.practice && !s.outcome && !s.paused &&
    !s.tour?.walking && u.camera.kind!=='spectator' && u.camera.kind!=='overview';
}

// Trace backwards so the first solid must be this truck. This excludes
// walls, bins, other vehicles and the edges of the gathering.
function exposed(s,t,p) {
  if (t.fixedPost) return clearOutlet(s,p,t);
  const first=sweep(s,p,t,0,null);
  return first?.vehicle!=null && s.trucks[first.vehicle]===t;
}

function eligible(a) {
  return a.side>0 && !a.helper && !a.held && !a.paired && !a.hidden && a.visible!==false &&
    !a.boarding && !a.rescue && !a.evac && !a.knockedOut && !a.immune && a.slipAge<0 && !a.duel?.fall;
}

// Capture one road position. Neither the stream nor the warning follows
// someone who sidesteps. Never spend a reserve vehicle or a second gauge.
export function nearbyWave(s) {
  if (!live(s) || !Number.isFinite(s.nextEffect) || s.elapsed<s.waveRetry ||
      s.previousTruck && s.nextEffect-s.elapsed>interval-8 || s.contact.risk || s.contact.respite ||
      s.session.crowd.line?.time || supportWithdrawing(s) || ['calm','disperse'].includes(s.session.director.event) ||
      s.hazards.some(h=>h.type==='water')) return;
  let best, limit=waveRange**2, priority=0;
  // The front bays can reach the meeting point. Let Turi stop for a
  // call there without the truck choosing him solely for standing still.
  // This never cancels a warning or changes who can be hit by the water.
  const u=s.session, p=s.player;
  const atCall=!s.tour?.contest?.zones[s.tour.district].owner && !u.pushTime && !s.duel.player.action &&
    (u.calling || u.guide || Math.hypot(p.vx,p.vz)<.5) &&
    Math.hypot(p.x-u.target.x,p.z-u.target.z)<=ringRadius;
  const career=u.config.career, advancing=supportAdvancing(s);
  // The crowd marks its front as retreating on the very tick the line
  // moves. Open one fixed warning at that initial patch, never chase it.
  const opening=advancing && (u.crowd.line?.regroup>regroupDuration-.9 ||
    u.pyramidOpening?.phase==='disperse' && u.pyramidOpening.age<.9);
  const available=s.slip.age<0 && !s.duel.player.fall && !u.field.player.rescue && !u.field.player.immune;
  function consider(t,p,rank) {
    const d=(p.x-t.x)**2+(p.z-t.z)**2;
    if (d>waveRange**2 || rank<priority || rank===priority && d>limit || !exposed(s,t,p)) return;
    priority=rank;
    limit=d;
    best={truck:t,x:p.x,z:p.z};
  }
  const action=s.duel.player.action;
  const playerThreat=!career ? 0 : u.crowd.metrics.pushed || recentIncident(s) ? 2 :
    u.pushTime || action && action.kind!=='bloom' ? 1 : 0;
  for (const t of s.trucks) {
    if (!readyTruck(t)) continue;
    // Read the short list of resolved hits once per truck. Its author may
    // already have lowered their arm, or be behind a closer bystander.
    if (career) for (const e of s.duel.effects) {
      if (!witnessedAttack(s,e)) continue;
      const actor=e.author===-1 ? p : u.crowd.agents[e.author];
      if (actor===p ? available : actor && eligible(actor)) consider(t,actor,2);
    }
    if ((!atCall || playerThreat) && available) consider(t,p,playerThreat);
    if (priority===2) continue;
    for (const a of s.session.crowd.agents) {
      const front=advancing && a.faction==='marcher' && !a.pole && !a.aiding && !a.receiving &&
        !a.injury && (opening && a.retreating || !a.retreating && !a.dispersing);
      if ((front || a.duel?.action || a.surge>0 || a.closing && a.challenge) && eligible(a))
        consider(t,a,career && a.duel?.action && a.duel.action.kind!=='bloom' ? 1 : front ? .5 : 0);
    }
  }
  return best;
}

// Called only inside the visible foam. The player and each marcher have
// independent latches for the short lifetime of this wave.
export function waterImpact(s,p,h) {
  if (!live(s)) return false;
  const player=p===s.player;
  if (player ? h.hit || s.slip.age>=0 : !eligible(p) || h.struck.has(p.id)) return false;
  const t=s.trucks.find(t=>!t.reserveUnit && t.model===h.source);
  if (!t || t.state!=='flow' || !t.water || t.visible===false || t.offStreet || t.guardRun) return false;
  const dx=p.x-t.x, dz=p.z-t.z, range=Math.hypot(dx,dz);
  if (range>waveRange || !exposed(s,t,p) || !noteWater(s,p,range)) return false;
  const push=(8+Math.max(0,5-range)*.4)/Math.max(.01,range);
  p.vx=dx*push;
  p.vz=dz*push;
  if (player) {
    h.hit=true;
    s.slip.age=0;
    s.slip.x=p.x;
    s.slip.z=p.z;
  } else {
    h.struck.add(p.id);
    p.slipAge=0;
    p.injury=Math.max(7,p.injury);
    p.impact=100;
    p.surge=0;
  }
  return true;
}
// The observation comes from a resolved contact. A continuous volley
// cannot restart a current warning or bypass a service trip.
export function recentIncident(s) {
  const u=s.session, elapsed=s.elapsed-s.contact?.incidentAt;
  return elapsed>=0 && elapsed<.65 && u?.mode==='free' && !s.duel.practice && !s.tour?.walking &&
    !s.outcome && !s.contact.risk && !s.contact.respite && !u.crowd.line?.time &&
    u.camera.kind!=='spectator' && u.camera.kind!=='overview' &&
    u.director.event!=='calm' && u.director.event!=='disperse';
}
export function nextWave(s) {
  const u=s.session;
  if (!u?.field || s.elapsed<s.waveRetry || !Number.isFinite(s.nextEffect) || s.tour?.walking ||
      u.camera.kind==='spectator' || u.camera.kind==='overview' ||
      u.director.event==='calm' || u.director.event==='disperse') return false;
  const round=s.duel.chorus;
  if (recentIncident(s) && (!s.previousTruck || s.nextEffect-s.elapsed<=interval-8) &&
      !s.hazards.some(h=>h.type==='water')) return true;
  return !!(round && round.until>s.elapsed && round.members.length &&
    round.contacts+round.blocks>=2 && s.previousTruck &&
    s.nextEffect-s.elapsed<=interval-11 && !s.hazards.some(h=>h.type==='water'));
}

export function scheduleWater(s,truck,reactive,aim) {
  // A turn off Bush and a straight lane have different longitudinal axes.
  // Keep each warning on its own approach instead of sliding it down Z.
  if (truck.fixedPost && !aim) {
    // In Career both cabs now face the Bush approach.
    aim=truck.career ? {x:Math.sign(truck.x)*1.85,z:-43.95}
      : truck.x<0 ? {x:-1.85,z:-43.95} : {x:5.25,z:-51.15};
  }
  const lane=reactive ? s.session.director.focus.x : 0;
  const x=lane>1 ? 3 : lane< -1 ? -3 : 0;
  s.previousTruck=truck.model;
  const local=s.session?.mode==='free' ? {directed:true,fixed:!!aim,struck:new Set()} : {};
  s.hazards.push({type:'water',source:truck.model,waterDye:waterDye(truck,true),age:-1.8,hit:false,
    x:aim?.x ?? x,z:aim?.z ?? truck.homeZ,...local});
  if (s.session) s.nextEffect=s.elapsed+interval;
}

// Read the actual patch for the HUD. An absent source or an expired cue
// can't leave an alert behind. The sign follows the same view as movement.
export function waveNotice(s) {
  const u=s.session;
  if (!u?.field || s.tour?.walking || u.camera.kind==='spectator' || u.camera.kind==='overview') return '';
  const h=s.hazards.find(h=>h.type==='water' && h.age<0);
  if (!h) return '';
  const yaw=Math.atan2(h.x-s.player.x,s.player.z-h.z)-u.camera.yaw;
  const arrow='↑↗→↘↓↙←↖'[(Math.round(4*yaw/Math.PI)+8)%8];
  return arrow+' Valë uji · '+(Math.ceil(-10*h.age)/10).toFixed(1)+' s';
}
