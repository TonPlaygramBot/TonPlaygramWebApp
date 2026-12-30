// Small, bounded groups use the same street graph as the free-roam guide.
// They keep their source identity but leave the lane's fixed collision grid.
import { districts, routePreview, toLocal, toWorld } from '../../revolucion/cityWalk.mjs';
import { keepBySupportKarts } from '../../revolucion/supportKart.mjs';
import { localRails, railFrames, railHit } from '../../revolucion/railCollision.mjs';
import { toptaniIndex } from '../../revolucion/toptani.mjs';
import { vanPose, custodyBayFor } from '../../revolucion/parkedVan.mjs';
import { groundHeight } from '../../../tirana-east/terrainCore.mjs';

const pyramid=1;
// At most one departing detail per district. Capping at two districts
// used to cancel the third street's evacuation even after a line broke.
const groupSize=6, capacity=districts.length*groupSize*2;
const rails=railFrames(districts[toptaniIndex]);
const gates=[
  {district:1,depth:69,name:'Kryeministria'},
  {district:4,depth:51.1,name:'Kuvendi'},
  {district:5,depth:54,name:'Bashkia'},
  {district:6,depth:60,name:'Ministria e Arsimit'}
];
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const road=(from,to)=>routePreview(from,{x:0,z:0},to,false);
const distanceToPyramid=districts.map((_,i)=>road(i,pyramid).guide.distance);

// Route cost, not straight-line distance across blocks or the river. If
// there is no active intermediate march, use the Pyramid as the terminus.
export function nextGathering(from, events) {
  let best=Infinity, target=pyramid;
  for (const e of events) {
    if (e.phase!=='riot' || distanceToPyramid[e.district]>=distanceToPyramid[from]) continue;
    const distance=road(from,e.district).guide.distance;
    if (distance<best) { best=distance; target=e.district; }
  }
  return target;
}

export function closestGate(from,local) {
  const start=toWorld(from,local);
  let best=Infinity, selected;
  for (const gate of gates) {
    const end=toWorld(gate.district,{x:0,z:-gate.depth});
    const points=from===gate.district ? [start] : routePreview(from,local,gate.district,false).points;
    // A route from the boulevard may reach the gate before the district origin.
    while (points.length>1 && gap(points.at(-2),end)<gap(points.at(-2),points.at(-1))) points.pop();
    points.push(end);
    let length=0;
    for (let i=1;i<points.length;i++) length+=gap(points[i-1],points[i]);
    if (length<best) { best=length; selected={...gate,points}; }
  }
  return selected;
}

const steer=[0,.46,-.46,.92,-.92,1.36,-1.36,1.66,-1.66];
function clearBay(q,b,w,d) {
  const x=q.x-b.x,z=q.z-b.z,c=Math.cos(b.yaw||0),s=Math.sin(b.yaw||0);
  return Math.abs(c*x-s*z)>w+.38 || Math.abs(s*x+c*z)>d+.38;
}
function occupied(p,m) {
  const q=toLocal(m.event.district,p);
  if (Math.abs(q.x)>85 || q.z>18 || q.z< -85) return false;
  const s=m.state;
  const {x,z}=q;
  keepBySupportKarts(q,s.session.field);
  if (x!==q.x || z!==q.z) return true;
  if (s.session.crowd.agents.some(a=>!a.hidden && a.visible!==false && gap(a,q)<.73)) return true;
  const v=vanPose(s.duel.van,m.event.district), c=custodyBayFor(m.event.district);
  if (!clearBay(q,v,v.halfWidth,v.halfDepth) || !clearBay(q,c,c.halfWidth,c.halfDepth)) return true;
  return s.trucks.some(t=>!t.offStreet && t.visible!==false && !clearBay(q,t,1.38,3.5));
}

function available(a,s) {
  return !a.hidden && a.visible!==false && !a.helper && !a.evac && !a.knockedOut && !a.limping &&
    !a.pole && !a.held && !a.paired && !a.shuttlePath && !a.rescue && !a.boarding && !a.injury &&
    !a.extinguishing && !a.receiving && !a.custodyPose && !a.duel?.withdraw && !a.duel?.fall &&
    !a.duel?.action && !a.duel?.reach && !a.divert && a.id!==s.contact.ownerId &&
    a.id!==s.contact.approachId && !s.contact.responders.some(r=>r.id===a.id);
}

// Run out of the open end of the street and split onto opposite verges.
// Use a connected approach when the graph continues past this assembly.
function exitRoute(from,a,n) {
  const side=Math.sign(a.x) || (n%2 ? 1 : -1);
  const start={x:side*(3.4+n*.45),z:3};
  let end={x:start.x,z:26+n*3};
  for (let i=0;i<districts.length;i++) {
    if (i===from) continue;
    const next=road(from,i).points[1];
    if (!next) continue;
    const p=toLocal(from,next);
    if (p.z<12) continue;
    const ratio=Math.min(1,(30+n*3)/Math.hypot(p.x,p.z));
    end={x:p.x*ratio+start.x,z:p.z*ratio};
    break;
  }
  return [toWorld(from,start),toWorld(from,end)];
}

