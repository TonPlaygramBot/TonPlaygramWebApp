// A transfer owns two existing rigs until the door shuts or a hit breaks
// the grip. Turi's trip uses the fixed tick without advancing mission time.
import { cameraBlocked } from './arcadePhysics.mjs';
import { breakFree } from './contactRelease.mjs';
import { careerKneeHit, knockDown, legInjury } from './evacuation.mjs';
import { custodyBayFor, vanDoorway as door, vanLit } from './parkedVan.mjs';
import { stepMarcherGait } from './marcherGait.mjs';
import { stepOfficerMotion } from './officerMotion.mjs';
import { toptaniIndex, toptaniRails } from './toptani.mjs';

/** @typedef {{role:'escort'|'detainee',peerId:number,grip:number,strike:number,impact:number,
 * step:number,stride:number,duck:number,rise:number}} CustodyPose */
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const clamp=t=>Math.max(0,Math.min(1,t));
function smooth(t) {
  const x=clamp(t);
  return x*x*(3-2*x);
}
function point(bay,x,z) {
  const c=Math.cos(bay.yaw),sn=Math.sin(bay.yaw);
  return {x:bay.x+c*x+sn*z,z:bay.z-sn*x+c*z};
}
export function custodyStop(bay) {
  return point(bay,Math.min(-3.42,8.15-Math.abs(bay.x)),door.z);
}
function reserve(a,role,peerId) {
  a.custodyPose={role,peerId,grip:0,strike:0,impact:0,step:0,stride:0,duck:0,rise:0};
  a.vx=a.vz=0;
  if (!a.duel) return;
  a.boarding=Number.EPSILON;
  a.shield=a.stance=a.surge=a.playerPress=a.contactTime=0;
  a.responding=a.closing=a.chanting=false;
  a.duel.action=null;
  a.duel.guard=a.duel.reach=a.duel.panelHit=0;
  a.state='walk';
}

export function beginCustody(s,a,p) {
  const crowd=s.session?.crowd;
  const van=s.duel?.van?.custody;
  if (s.session?.mode!=='free' || !van || van.charred || van.fire || s.tour?.walking ||
      crowd.agents[a.id]!==a || a.boarding || p.boarding || a.hidden || p.hidden) return;
  const player=p===s.player;
  if (p.custodyPose || (player ? s.contact.respite : p.starBreak)) return;
  const id=player?-1:p.id;
  const bay=custodyBayFor(van.district);
  const view=player ? {kind:s.session.camera.kind,detached:s.session.camera.detached,
    selected:s.duel.player.selected} : null;
  a.duel.gripHit=null;
  reserve(p,'detainee',a.id);
  reserve(a,'escort',id);
  if (player) {
    s.session.camera.kind='follow';
    s.session.camera.detached=false;
    s.session.guard=s.session.calling=s.sprinting=s.chanting=false;
    s.session.item.carried=false;
    s.session.item.poseAge=s.slip.age=s.cheer.age=-1;
    s.duel.player.selected=null;
    s.art=null;
  }
  const stop=custodyStop(bay);
  const yaw=Math.atan2(p.x-stop.x,p.z-stop.z);
  // Start on the free shoulder and ease round once, independently of
  // route corners. Rotating with every change of heading can hide Turi.
  if (player) {
    const side=-Math.sign(bay.x);
    const angle=Math.atan2(side*(1.51*Math.sin(yaw)-2.2*Math.cos(yaw)),
      side*(-2.2*Math.sin(yaw)-1.51*Math.cos(yaw)));
    s.session.escortAngle=angle;
    s.session.escortBlend=0;
    s.session.playerYaw=yaw;
  }
  crowd.transfers.push({id,officer:a.id,age:0,inside:0,stuck:0,path:[],stop,view,
    supporter:s.session.config?.career ? supporter(crowd,s,a) : -1,
    health:a.duel.health,armor:a.duel.armor,counted:!player && p.held,
    yaw,fromX:a.x,fromZ:a.z,delivered:false});
}

// An escort can start while the ordinary crowd clock is suspended. Reserve
// one nearby marcher, using the same transfer clock for both kinds of arrest.
function canHelp(b) {
  return b.side>0 && !b.hidden && b.visible!==false && !b.held && !b.paired && !b.helper &&
    !b.boarding && !b.inTransit && !b.aiding && !b.receiving && b.supportFor<0 && !b.rescue &&
    !b.injury && !b.eyeSting && !b.retreating && !b.scattered && !b.slipping && b.slipAge<0 &&
    !b.rush && !b.lightStep && !b.divert && !b.starBreak && !b.careRest && b.stamina>=22 &&
    b.state!=='stumble' && b.state!=='recover' && b.duel.health>0 && !b.duel.action &&
    !b.duel.fall && !b.duel.stun && !b.duel.rejoin;
}

