import {nearestNode,route} from '../../shared/engine.mjs';
import {setFireTruck,trafficLanePoints,citySpatialGrids,trafficDecision,vehicleSeparation} from '../../shared/trafficSimulation.mjs';
import {groundHeight} from '../../../tirana-east/terrainCore.mjs';

// Road access anchors from the project's OSM archive (not operational data).
// Dispatch owns only a single local service truck, never changes the police fleet.
export const FIRE_BASES=[
  {id:'way/1110880022',x:2300,z:-1810},
  {id:'way/1170404062',x:-1493,z:-40},
  {id:'way/1267975894',x:-4515,z:-1098},
  {id:'node/12079266478',x:-4094.5,z:1878.1}
];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const roads=(a,b)=>trafficLanePoints(route(nearestNode(a.x,a.z),nearestNode(b.x,b.z)));

export class FireResponse {
  constructor(sim,plan=roads){
    this.sim=sim;
    this.plan=plan;
    this.calls=new Map();
  }
  alert(id,site){
    if(this.calls.size>=12||this.calls.has(id))return;
    this.calls.set(id,{id,site,ready:this.sim.state.elapsed+4.5,bases:0});
  }
  get truck(){return this.unit;}
  available(call){
    const {combat}=this.sim;
    return combat.fixtureFires.get(call.id)===call.site || combat.fires.get(call.id)===call.site;
  }
  dispatch(call){
    const site=call.site.car??call.site;
    const base=[...FIRE_BASES].sort((a,b)=>distance(site,a)-distance(site,b))[call.bases++];
    const path=this.plan(base,site),now=this.sim.state.elapsed;
    // Never substitute a straight line across a block for a missing lane.
    if(!path.length||distance(path.at(-1),site)>45){
      if(call.bases===FIRE_BASES.length)this.calls.delete(call.id);
      call.ready=now+1;
      return;
    }
    const a=path[0],b=path[1]??site;
    const unit={...a,id:'career-fire-engine',service:true,model:'fire-engine',w:2.36,d:6.85,heading:Math.atan2(a.x-b.x,a.z-b.z),
      phase:'respond',cruise:17,speed:0,base,spray:0};
    const {vehicles}=citySpatialGrids(this.sim.state);
    if(vehicles.near(a.x,a.z,16).some(c=>vehicleSeparation(unit,c))){
      call.bases--;call.ready=now+2;return;
    }
    this.call=call;this.unit=unit;setFireTruck(this.sim.state,unit);this.index=1;this.path=path;this.movedAt=now;
    this.sim.event('fire-dispatch',{base:base.id});
  }
  clear(){this.unit=undefined;setFireTruck(this.sim.state);}
  leave(){
    const truck=this.unit;
    this.calls.delete(this.call.id);
    truck.phase='return';truck.spray=0;truck.target=undefined;
    this.path=this.plan(truck,truck.base);this.index=0;
    this.movedAt=this.sim.state.elapsed;
    if(!this.path.length||distance(this.path[0],truck)>25)this.clear();
  }
  step(dt){
    if(!this.unit&&!this.calls.size)return;
    const {state,world,combat}=this.sim,now=state.elapsed;
    if(!this.unit){
      for(const [id,call] of this.calls){
        if(!this.available(call)){this.calls.delete(id);continue;}
        if(now>=call.ready){this.dispatch(call);break;}
      }
      return;
    }
    const truck=this.unit,call=this.call,site=call.site.car??call.site;
    if(truck.phase!=='return'){
      if(!this.available(call)){this.leave();return;}
      // Stop on the road, with a clear line from the roof monitor to the hit.
      if(distance(truck,site)<=22 && Math.abs((site.y??0)-groundHeight(truck.x,truck.z))<23){
        const nozzle={x:truck.x,y:groundHeight(truck.x,truck.z)+3.04,z:truck.z};
        const target={x:site.x,y:site.y??groundHeight(site.x,site.z)+1,z:site.z};
        const hit=world.cast(nozzle,unitVector(nozzle,target),Math.hypot(target.x-nozzle.x,target.y-nozzle.y,target.z-nozzle.z));
        if(hit.kind==='air'||hit.objectId===call.id){
          truck.speed=0;truck.phase='hose';truck.target=target;truck.spray+=dt;
          if(truck.spray>=3){
            if(call.site.car){
              call.site.street.fire=null;call.site.car.burning=false;combat.fires.delete(call.id);
            }else combat.fixtureFires.delete(call.id);
            this.sim.event('fire-out',{objectId:call.id});this.leave();
          }
          return;
        }
      }
      truck.spray=0;truck.target=undefined;truck.phase='respond';
    }
    const next=this.path[this.index];
    if(!next||now-this.movedAt>20){
      if(truck.phase==='return')this.clear();
      else this.leave();
      return;
    }
    const d=distance(truck,next);
    if(d<.05){this.index++;return;}
    const {vehicles,people}=citySpatialGrids(state);
    const nearby=vehicles.near(truck.x,truck.z,36);
    truck.heading=Math.atan2(truck.x-next.x,truck.z-next.z);
    const decision=trafficDecision(truck,nearby,people.near(truck.x,truck.z,25),now);
    const step=Math.min(d,Math.max(0,decision.gap),dt*Math.min(decision.target,truck.speed+dt*4.4));
    const x=truck.x+(next.x-truck.x)*step/d,z=truck.z+(next.z-truck.z)*step/d;
    if(!step||nearby.some(c=>c!==truck&&distance(truck,c)<15&&vehicleSeparation({...truck,x,z},c))){
      truck.speed=0;return;
    }
    truck.x=x;truck.z=z;truck.speed=step/dt;this.movedAt=now;
    if(d<=step+.05)this.index++;
  }
}

function unitVector(from,to){
  const x=to.x-from.x,y=to.y-from.y,z=to.z-from.z;
  const length=Math.hypot(x,y,z)||1;
  return {x:x/length,y:y/length,z:z/length};
}
