import type { NPC } from '../../shared/engine.mjs';
import type { CareerPeer } from './CareerConnections';

type Visitor = { actor:NPC, goal:CareerPeer };

// Render-only mirrors. Never insert a network position in the local mission,
// physics, combat, wallet or checkpoint arrays. The server expires membership.
export class PeerStream {
  private visitors = new Map<string,Visitor>();
  receive(peers:CareerPeer[]) {
    for (const key of this.visitors.keys()) if (!peers.some(p=>p.id===key)) this.visitors.delete(key);
    for (const goal of peers.slice(0,3)) {
      if (![goal.x,goal.z,goal.yaw].every(Number.isFinite)) continue;
      const known = this.visitors.get(goal.id);
      if (known) known.goal = goal;
      else this.visitors.set(goal.id,{goal,actor:{
        id:'career-visitor-'+goal.id, kind:'civilian', motion:'walk', role:'visitor',
        x:goal.x,z:goal.z, heading:goal.yaw, speed:0, health:100, weapon:null, downUntil:0
      }});
    }
  }
  append(target:NPC[],dt:number) {
    for (const {actor,goal} of this.visitors.values()) {
      const dx=goal.x-actor.x, dz=goal.z-actor.z, d=Math.hypot(dx,dz);
      const w=d>12?1:1-Math.exp(-10*dt);
      actor.x+=dx*w;
      actor.z+=dz*w;
      actor.heading=goal.yaw;
      actor.speed=dt>0 && d<=12 ? Math.min(7,d*w/dt) : 0;
      actor.anim=actor.speed>.25?(actor.speed>3?'run':'walk'):'idle';
      target.push(actor);
    }
  }
}