function supporter(crowd,s,a) {
  let best=Infinity, picked;
  for (const b of crowd.agents) {
    const pole=b.part==='flag';
    if ((!pole && b.part!=='voice') || b.pole || !canHelp(b)) continue;
    const distance=gap(b,a);
    const score=distance+(pole ? 0 : 2);
    if (distance>(pole ? 6.5 : 3.2) || score>=best || !clear(s,b,a,.22)) continue;
    picked=b;
    best=score;
  }
  if (!picked) return -1;
  picked.pole=Number.EPSILON;
  return picked.id;
}

function standDown(crowd,t) {
  const b=crowd.agents[t.supporter];
  if (!b) return;
  b.pole=b.vx=b.vz=0;
  t.supporter=-1;
}

function intervene(s,crowd,t,a,p,dt) {
  const b=crowd.agents[t.supporter];
  if (!b) return;
  if (t.inside || t.age>3.5 || !canHelp(b) || !clear(s,b,a,.22)) return standDown(crowd,t);
  const distance=gap(b,a);
  const stride=Math.max(0,Math.min(4.45*dt,distance-1.28))/(distance || 1);
  const q={x:b.x+(a.x-b.x)*stride,z:b.z+(a.z-b.z)*stride};
  // No blow can go through the person being escorted or a solid divider.
  if (gap(q,p)<.72 || !clear(s,b,q,.31) || Math.abs(q.x)>8.6 || q.z>2.85 || q.z< -69.85)
    return standDown(crowd,t);
  b.vx=(q.x-b.x)/dt;
  b.vz=(q.z-b.z)/dt;
  b.x=q.x; b.z=q.z;
  b.yaw=Math.atan2(b.x-a.x,b.z-a.z);
  b.duel.facing=-b.yaw;
  if (b.gait) stepMarcherGait(b,dt);
  if (distance>1.82) { b.pole=Number.EPSILON; return; }
  b.pole+=dt/.44;
  if (b.pole<1) return;
  b.stamina-=10;
  b.starBreak=2;
  a.duel.gripHit={head:false,legHit:null};
  a.duel.reaction=.36;
  a.duel.dx=(a.x-b.x)/(distance || 1);
  a.duel.dz=(a.z-b.z)/(distance || 1);
  s.events?.push('clashBeat');
}

function setFeet(a,x,z,yaw,dt) {
  const pose=a.custodyPose;
  const d=Math.hypot(x-a.x,z-a.z);
  pose.step+=d;
  pose.stride+=(Math.min(1,d/dt/1.7)-pose.stride)*(1-Math.exp(-13*dt));
  a.vx=(x-a.x)/dt;
  a.vz=(z-a.z)/dt;
  a.x=x; a.z=z;
  if (a.duel) {
    a.yaw=yaw;
    a.duel.facing=-yaw;
    a.boardRise=pose.rise;
    a.duck=pose.duck;
  }
}

// Only plan on pickup or when a moving obstacle cuts the path. Probe
// the same oriented volumes the camera uses, beyond the walking kerb.
function clear(s,a,b,r=.52) {
  if (cameraBlocked(s,a,b,r)) return false;
  const dx=b.x-a.x,dz=b.z-a.z,dd=dx*dx+dz*dz;
  for (const k of s.session.field?.supportKarts ?? []) {
    const x=k.x-.33-a.x,z=k.z-a.z;
    const t=clamp((dx*x+dz*z)/(dd||1));
    if (Math.abs(x-dx*t)<.99+r && Math.abs(z-dz*t)<1.13+r) return false;
  }
  return true;
}

