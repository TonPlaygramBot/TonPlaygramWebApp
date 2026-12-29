import {citySpatialGrids,vehicleSeparation,registerRoadObstacles} from '../../shared/trafficSimulation.mjs';
import {quietStreet} from '../neighbourhoodWatch.mjs';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const eligible=n=>n.kind==='police' && n.health>0 && !n.custody && !n.unit && n.motion!=='drive' && !n.airDeploying;

// Only displaced bins belong to the live set. Originals remain immutable in the
// spatial source and the renderer. Offsets are local to one Career session.
export class MovableBins {
  moves=new Map();
  jobs=new Map();
  revision=0;
  constructor(sim){
    this.sim=sim;
    registerRoadObstacles(sim.state,this.moves);
  }
  translate(bin,x,z,actor){
    const {state,world,combat}=this.sim;
    const grids=citySpatialGrids(state), shape={x,z,heading:bin.solid.yaw,w:1.56,d:.99};
    if(grids.vehicles.near(x,z,12).some(c=>vehicleSeparation(shape,c))||
       grids.people.near(x,z,2).some(n=>n!==actor&&n.health>0&&n.motion!=='drive'&&gap(n,shape)<1.16))return false;
    if(!world.rollBin(bin.solid,x,z))return false;
    const fire=combat.fixtureFires.get(bin.solid.id);
    if(fire){fire.x+=x-bin.x;fire.z+=z-bin.z;fire.y+=bin.solid.minY-bin.y;}
    bin.x=x;bin.z=z;bin.y=bin.solid.minY;
    this.revision++;
    return true;
  }
  push(dt){
    const {state,world,body:b,player:p,intent:i,arrest}=this.sim;
    if(!b.grounded||p.carId||p.aircraftId||b.interaction!=='free'||b.action||b.resting||
       p.health<=0||arrest.locked||Math.hypot(i.x,i.y)<.35)return;
    let closest=1.34,chosen;
    for(const s of world.nearby(p.x,p.z)){
      if(!s.wheeled||Math.abs(b.y-s.minY)>.35)continue;
      const x=(s.minX+s.maxX)/2,z=(s.minZ+s.maxZ)/2;
      const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
      if(d>=closest||d<.45)continue;
      const c=Math.cos(b.yaw),sn=Math.sin(b.yaw);
      const dirX=c*i.x-sn*i.y,dirZ=-sn*i.x-c*i.y;
      const length=Math.hypot(dirX,dirZ);
      if(dx*dirX+dz*dirZ<.86*d*length)continue;
      const u=Math.abs(dx*Math.cos(s.yaw)-dz*Math.sin(s.yaw));
      const v=Math.abs(dx*Math.sin(s.yaw)+dz*Math.cos(s.yaw));
      if(Math.hypot(Math.max(0,u-.78),Math.max(0,v-.495))>.46)continue;
      closest=d;chosen={s,x,z,ux:dirX/length,uz:dirZ/length};
    }
    if(!chosen||!quietStreet(state,p))return;
    const {s,x,z,ux,uz}=chosen,key=s.id.slice(4);
    if(!this.moves.has(key)&&this.moves.size>=8)return;
    const bin=this.moves.get(key)??{key,solid:s,x,z,y:s.minY,home:{x,z}};
    const q={x:x+ux*dt*1.35,z:z+uz*dt*1.35};
    if(gap(q,bin.home)>10||!this.translate(bin,q.x,q.z,p))return;
    this.moves.set(key,bin);
    bin.touched=state.elapsed;
    b.pushUntil=state.elapsed+.16;
  }
  step(){
    if(!this.moves.size)return;
    const {state,player,combat}=this.sim,now=state.elapsed;
    if(now<this.nextScan)return;
    this.nextScan=now+.45;
    for(const bin of this.moves.values()){
      const clear=now-bin.touched>2 && gap(player,bin)>2 && !combat.fixtureFires.has(bin.solid.id) &&
        (!player.arrest||player.arrest.phase==='pursuit') && quietStreet(state,bin);
      if(bin.assigned && (!clear||!eligible(bin.assigned)||now>bin.until)){
        this.jobs.delete(bin.assigned);
        bin.assigned=null;
      }
      if(!clear||bin.assigned)continue;
      let best=95;
      for(const n of citySpatialGrids(state).people.near(bin.x,bin.z,best)){
        if(!eligible(n)||this.jobs.has(n)||!quietStreet(state,n))continue;
        const d=gap(n,bin);
        if(d<best){best=d;bin.assigned=n;}
      }
      if(bin.assigned){
        bin.until=now+35;
        this.jobs.set(bin.assigned,bin);
      }
    }
  }
  officer(n,dt){
    const bin=this.jobs.get(n);
    if(!bin||!eligible(n))return false;
    const {state,combat,player,hooks}=this.sim;
    if(state.elapsed-bin.touched<2 || combat.fixtureFires.has(bin.solid.id)||gap(player,bin)<2)return false;
    const d=gap(bin,bin.home);
    if(d<1e-6){this.jobs.delete(n);this.moves.delete(bin.key);this.revision++;return false;}
    const dx=(bin.home.x-bin.x)/d,dz=(bin.home.z-bin.z)/d;
    const behind={x:bin.x-dx*1.28,z:bin.z-dz*1.28};
    const reach=gap(n,behind);
    if(reach<.53){
      const step=Math.min(d,dt*1.25);
      if(!this.translate(bin,step===d?bin.home.x:bin.x+dx*step,step===d?bin.home.z:bin.z+dz*step,n))return true;
      if(step===d){
        this.jobs.delete(n);this.moves.delete(bin.key);
        n.anim='idle';n.speed=0;return true;
      }
      behind.x+=step*dx;behind.z+=step*dz;
    }
    hooks.life.pursuit.move(n,behind,reach<.53?1.25:3.5,dt,hooks.life);
    if(reach<.53)n.heading=Math.atan2(-dx,-dz);
    return true;
  }
}
