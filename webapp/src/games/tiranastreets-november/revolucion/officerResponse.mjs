import { hasBonus } from './gear.mjs';
import { openFace,recognized } from './marchIdentity.mjs';
import { facesContact, nearbyActors, openContact } from './crowdSim.mjs';
import { sweep } from './arcadePhysics.mjs';
import { unavailableOfficer } from './evacuation.mjs';

// A short response to a visible incident in Free Protest. The two side
// positions are destinations on the street. Only the original lead can
// close the gap, and the ordinary contact clock still owns both hands.
export const responseRange = 5.8;
export const cordonRange = 3.15;
const square = (a,b) => (a.x-b.x)**2+(a.z-b.z)**2;
const watching = s => {
  const u=s.session, v=s.duel.player;
  const line=u?.config?.career && !u.crowd.line?.recallPatrols &&
    u.crowd.agents[s.contact.ownerId>=0 ? s.contact.ownerId : s.contact.approachId]?.unit==='fnsh';
  return u?.mode==='free' && !s.tour?.walking && !s.outcome && !s.contact.respite &&
    !s.contact.alertRest && !u.field?.player.rescue && !u.dash && !v.dash && !v.fall && !v.stun && v.health>0 &&
    !(s.slip.age>=0 && s.slip.age<1.1) && (line || u.director.event!=='calm' &&
    u.director.event!=='disperse') && u.camera.kind!=='spectator' && u.camera.kind!=='overview';
};

function ready(s,a,p=s.player) {
  const v=a?.duel;
  return v && !a.hidden && a.visible!==false && a.faction==='police' && !a.extinguishing && !unavailableOfficer(a) && !a.fallingBack && !a.dispersing && !a.relocating &&
    !a.paired && !a.held && !a.injury && !a.eyeSting && !a.slipping && !a.distress &&
    a.state!=='stumble' && a.state!=='recover' && a.stamina>=22 && a.balance>22 &&
    !v.withdraw && !v.rejoin && !v.reach && !v.painted && !v.stun && !v.fall &&
    !v.action && !v.reaction && !v.brain?.ward?.active && !v.brain?.rest && v.health>0 &&
    square(a,p)<=responseRange**2 && openContact(s,a,p);
}

// Called before the on-foot host hands over to the local encounter. Test
// the actual post, not the direction of the player's or officer's camera.
export function atCordon(s,p) {
  const {crowd,config}=s.session;
  return config.career && !crowd.line?.recallPatrols && crowd.agents.some(a=>
    a.unit==='fnsh' && !a.inTransit && square(a,p)<=cordonRange**2 && ready(s,a,p));
}

// Recheck before movement, as a dodge, an obstacle or a change in health
// may have occurred since the last completed contact tick.
export function officerRun(s,a) {
  const c=s?.contact;
  if (!c || a.side>0 || c.ownerId===a.id) return;
  if (c.intercept?.id===a.id && !s.session.crowd.line?.recallPatrols) {
    const other=s.session.crowd.agents[c.intercept.target];
    if (other && !other.held && !other.dispersing && !other.injury && ready(s,a,other)) return c.intercept;
  }
  if (!c.responders?.length) return;
  const run=c.responders.find(entry=>entry.id===a.id);
  if (run && !run.delay && watching(s) && ready(s,a)) return run;
}

// Read each resolved player action once, including a multi-pulse Nova.
// A missed shot, a group response or a sound alone never reveals Turi.
// Keep the original one-to-one arcade reply at arm's length.
export function observeContact(s,dt) {
  const c=s.contact,d=s.duel,u=s.session;
  if (u.mode!=='free' || !d.engaged) return;
  if (u.config?.career && !u.crowd.line?.recallPatrols && watching(s)) {
    // Recognize only an author actually seen at an identified contact.
    // Face cover never cancels the immediate reaction to a visible attack.
    for (const e of d.effects) {
      if (e.age<0 || e.age>dt+1e-6 || e.author<0 || e.kind==='bloom' ||
          (e.result!=='hit' && e.result!=='blocked')) continue;
      const officer=u.crowd.agents[e.target], person=u.crowd.agents[e.author];
      if (officer?.side<0 && person?.side>0 && !person.hidden && person.visible!==false && openFace(person) &&
          !officer.hidden && officer.visible!==false && !officer.fallingBack &&
          !unavailableOfficer(officer) && square(officer,person)<13**2 &&
          facesContact(-officer.yaw,officer,person) && openContact(s,officer,person))
        person.identifiedUntil=s.elapsed+12;
    }
    if (recognized(s,s.player) && c.observedBy<0 && c.ownerId<0 && c.approachId<0 &&
        c.replyId<0 && !u.field?.player?.rescue) {
      let best=Infinity;
      nearbyActors(u.crowd,s.player,responseRange,a=>{
        const d2=square(a,s.player);
        if (d2<best && ready(s,a) && facesContact(-a.yaw,a,s.player)){
          best=d2;
          c.observedBy=a.id;
        }
      });
    }
  }
  for (let i=d.effects.length-1;i>=0;i--) {
    const cue=d.effects[i];
    if (cue.id<=c.observedSerial || cue.age>dt+1e-6 || cue.age<0 || cue.author!==-1 ||
        cue.group || cue.kind==='bloom' || (cue.result!=='hit' && cue.result!=='blocked')) continue;
    const subject=u.crowd.agents[cue.target];
    if (subject?.faction!=='police' || subject.fallingBack || subject.hidden ||
        unavailableOfficer(subject) && !u.config?.career) continue;
    c.observedSerial=cue.id;
    if (!watching(s) || !openContact(s,subject,s.player)) return;
    c.incidentAt=s.elapsed;
    if (c.ownerId>=0 && cue.target===c.ownerId) c.baton.assault=true;
    if (c.ownerId>=0 || c.replyId>=0 || c.approachId>=0) return;
    let best=Infinity, witness=-1;
    nearbyActors(u.crowd,s.player,responseRange,a=>{
      // The officer just struck may need to brace or recover first.
      const distance=square(a,s.player)+(a===subject ? responseRange**2 : 0);
      if (distance>=best || square(a,subject)>4.8**2 || !ready(s,a) ||
          !facesContact(-a.yaw,a,s.player) || !openContact(s,a,subject)) return;
      best=distance;
      witness=a.id;
    });
    if (witness>=0) {
      if (u.config?.career && !hasBonus(s.equipped,'mask')) {
        c.identifiedUntil=s.elapsed+12;
        d.message='Identified · Police alerted';
        d.messageTime=1.55;
      }
      c.observedAt=s.elapsed;
      if (unavailableOfficer(subject) || square(subject,s.player)>1.65**2 || subject.duel.withdraw || subject.duel.painted)
        c.observedBy=witness;
    }
    return;
  }
}

