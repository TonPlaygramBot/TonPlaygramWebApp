import {quietStreet,watchOnDuty,watchIncident} from './neighbourhoodWatch.mjs';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {forceBehavior, pursuitGoal, vehicleBlocks} from '../shared/forceTactics.mjs';
import {crowdNeighbors, separateCrowd} from '../shared/crowdBehavior.mjs';
import {steerNPC} from '../shared/npcNavigation.mjs';
import {citySpatialGrids, vehicleSize} from '../shared/trafficSimulation.mjs';
import {MOTOR} from './playerCore.mjs';
import {drivePatrol, stopPatrol} from './patrolDriving.mjs';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const ground=p=>({x:p.x,y:groundHeight(p.x,p.z)+.08,z:p.z});
const knee=p=>({x:p.x,y:groundHeight(p.x,p.z)+.5,z:p.z});
const point=p=>({x:p.x,z:p.z});
export const isOfficer=n=>n.kind==='police'||n.kind==='soldier'||n.kind==='military';

/** Local Career only. All decisions in a tick use the same observations,
 * including the wanted meter, delayed dispatch and transitions between modes. */
export class PolicePursuit {
  constructor(sim){
    this.sim=sim;
    this.sighted=new Set();
    this.tracking=new WeakSet();
  }
  withdraw(p){
    this.report=null;
    this.tracking=new WeakSet();
    this.sighted.clear();
    this.fallback={...point(p),until:this.sim.state.elapsed+5};
    for(const u of this.sim.state.units)if(u.target===p.id&&!u.custody){
      Object.assign(u,{target:null,duty:'returning',responding:false,regroup:true,path:[],nextRoute:0,pursuitRole:null});
      stopPatrol(u);
    }
  }
  observe(p,env,grids){
    this.grids=grids;
    this.sighted.clear();
    const {state}=this.sim,now=state.elapsed;
    this.watchPaused=!!p.wanted&&!quietStreet(state,p);
    if(p.arrest)this.handledCrime=p.lastCrime;
    if(!p.wanted||p.failed||p.finished||p.health<=0){
      if(this.report){this.report=null;this.tracking=new WeakSet();}
      return false;
    }
    const incident=!this.watchPaused&&this.handledCrime!==p.lastCrime&&watchIncident(p,now);
    let witness,nearest=42;
    const cars=grids.vehicles.near(p.x,p.z,96).filter(c=>c.id!==p.carId);
    for(const n of grids.people.near(p.x,p.z,85)){
      if(!isOfficer(n)||n.health<=0||n.custody||n.airDeploying)continue;
      const watcher=watchOnDuty(state,n);
      if(watcher&&(this.watchPaused||!quietStreet(state,n)))continue;
      const mounted=n.motion==='drive'&&!n.deployed;
      const key=mounted?n.unit:n.id;
      if(!key||this.sighted.has(key)||distance(n,p)>=(mounted?85:65))continue;
      if(!env.clear(n,p,cars,mounted?n.unit:undefined))continue;
      this.sighted.add(key);
      if(incident&&watcher&&n.motion!=='drive'&&!(n.hitUntil>now)){
        const gap=distance(n,p);
        if(gap<nearest){nearest=gap;witness=n;}
      }
    }
    if(witness&&this.sim.arrest.provoke(witness,'unarmed')){
      this.handledCrime=p.lastCrime;
      const name=witness.role==='plainclothes'?'Policia civile':witness.role==='operacionale'?'Operacionale':'Shqiponja';
      this.sim.body.notice=name+' · Ndalo ose dorëzohu';
    }
    const visible=this.sighted.size>0;
    if(visible||!this.report||this.report.at>now||p.lastCrime>this.report.at){
      const {travelX,travelZ}=this.sim.body;
      const moving=!p.carId&&Math.hypot(travelX,travelZ)>.2;
      this.report={...point(p),at:now,carId:p.carId,aircraftId:p.aircraftId,
        speed:Math.abs(p.speed||0),heading:moving?Math.atan2(-travelX,-travelZ):p.heading||0};
    }
    return visible;
  }