// A small visibility graph around the occupied bays and solid dividers.
// Static traffic never requires a search through the whole city grid.
export function routeToVan(s,p,stop) {
  if (clear(s,p,stop)) return [stop];
  const nodes=[p,stop];
  function corners(bay,w,d) {
    for (const x of [-w,w]) for (const z of [-d,d]) {
      const q=point(bay,x,z);
      if (Math.abs(q.x)<8.45 && q.z>=-71.6 && q.z<=2.7) nodes.push(q);
    }
  }
  for (const t of s.trucks ?? []) if (t.state!=='refill' && !t.offStreet && t.visible!==false)
    corners(t,1.93,4.17);
  for (const k of s.session.field?.supportKarts ?? []) corners({x:k.x-.33,z:k.z,yaw:0},1.91,2.12);
  for (const o of s.duel.obstacles ?? []) if (o.active) corners({x:o.x,z:o.z,yaw:0},1.55,1.41);
  for (const w of s.duel.walls ?? []) corners({x:(w.minX+w.maxX)/2,z:(w.minZ+w.maxZ)/2,yaw:0},
    .81+(w.maxX-w.minX)/2,.81+(w.maxZ-w.minZ)/2);
  if (s.tour?.district===toptaniIndex) for (const rail of toptaniRails) {
    if (Math.abs(rail.x)<9) corners(rail,rail.length/2+.76,.94);
  }
  for (const x of [-4,0,4]) {
    nodes.push({x,z:p.z},{x,z:stop.z});
  }
  const cost=nodes.map(()=>Infinity), prev=[], done=[];
  cost[0]=0;
  for (;;) {
    let i=-1,best=Infinity;
    for (let j=0;j<nodes.length;j++) {
      if (done[j] || cost[j]>=best) continue;
      const score=cost[j]+gap(nodes[j],stop);
      if (score<best) {i=j;best=score;}
    }
    if (i===-1) return [];
    if (i===1) break;
    done[i]=true;
    for (let j=1;j<nodes.length;j++) {
      if (done[j]) continue;
      const d=cost[i]+gap(nodes[i],nodes[j]);
      if (d<cost[j] && clear(s,nodes[i],nodes[j],i===0?.25:.52)) {
        cost[j]=d;
        prev[j]=i;
      }
    }
  }
  const path=[];
  for (let i=1;i>0;i=prev[i]) path.unshift(nodes[i]);
  return path;
}

function turn(pair,yaw,dt) {
  const a=yaw-pair.yaw;
  pair.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*(1-Math.exp(-10*dt));
}

// The result freezes regular crowd steering. Give nearby walkers a short
// side step ahead of Turi and the escort, without advancing combat or care.
function makeRoom(s,p,a,dt) {
  const speed=Math.hypot(p.vx,p.vz);
  const dx=speed ? p.vx/speed : 0,dz=speed ? p.vz/speed : 0;
  const cx=(p.x+a.x)/2,cz=(p.z+a.z)/2;
  for (const b of s.session.crowd.agents) {
    if (b.boarding || b.pole || b.hidden || b.visible===false || b.paired || b.held || b.evac ||
        b.injury || b.aiding || b.receiving || b.knockedOut || b.duel?.fall ||
        b.duel?.action || b.state==='stumble' || b.state==='recover') continue;
    const rx=b.x-cx,rz=b.z-cz;
    if (rx*rx+rz*rz>9) continue;
    b.vx=b.vz=0;
    const ahead=rx*dx+rz*dz, side=rz*dx-rx*dz;
    if (speed>.2 && ahead>-.35 && ahead<2.3 && Math.abs(side)<1.06) {
      const shift=(side<0?-1:1)*Math.min(dt*1.84,1.06-Math.abs(side));
      const next={x:b.x-dz*shift,z:b.z+dx*shift};
      if (Math.abs(next.x)<8.65 && next.z<2.95 && next.z>-69.95 && clear(s,b,next,.3)) {
        b.vx=(next.x-b.x)/dt;
        b.vz=(next.z-b.z)/dt;
        b.x=next.x; b.z=next.z;
      }
    }
    if (b.motion) stepOfficerMotion(b,s.contact,dt,p);
    else if (b.gait) stepMarcherGait(b,dt);
  }
}

