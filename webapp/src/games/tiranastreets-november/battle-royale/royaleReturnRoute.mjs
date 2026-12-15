// Both the optional recovery beacons and the ring compass check a copy of
// the real avatar capsule. Never steer the player or move the camera here.
const raise=({x,y,z})=>({x,y:y+1,z});
export function walkSegment(world,q,dx,dz,cars){
 const x=q.x+dx,z=q.z+dz,from=raise(q);
 if(world.move(q,dx,dz,1.78,.28)||Math.hypot(x-q.x,z-q.z)>.08)return false;
 const floor=world.surface(q.x,q.z,q.y+.28);
 if(!Number.isFinite(floor)||Math.abs(q.y-floor)>.32||!world.clearance(q,1.78,.42))return false;
 q.y=floor;
 return world.clear(from,raise(q),cars);
}

// A small forward-facing grid, rotated to the current ring. Score edges
// before doing expensive collision work. Never draw an untested edge.
const CELL=1.8, LIMIT=18, ATTEMPTS=64, PER_TICK=4, BUDGET_MS=1.6;
const steps=[[1,0],[1,1],[1,-1],[0,1],[0,-1],[-1,1],[-1,-1],[-1,0]];
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const degrees=(a,b)=>Math.atan2(b.x-a.x,a.z-b.z)*180/Math.PI;
const clock=()=>performance.now();

function walkEdge(world,from,to,cars,blocksStep){
 const q={x:from.x,y:from.y,z:from.z};
 // Diagonals need three checks to sample the intervening floor.
 const count=Math.ceil(distance(from,to)/.90001);
 const dx=(to.x-from.x)/count,dz=(to.z-from.z)/count;
 for(let i=0;i<count;i++){
  if(!walkSegment(world,q,dx,dz,cars)||blocksStep?.(world,from,q,cars))return null;
 }
 return q;
}

// Read the first bend for the text hint. Keep every checked waypoint on
// the map, including the connector from the current player position.
function describe(start,points,ring){
 const bends=[];
 let length=0,previous=start,turnIn=0;
 for(let i=0;i<points.length;i++){
  const p=points[i];
  length+=distance(previous,p);
  if(p.direction!==points[i+1]?.direction){
   if(!bends.length)turnIn=length;
   bends.push({x:p.x,z:p.z});
  }
  previous=p;
 }
 const direct=degrees(start,ring),heading=degrees(start,points[0]);
 return {degrees:heading,detour:Math.cos((direct-heading)*Math.PI/180)<.94,
  trail:{points:points.map(({x,z})=>({x,z})),meters:Math.ceil(length-1e-6),
   next:bends.length>1?{degrees:degrees(bends[0],bends[1]),meters:Math.ceil(turnIn-1e-6)}:null}};
}