  drive(u,crew,convoy,dt,env){
    const now=this.sim.state.elapsed,report=this.report;
    if(!report||now-report.at>35){
      Object.assign(u,{target:null,duty:'returning',responding:false,regroup:true,path:[],nextRoute:0,pursuitRole:null});
      stopPatrol(u);return;
    }
    // An empty parked car cannot spot anyone. A fresh radio report can
    // recall the crew even if the suspect entered a car around a corner.
    const visible=this.sighted.has(u.id);
    u.lastSeen={...report};u.lastSeenAt=report.at;
    const order=pursuitGoal(u,report,convoy,now,visible);
    u.pursuitRole=order.role;
    const outside=crew.some(n=>n.deployed);
    const onFoot=!report.carId&&!report.aircraftId;
    u.regroup=outside&&(!onFoot||order.role==='hold');
    u.duty=visible?'responding':'search';
    if(outside||order.role==='hold'){
      if(outside&&!u.regroup)u.duty='onscene';
      stopPatrol(u);return;
    }
    const range=distance(u,report);
    if(onFoot&&range<19&&u.speed<.5){
      u.duty='onscene';stopPatrol(u);return;
    }
    // Close on the reported street before spreading out to search. A
    // secondary car can still take a directed route to an interception.
    const goal=onFoot||(!visible&&range>20)?report:order.goal;
    drivePatrol(this.sim,u,goal,onFoot,dt,env,this.grids);
  }

  // Choose a reachable point immediately outside a real door. If the
  // pavement is blocked try the other side, never snap to a distant verge.
  door(n,u,env){
    const {width,length}=vehicleSize(u),c=Math.cos(u.heading),s=Math.sin(u.heading);
    const grids=citySpatialGrids(this.sim.state);
    const cars=grids.vehicles.near(u.x,u.z,16),people=grids.people.near(u.x,u.z,6);
    const side=n.seat%2?1:-1,offset=(Math.floor((n.seat||0)/2)-.5)*Math.min(length*.3,1.2);
    const candidates=[];
    const clear=(a,b)=>env.clear(a,b)&&this.sim.world.clear(knee(a),knee(b))&&
      !cars.some(car=>vehicleBlocks(a,b,car,.4));
    for(const z of [offset,-offset])for(const sign of [side,-side]){
      const x=sign*(width/2+.78),q={x:u.x+c*x+s*z,z:u.z-s*x+c*z};
      if(!this.sim.world.clearance(ground(q),MOTOR.standing,.4)||!env.clear(u,q)||!this.sim.world.clear(knee(u),knee(q)))continue;
      if(cars.some(car=>car!==u&&vehicleBlocks(u,q,car,.42)))continue;
      if(people.some(o=>o!==n&&o.motion!=='drive'&&o.health>0&&!o.carId&&distance(o,q)<.85))continue;
      if(!n.deployed)return q;
      if(clear(n,q)){candidates.push({q,cost:distance(n,q)});continue;}
      // A blocked door on the near side can leave the other side reachable
      // around the bumper. Approach that corner before aiming at the seat.
      for(const end of [-1,1]){
        const dz=end*(length/2+.8);
        const corner={x:u.x+c*x+s*dz,z:u.z-s*x+c*dz};
        if(clear(n,corner)&&clear(corner,q)&&this.sim.world.clearance(ground(corner),MOTOR.standing,.4))
          candidates.push({q,corner,cost:distance(n,corner)+distance(corner,q)});
      }
      candidates.push({q,cost:distance(n,q)+20});
    }
    return candidates.sort((a,b)=>a.cost-b.cost)[0];
  }

  crew(n,u,dt,env){
    const wreck=u.destroyed||u.burning;
    if(n.deployed){
      if(wreck||!u.regroup)return false;
      const door=this.door(n,u,env);
      if(!door){n.speed=0;n.anim='idle';return true;}
      if(door.corner||distance(n,door.q)>.55||!this.canReach(n,door.q)){
        this.move(n,door.corner||door.q,6,dt,env);return true;
      }
      n.deployed=false;
    }else if(wreck||u.duty==='onscene'){
      const door=this.door(n,u,env);
      if(door){
        Object.assign(n,door,{deployed:true,motion:'walk',speed:0,anim:'idle',walkPlan:null,walkDetour:null});
        return true;
      }
    }
    if(!n.deployed){
      Object.assign(n,point(u),{motion:'drive',anim:u.forceVehicle?.includes('bike')?'ride':'drive',
        heading:u.heading,speed:u.speed});
      return true;
    }
    return false;
  }

  canReach(n,p){
    const cars=citySpatialGrids(this.sim.state).vehicles.near(n.x,n.z,16);
    return this.sim.hooks.life.clear(n,p)&&this.sim.world.clear(knee(n),knee(p))&&!cars.some(c=>vehicleBlocks(n,p,c,.1));
  }

  onWatchBreak(n){
    return watchOnDuty(this.sim.state,n)&&(this.watchPaused||!quietStreet(this.sim.state,n));
  }