export class DistrictFlow {
  /** @type {{x:number,y:number,z:number,pose:import('../../revolucion/crowdSim.mjs').CrowdAgent,
   * points:{x:number,z:number}[],dest:number,police:boolean,dispersing:boolean,slot:number,delay:number,yaw:number,
   * age:number,arrived:boolean,stuck:number,closest:number,speed:number}[]} */
  walkers=[];
  /** @type {{district:number,phase:string}[]} */
  events=[];
  elapsed=0;
  // Career keeps one Pyramid opening for the lifetime of this flow.
  // Count sends, not the current number of visible or arrived walkers.
  pyramidCounts=new Uint8Array(districts.length);
  pyramidSent=0;

  send(a,from,dest,points,police,dispersing,delay) {
    const start=toWorld(from,a);
    // Retain one lightweight pose per walker. Never hold the source
    // session or its colliders after a calendar/streaming handoff.
    const pose={...a,hidden:false,visible:true,motion:undefined,gait:undefined,boardRise:0,duck:0};
    this.walkers.push({...start,pose,points,dest,police,dispersing,slot:0,delay,
      yaw:a.yaw+districts[from].yaw,age:0,arrived:false,closest:Infinity,stuck:0,speed:0});
    a.hidden=true;
    a.visible=false;
    a.inTransit=true;
    a.fallingBack=a.joining=a.closing=a.chanting=false;
    a.vx=a.vz=a.surge=0;
  }

  splitPyramid(s) {
    const {line,agents}=s.session.crowd;
    const limit=s.session.config.count===30 ? groupSize : 2*groupSize;
    if (this.pyramidSent>=limit || line.departed) return;
    for (const a of agents) {
      if (this.pyramidSent>=limit || this.walkers.length>=capacity) return;
      // Change coordinate systems only after physically reaching the
      // street mouth. Helpers, patients and reactions remain in the lane.
      if (a.side<=0 || a.z<=1.6 || a.inTransit || a.supportFor>=0 || a.aiding || a.patient>=0 ||
          a.eyeSting || a.duel?.reaction || a.duel?.stun || a.state==='stumble' ||
          a.state==='recover' || !available(a,s)) continue;
      let dest=-1, count=2;
      for (const site of this.events) {
        const i=site.district, n=this.pyramidCounts[i];
        if (i===pyramid || site.phase!=='riot' || n>=2) continue;
        if (n<count || n===count && distanceToPyramid[i]<distanceToPyramid[dest]) {
          dest=i;
          count=n;
        }
      }
      if (dest<0) return;
      const points=routePreview(pyramid,a,dest,false).points.slice(1);
      if (dest===toptaniIndex) {
        // The graph's penultimate node sits behind the mobile cordon.
        // Approach via the pavement at the eastern end of the barrier,
        // clear of both the parked truck and the right-hand rail.
        const bank=localRails[1];
        const x=bank.x+bank.w+3;
        points.splice(-2,1,toWorld(dest,{x,z:bank.z-9}),toWorld(dest,{x,z:bank.z+3}));
      }
      points.push(toWorld(dest,{x:count ? 3.2 : 1.55,z:-6}));
      this.send(a,pyramid,dest,points,false,false,0);
      this.pyramidCounts[dest]++;
      this.pyramidSent++;
      line.dispersed=true;
    }
  }

  // Called once after a line breaks. Medical crews and escorts retain their
  // jobs, and the remaining officers hold the rear rather than charging back.
  depart(m) {
    const s=m.state, {line,agents}=s.session.crowd;
    const opening=s.session.pyramidOpening;
    if (opening && m.event.district===pyramid) {
      if (opening.phase==='line') return;
      if (opening.phase==='disperse' && !line.recallPatrols) return this.splitPyramid(s);
    }
    const dispersing=!line.recallPatrols && line.advance<0 && !line.dispersed &&
      (m.owner==='police' || line.regroup>0 && line.regroup<4.5);
    if ((!line.recallPatrols && !dispersing) || line.departed || this.walkers.length>=capacity) return;
    if (dispersing) line.dispersed=true;
    else line.departed=true;
    const from=m.event.district, next=nextGathering(from,this.events);
    const gate=closestGate(from,s.session.director.focus);
    const destination=districts[next].short;
    line.notice=dispersing ? 'FNSH advances · Crowd dispersing' : 'FNSH → '+gate.name+' · Turma → '+destination;
    const slots=[0,0];
    const guards=this.walkers.filter(w=>w.police && w.dest===gate.district).length;
    // A healthy shield bearer leads. Never send an injured actor to
    // replace a retired colleague or pull a medic from a casualty.
    const ordered=agents.slice().sort((a,b)=>Number(b.unit==='fnsh')-Number(a.unit==='fnsh'));
    for (const a of ordered) {
      const police=a.side<0,index=police?0:1;
      if (dispersing && police || slots[index]>=groupSize || this.walkers.length>=capacity || !available(a,s) ||
          (police ? !a.fallingBack || a.duel.health<=48 || a.condition?.load>=.24 :
            a.supportFor>=0 || a.aiding || a.patient>=0)) continue;
      const n=slots[index]++;
      const dest=dispersing ? from : police?gate.district:next;
      const points=dispersing ? exitRoute(from,a,n) : police ? gate.points.slice(1,-1) :
        routePreview(from,a,next,false).points.slice(1);
      const post=guards+n;
      // Fill from the centre out. A second detail takes the next row.
      if (!dispersing) points.push(toWorld(dest,police ? {
        x:[-.52,.52,-1.56,1.56,-2.6,2.6][post%groupSize],
        z:-gate.depth+1.2*Math.floor(post/groupSize)
      } : {x:(n%3-1)*1.65+3.2,z:-6-1.8*Math.floor(n/3)}));
      this.send(a,from,dest,points,police,dispersing,n*.19);
    }
  }