export class ReturnRoute {
 queue=[];
 visited=new Set(['0,0']);
 attempts=0;
 path=[];
 failed=false;
 traffic=[];
 revision=0;
 // Parked vehicles usually stay fixed for a whole plan. Record poses by
 // value because the simulation mutates vehicles in place between ticks.
 observe(cars){
  if(cars.length===this.traffic.length&&cars.every((c,i)=>{
   const saved=this.traffic[i];
   return c.x===saved.x&&c.z===saved.z&&c.heading===saved.heading&&c.model===saved.model;
  }))return;
  this.traffic=cars.map(({x,z,heading,model})=>({x,z,heading,model}));
  this.revision++;
 }
 constructor(origin,goal,time,side=1){
  this.origin=origin;
  this.goal=goal;
  this.time=time;
  this.side=side;
  const d=distance(origin,goal);
  this.forward={x:(goal.x-origin.x)/d,z:(goal.z-origin.z)/d};
  this.nearest=d;
  this.expand({...origin,i:0,j:0,cost:0});
 }
 current(player,goal,now){
  if(this.failed||now<this.time||now-this.time>2.4||distance(goal,this.goal)>2.5)return false;
  if(distance(player,this.origin)<1.25&&Math.abs(player.y-this.origin.y)<.35)return true;
  return this.path.some(p=>distance(player,p)<1.4&&Math.abs(player.y-p.y)<.35);
 }
 expand(parent){
  const {origin,forward,goal}=this;
  for(let direction=0;direction<steps.length;direction++){
   const [di,dj]=steps[direction],i=parent.i+di,j=parent.j+dj*this.side;
   const key=i+','+j;
   if(this.visited.has(key))continue;
   const cost=parent.cost+CELL*Math.hypot(di,dj);
   if(cost>LIMIT+.00001)continue;
   const x=origin.x+CELL*(forward.x*i-forward.z*j),z=origin.z+CELL*(forward.z*i+forward.x*j);
   const remaining=Math.hypot(goal.x-x,goal.z-z);
   const score=cost+remaining*1.85+(direction===parent.direction?0:.15);
   this.queue.push({parent,i,j,key,x,z,cost,remaining,score,direction});
  }
 }
 advance(world,start,ring,cars,readClock=clock){
  const nodes=this.advanceNodes(world,start,ring,cars,readClock);
  return nodes&&describe(start,nodes,ring);
 }
 // Entrants use the checked floor at each bend. Keep the player's 2D
 // compass format separate, and avoid building HUD data for every bot.
 // The operation bound remains in force even on low-precision clocks.
 // A slow sweep can finish, but no further edge starts after the deadline.
 advanceNodes(world,start,ring,cars,readClock=clock,blocksStep,arrived){
  const until=readClock()+BUDGET_MS;
  this.observe(cars);
  for(let n=0;n<PER_TICK&&this.attempts<ATTEMPTS&&this.queue.length&&readClock()<until;n++){
   let k=0;
   for(let i=1;i<this.queue.length;i++)if(this.queue[i].score<this.queue[k].score)k=i;
   const [edge]=this.queue.splice(k,1);
   if(this.visited.has(edge.key))continue;
   this.attempts++;
   const end=walkEdge(world,edge.parent,edge,cars,blocksStep);
   if(!end)continue;
   this.visited.add(edge.key);
   edge.y=end.y;
   edge.revision=this.revision;
   // A hidden teammate may be only a metre away through a wall. A useful
   // meeting point can be farther away, even at the end of a single edge.
   // Keep searching until a checked edge actually reaches that area.
   if(arrived?arrived(edge):edge.remaining<this.nearest){
    this.nearest=edge.remaining;
    const path=[];
    for(let at=edge;at.parent;at=at.parent)path.push(at);
    this.path=path.reverse();
    if(arrived||edge.remaining<=Math.max(.95,ring.radius-2.5)||edge.cost+CELL>LIMIT+.00001){
     this.queue.length=0;
     break;
    }
   }
   this.expand(edge);
  }
  if(this.path.length<(arrived?1:2))return null;
  // Reconnect only to the player's own segment, never across a corner.
  // A new obstruction or a different floor invalidates the whole plan.
  let index=0,nearest=Infinity;
  for(let i=0;i<this.path.length;i++){
   const a=this.path[i].parent,b=this.path[i],x=b.x-a.x,z=b.z-a.z;
   const t=Math.max(0,Math.min(1,((start.x-a.x)*x+(start.z-a.z)*z)/(x*x+z*z)));
   const offset=Math.hypot(a.x+t*x-start.x,a.z+t*z-start.z);
   if(offset>=nearest||Math.abs(a.y+t*(b.y-a.y)-start.y)>.35)continue;
   nearest=offset;
   index=distance(start,b)<.38?i+1:i;
  }
  if(nearest>.82){this.failed=true;return null;}
  if(index>=this.path.length){this.failed=true;return null;}
  const rest=this.path.slice(index);
  const first=rest[0];
  if(distance(start,first)>2.9){this.failed=true;return null;}
  if(distance(start,this.origin)>.001||Math.abs(start.y-this.origin.y)>.001){
   const join=walkEdge(world,start,first,cars,blocksStep);
   if(!join||Math.abs(join.y-first.y)>.32){this.failed=true;return null;}
  }
  // Collision geometry is static over this short plan, traffic is not.
  for(let i=0;i<rest.length;i++){
   const to=rest[i],from=i?rest[i-1]:start;
   if(to.revision===this.revision)continue;
   if(cars.some(c=>distance(c,to)<10)&&!world.clear(raise(from),raise(to),cars)){
    this.failed=true;
    return null;
   }
   to.revision=this.revision;
  }
  return rest;
 }
}