  officer(n,u,dt,env){
    if(u&&this.crew(n,u,dt,env))return true;
    const p=this.sim.player,now=this.sim.state.elapsed;
    const back=this.fallback;
    if(back && now<back.until && !p.wanted && distance(n,back)<14 && !u){
      const k=17/Math.max(.1,distance(n,back));
      this.move(n,{x:back.x+(n.x-back.x)*k,z:back.z+(n.z-back.z)*k},3.2,dt,env);
      return true;
    }
    if(!this.report||!p.wanted||p.health<=0||p.failed||p.finished)return false;
    if(p.arrest&&p.arrest.phase!=='pursuit')return false;
    const visible=this.sighted.has(n.id);
    if(visible||u?.target===p.id)this.tracking.add(n);
    if(!this.tracking.has(n))return false;
    const profile=forceBehavior(n);
    if(!visible&&now-this.report.at>=profile.searchSeconds){
      this.tracking.delete(n);
      return false;
    }
    n.lastSeen=point(this.report);n.lastSeenAt=this.report.at;
    const range=distance(n,n.lastSeen);
    // Keep the existing warning, surrender and resistance windows. Only a
    // present officer, with a clear path, may initiate contact.
    if(p.arrest)return env.officerAction(n,p,dt,env);
    if (this.sim.streetKitOnly) {
      // Pursue the last observation, without entering the shared ranged
      // engagement tree. Custody requires an officer within reach on foot.
      if (visible && range < 2.3 && !p.carId && !p.aircraftId &&
          Math.abs(this.sim.body.y-groundHeight(n.x,n.z))<1.8 && this.canReach(n,p) &&
          this.sim.arrest.provoke(n,'street')) return env.officerAction(n,p,dt,env);
      this.follow(n,dt,env,visible);
      return true;
    }
    const suppressed=now-n.lastDamage<1.1||now<n.reloadUntil;
    // Let the existing tactics handle stationary engagements, cover, injury
    // and firing. Officers with a car reboard instead of chasing it on foot.
    if(visible&&(suppressed||n.guardPost||p.carId||p.aircraftId||
       range<(p.speed>2?9:profile.holdDistance)))return false;
    if(!visible&&this.sim.body.seen[n.id])this.sim.body.seen[n.id].visible=false;
    this.follow(n,dt,env,visible);
    return true;
  }

  follow(n,dt,env,visible=this.sighted.has(n.id)){
    const r=this.report,d=distance(n,r),profile=forceBehavior(n);
    const stride=MOTOR.run+.9+(profile.runSpeed-3.6);
    const lead=visible&&!r.carId&&d>5?Math.min(4,r.speed*d*.035):0;
    const ahead={x:r.x-Math.sin(r.heading)*lead,z:r.z-Math.cos(r.heading)*lead};
    const goal=lead&&env.clear(n,ahead)?ahead:r;
    const speed=Math.min(stride,Math.max(0,d-1.2)*3);
    this.move(n,goal,speed,dt,env);
  }

  move(n,goal,speed,dt,env){
    if(speed<.05){n.speed=0;n.anim='idle';return;}
    const {world,state}=this.sim;
    const grids=citySpatialGrids(state),cars=grids.vehicles.near(n.x,n.z,21);
    const clearCars=(a,b)=>!cars.some(c=>vehicleBlocks(a,b,c,.4));
    const clear=(a,b)=>clearCars(a,b)&&env.clear(a,b)&&world.clear(knee(a),knee(b))&&world.clearance(ground(b),MOTOR.standing,.36);
    const dest=steerNPC(n,goal,clear,state.elapsed,clearCars);
    const q=ground(n),d=distance(n,dest);
    const step=Math.min(d,dt*Math.min(speed,(n.speed||0)+14*dt));
    if(step>0){
      world.move(q,(dest.x-n.x)*step/d,(dest.z-n.z)*step/d,MOTOR.standing);
      const nearby=grids.people.near(n.x,n.z,4);
      separateCrowd(q,crowdNeighbors(n,nearby),dt,.96);
    }
    const travel=distance(n,q);
    if(travel>.0001&&travel<=step+1.8*dt+.001&&clearCars(n,q)&&world.clearance(q,MOTOR.standing)){
      n.heading=Math.atan2(n.x-q.x,n.z-q.z);
      n.x=q.x;n.z=q.z;n.speed=travel/dt;
    }else n.speed=0;
    n.anim=n.speed>2.65?'run':n.speed>.1?'walk':'idle';
    n.tacticCache=null;n.aimSince=undefined;
  }
}