  near(p) { return this.walkers.some(w=>gap(w,p)<95); }

  step(sim,dt,active,nearby) {
    if (active) this.depart(active);
    if (!this.walkers.length) return;
    this.elapsed+=dt;
    if (this.elapsed+1e-8<1/15) return;
    const delta=Math.min(.1,this.elapsed);
    this.elapsed=0;
    for (let i=this.walkers.length-1;i>=0;i--) {
      const w=this.walkers[i];
      w.age+=delta;
      if (!w.police && (w.age>600 || w.arrived && w.age>90 && gap(w,sim.player)>100)) {
        this.walkers.splice(i,1);
        continue;
      }
      if (w.arrived || w.age<w.delay) continue;
      if (w.age>600) { w.speed=0; continue; }
      const dest=w.dispersing ? undefined : active?.event.district===w.dest?active:nearby.find(m=>m.event.district===w.dest);
      const goal=w.points[w.slot];
      const last=w.slot===w.points.length-1;
      const remaining=gap(w,goal);
      // A sidestep can move the feet without getting closer. Settle in
      // the first free gap instead of orbiting an occupied formation slot.
      if (remaining<w.closest-.04) { w.closest=remaining; w.stuck=0; }
      else w.stuck+=delta;
      let reachedGroup=false;
      if (last && dest && remaining<9 && w.stuck>.6) {
        // The moving rear row may already extend across the arrival point.
        // Join a real ally there, never push through the row to its centre.
        const q=toLocal(w.dest,w);
        reachedGroup=dest.state.session.crowd.agents.some(a=>!a.hidden && a.visible!==false &&
          (a.side<0)===w.police && gap(a,q)<1.65);
      }
      if (reachedGroup || remaining<(last ? .55 : 1.6) || w.stuck>1.2 && remaining<3.8) {
        if (!last) { w.slot++; w.closest=Infinity; w.stuck=0; continue; }
        w.arrived=true;
        if (w.police) {
          w.pose.shield=w.pose.unit==='fnsh' ? 1 : 0;
          w.pose.stance=1;
          w.pose.fallingBack=false;
        }
        w.speed=0;
        w.age=0;
        w.yaw=districts[w.dest].yaw+(w.police?Math.PI:0);
        if (dest) {
          for (const a of dest.state.session.crowd.agents)
            if (!a.hidden && (a.side<0)===w.police) a.morale=Math.min(100,a.morale+1.5);
        }
        continue;
      }
      const bearing=Math.atan2(goal.x-w.x,goal.z-w.z);
      const speed=w.dispersing ? 4.2 : w.police?3.3:2.85;
      const distance=Math.min(remaining,speed*delta);
      let moving=false;
      for (const angle of steer) {
        const direction=bearing+angle*(w.pose.id%2?1:-1);
        const dx=Math.sin(direction)*distance,dz=Math.cos(direction)*distance;
        const p={x:w.x+dx,z:w.z+dz,y:0};
        if (gap(p,sim.player)<.78 || this.walkers.some(other=>other!==w && gap(p,other)<.78) ||
            railHit(rails,w.x,.8,w.z,dx,0,dz,.32,true)) continue;
        p.y=groundHeight(p.x,p.z)+.08;
        if (sim.world?.clearance && !sim.world.clearance(p,1.78,.32)) continue;
        if (active && occupied(p,active) || nearby.some(m=>occupied(p,m))) continue;
        if (sim.state?.cars?.some(c=>Math.abs(c.x-p.x)<4 && Math.abs(c.z-p.z)<4 &&
            !clearBay(p,{...c,yaw:c.heading},1.1,2.55))) continue;
        w.x=p.x;w.z=p.z;w.y=p.y;
        const turn=direction+Math.PI-w.yaw;
        w.yaw+=Math.atan2(Math.sin(turn),Math.cos(turn))*.55;
        w.speed=speed;
        moving=true;
        break;
      }
      if (!moving) w.speed=0;
    }
  }
}