function approach(s,t,p,a,dt,van,now) {
  const ready=!van.charred && !van.fire && van.doorOwner==null && !vanLit(van,now);
  const grip=smooth(t.age/.55);
  const offset=.63, back=.19;
  let x=p.x,z=p.z;
  const nearest=gap(p,t.stop);
  if (t.age>.54 && nearest>.035 && (ready || nearest>1.85)) {
    if (!t.path.length && t.stuck<=0) {
      t.path=routeToVan(s,p,t.stop);
      if (!t.path.length) t.stuck=.65;
    }
    if (t.stuck>0) t.stuck-=dt;
    const next=t.path[0];
    if (next) {
      const d=gap(p,next),u=Math.min(1,dt*2.52/Math.max(.001,d));
      const nx=x+(next.x-x)*u,nz=z+(next.z-z)*u;
      if (clear(s,p,{x:nx,z:nz},.23)) {
        turn(t,Math.atan2(x-next.x,z-next.z),dt);
        x=nx; z=nz;
        if (u===1) t.path.shift();
      } else {
        t.path.length=0;
        t.stuck=.38;
      }
    }
  }
  const c=Math.cos(t.yaw),sn=Math.sin(t.yaw);
  // Right shoulder, with the escort half a step behind. Bring the arm
  // closer on a tight corner instead of pushing the other rig through it.
  const ox=offset*c+back*sn,oz=-offset*sn+back*c;
  const fit=clear(s,{x,z},{x:x+ox,z:z+oz},.16)?1:.54;
  setFeet(p,x,z,t.yaw,dt);
  setFeet(a,t.fromX+(x+ox*fit-t.fromX)*grip,t.fromZ+(z+oz*fit-t.fromZ)*grip,t.yaw,dt);
  if (t.id===-1) makeRoom(s,p,a,dt);
  p.custodyPose.grip=a.custodyPose.grip=grip;
  if (nearest<.04 && ready && t.age>=1.76) {
    van.doorOwner=a.id;
    t.inside=Number.EPSILON;
    t.fromX=a.x; t.fromZ=a.z;
    s.events?.push('carDoor');
  }
}

const enter=2.5, close=3.08, leave=3.64;
function board(s,t,p,a,van,dt) {
  const bay=custodyBayFor(van.district);
  const time=t.inside+=dt;
  van.doorOpen=smooth(time/.61)*(1-smooth((time-enter)/(close-enter)));
  const kerb=Math.min(-3.42,8.15-Math.abs(bay.x));
  const x=kerb+(-.08-kerb)*smooth(time/enter);
  const pos=point(bay,x,door.z);
  turn(t,bay.yaw-Math.PI/2,dt);
  const grip=1-smooth((time-.9)/.86);
  p.custodyPose.grip=a.custodyPose.grip=grip;
  p.custodyPose.duck=smooth((x-door.stepX+.73)/.65);
  p.custodyPose.rise=door.stepY*smooth((x-door.stepX+.49)/.49)+
    (door.floor-door.stepY)*smooth((x-door.stepX)/(door.x+.12-door.stepX));
  const edge=point(bay,Math.min(x-.2,door.stepX-.58),door.z+.69);
  const u=smooth(time/.7)*(1-smooth((time-enter)/(leave-enter)));
  setFeet(p,pos.x,pos.z,t.yaw,dt);
  const yaw=t.yaw+Math.PI*smooth((time-enter)/1.03);
  setFeet(a,t.fromX+(edge.x-t.fromX)*u,t.fromZ+(edge.z-t.fromZ)*u,yaw,dt);
  if (time>=close && !t.delivered) {
    t.delivered=true;
    if (t.id===-1) s.session.inCustody=true;
    else p.hidden=true;
    s.session.crowd.takenIn++;
    s.events?.push('carDoor');
  }
  return time>=leave;
}

function release(a) {
  a.custodyPose=null;
  a.duel.gripHit=null;
  a.boarding=0;
  a.duck=a.boardRise=a.vx=a.vz=0;
  a.duel.rejoin=1.5;
  a.regroupRest=1;
}

function freeDoor(van,a) {
  if (van.doorOwner!==a.id) return;
  delete van.doorOwner;
  van.doorOpen=0;
}