function support(s,lead,ux,uz,side) {
  const p=s.player, c=s.contact;
  const close=s.session.config.career && lead.unit==='fnsh';
  // Flank the lead without adding a second source of pressure.
  // Keep the path back out of the gathering clear.
  const depth=close ? .52 : 1.6, width=close ? 1.14 : 1.8;
  const x=p.x+depth*ux+side*width*uz, z=p.z+depth*uz-side*width*ux;
  const goal={x,z,y:(p.level??0)+.5};
  let id=-1, best=responseRange**2;
  nearbyActors(s.session.crowd,p,responseRange,a=>{
    const distance=square(a,goal);
    if (a===lead || distance>=best || c.responders.some(r=>r.id===a.id) ||
        (close ? a.unit!=='fnsh' : distance<.55**2 || square(a,p)<2.3**2 ||
         ((a.x-p.x)*uz-(a.z-p.z)*ux)*side<=0 || !facesContact(-a.yaw,a,p)) || !ready(s,a) ||
        a.duel.brain?.challenge || a.duel.brain?.target!=null ||
        !openContact(s,a,lead) ||
        sweep(s,{x:a.x,z:a.z,y:goal.y},goal,.33,null)) return;
    best=distance;
    id=a.id;
  });
  if (id>=0) c.responders.push({id,x,z,lead:false,dx:x-p.x,dz:z-p.z,
    speed:close ? 4.7 : 3.9,delay:.07*c.responders.length});
}

// Hold one small team for the approach and warning. Never replace a
// withdrawn helper mid-run. Releasing the leader also ends this response.
export function stepResponse(s,dt) {
  const c=s.contact, group=c.responders, agents=s.session.crowd.agents;
  const id=c.approachId>=0 ? c.approachId : c.ownerId;
  if (c.observedBy!==id) c.observedBy=-1;
  const close=s.session.config.career && agents[id]?.unit==='fnsh';
  if (id<0 || (c.ownerId>=0 && c.phase!=='warn' && !close) || !watching(s)) {
    group.length=0;
    return;
  }
  const lead=agents[id], p=s.player;
  const length=Math.max(.01,Math.sqrt(square(lead,p)));
  const ux=(lead.x-p.x)/length, uz=(lead.z-p.z)/length;
  if (group[0]?.id!==id) {
    group.length=0;
    group.push({id,lead:true,x:lead.x,z:lead.z,dx:0,dz:0,speed:close ? 6.5 : 4.35,delay:0});
    support(s,lead,ux,uz,-1);
    support(s,lead,ux,uz,1);
  }
  const stop=close ? .88 : .98;
  group[0].x=p.x+stop*ux;
  group[0].z=p.z+stop*uz;
  for (let i=group.length-1;i>0;i--) {
    const slot=group[i], a=agents[slot.id];
    if (!ready(s,a) || !openContact(s,a,lead) || !close && (square(slot,p)<2**2 ||
        square(a,p)<2**2)) group.splice(i,1);
    else {
      slot.delay=Math.max(0,slot.delay-dt);
      if (close && c.approachId>=0) {
        // Preserve the original lanes as the player passes. No crossing
        // behind the lead, and no new sweep for each centimetre of travel.
        const x=p.x+slot.dx, z=p.z+slot.dz;
        if ((x-slot.x)**2+(z-slot.z)**2<.2**2) continue;
        const goal={x,z,y:(p.level??0)+.5};
        if (!sweep(s,{x:a.x,z:a.z,y:goal.y},goal,.33,null)) {
          slot.x=goal.x;
          slot.z=goal.z;
        }
      }
    }
  }
}