function escape(s,t,p,a,van) {
  const hit=a.duel.gripHit;
  freeDoor(van,a);
  release(a);
  // Only after releasing the boarding reservation can the medical team
  // take ownership. Preserve the hit location already resolved by physics.
  if (hit?.head || a.duel.fall || hit?.legHit) {
    a.duel.rejoin=0;
    if (!careerKneeHit(s,hit?.legHit) && (hit?.head || a.duel.fall)) knockDown(s,a);
    else legInjury(s,a,hit.legHit);
  }
  // Keep the walk position. If already on the step, clear the van collider.
  if (t.inside && p.custodyPose.rise>0) {
    const bay=custodyBayFor(van.district);
    Object.assign(p,point(bay,Math.min(-bay.halfWidth-.55,door.stepX-.58),door.z));
  }
  if (t.id===-1) {
    const u=s.session;
    p.custodyPose=null;
    p.vx=p.vz=0;
    u.inCustody=false;
    u.escortAngle=u.escortBlend=0;
    u.camera.kind=t.view.kind;
    u.camera.detached=t.view.detached;
    s.duel.player.selected=t.view.selected;
    s.duel.player.facing=u.camera.yaw;
    u.playerYaw=-u.camera.yaw;
    s.outcome='';
    breakFree(s,a);
    s.duel.message=s.notice;
    s.duel.messageTime=s.noticeTime;
  } else {
    release(p);
    p.held=p.paired=false;
    p.heldTime=0;
    p.dispersing=true;
    p.starBreak=Math.max(p.starBreak,2);
    if (t.counted && s.contact?.detained>0) s.contact.detained--;
    if (s.player && gap(p,s.player)<9 && !s.contact.risk) {
      s.notice='Marcher broke free · Regroup';
      s.noticeTime=1.6;
      s.events?.push('clashBeat');
    }
  }
}

export function stepCustody(s,dt) {
  const crowd=s?.session?.crowd,van=s?.duel?.van?.custody;
  if (!crowd?.transfers?.length || !van || s.paused || !(dt>0)) return;
  const list=crowd.transfers;
  for (let i=0;i<list.length;) {
    const t=list[i],a=crowd.agents[t.officer],player=t.id===-1;
    const p=player?s.player:crowd.agents[t.id];
    // Neighbouring districts have no player rig. A stale reservation
    // cannot move the visitor, the officer or the door in a different scene.
    if (!p) {
      standDown(crowd,t);
      freeDoor(van,a);
      release(a);
      list.splice(i,1);
      continue;
    }
    if (t.supporter>=0 && !a.duel.gripHit) intervene(s,crowd,t,a,p,dt);
    if (!t.delivered && (a.duel.gripHit || a.duel.health<t.health || a.duel.armor<t.armor ||
        a.duel.fall || a.duel.withdraw || a.knockedOut || a.limping || a.injury)) {
      standDown(crowd,t);
      escape(s,t,p,a,van);
      list.splice(i,1);
      continue;
    }
    t.age+=dt;
    if (!player) {
      p.heldTime=Math.max(0,p.heldTime-dt);
      p.held=p.heldTime>0;
    }
    const phase=(t.age-.72)/.88;
    const strike=phase>0 && phase<1 ? phase : 0;
    // One authored movement, with the reaction and sound at contact only.
    const hit=.72+.88*.56;
    if (t.age>=hit && t.age-dt<hit && s.events && (player || gap(p,s.player)<9)) s.events.push('hit');
    const impact=smooth((t.age-hit)/.09)*(1-smooth((t.age-hit-.09)/.34));
    a.custodyPose.strike=strike;
    p.custodyPose.impact=impact;
    let arrived=false;
    if (t.inside) arrived=board(s,t,p,a,van,dt);
    else approach(s,t,p,a,dt,van,s.elapsed+(player?t.age:0));
    if (player) {
      s.session.playerYaw=t.yaw;
      s.duel.player.facing=-t.yaw;
      const around=smooth((t.age-1.6)/1.6);
      const near=smooth(1-gap(p,t.stop)/5);
      s.session.escortBlend=Math.max(s.session.escortBlend,Math.min(around,near),smooth(t.inside/1.42));
    }
    // A completely sealed path cannot hold the result or the actors forever.
    if (!arrived && !van.charred && t.age<48) { i++; continue; }
    standDown(crowd,t);
    freeDoor(van,a);
    release(a);
    if (player) p.custodyPose=null;
    else if (!arrived) {
      release(p);
      p.held=false;
    } else {
      p.held=false;
      p.custodyPose=null;
      p.boarded=true;
    }
    list.splice(i,1);
  }
}

// Resume outside the passenger door, never inside the vehicle collider.
export function leaveCustody(s) {
  if (!s.session.inCustody && !s.player.custodyPose) return;
  const {crowd}=s.session;
  const van=s.duel.van.custody;
  const i=crowd.transfers.findIndex(t=>t.id===-1);
  if (i>=0) {
    const [t]=crowd.transfers.splice(i,1);
    standDown(crowd,t);
    const a=crowd.agents[t.officer];
    freeDoor(van,a);
    release(a);
  }
  Object.assign(s.player,custodyStop(custodyBayFor(van.district)),{vx:0,vz:0,custodyPose:null});
  s.session.inCustody=false;
}
