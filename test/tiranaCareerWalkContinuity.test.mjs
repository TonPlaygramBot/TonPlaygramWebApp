import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {FREE_ROAM,stepState} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {pedestrianIntent} from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';
import {updateCityLife} from '../webapp/src/games/tiranastreets-november/shared/cityLife.mjs';
import {onCarriageway} from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';

const point=([x,z])=>({x,z});
const walker=(from,to)=>({
  ...to,id:'walk-a',kind:'civilian',motion:'walk',health:100,panicUntil:0,
  path:[from,to],pathIndex:1
});
const intent=(n,world,elapsed=1)=>pedestrianIntent(n,{elapsed,players:{}},[],[n],world);

test('every directed walk approach in the loaded Tirana map chooses an actual connected exit',()=>{
  const links=new Map();
  for(const {a,b,walk} of WORLD.roads){
    if(!walk)continue;
    for(const [at,other] of [[a,b],[b,a]]){
      const key=at.join(',');
      if(!links.has(key))links.set(key,{at,neighbors:new Map()});
      links.get(key).neighbors.set(other.join(','),other);
    }
  }
  let checked=0;
  for(const [junction,{at,neighbors}] of links){
    for(const [from,origin] of neighbors){
      const n=walker(point(origin),point(at));
      intent(n,WORLD);
      const target=n.path[n.pathIndex],next=[target.x,target.z].join(',');
      assert.notEqual(next,junction,'self-target at '+junction);
      assert.ok(neighbors.has(next),'unconnected walk from '+junction+' to '+next);
      if(neighbors.size>1)assert.notEqual(next,from,'unnecessary reversal at '+junction);
      checked++;
    }
  }
  assert.ok(checked>50000,'expected full Tirana pedestrian graph');
});

test('short pavement links require actual progress and a rest cannot repeatedly reset itself',()=>{
  const world={roads:[[-5,0],[0,.4],[.4,.8],[.8,5]].map(([a,b])=>({a:[a,0],b:[b,0],walk:true}))};
  const n={...walker({x:-5,z:0},{x:0,z:0}),id:'c'};
  assert.equal(intent(n,world,0).speed,0);
  const resume=n.restUntil;
  assert.ok(resume>1);
  for(let t=.05;t<resume;t+=.05){
    assert.equal(intent(n,world,t).speed,0);
    assert.equal(n.visits,1);
    assert.equal(n.restUntil,resume);
  }
  const next=intent(n,world,resume+.1);
  assert.ok(next.speed>0);
  assert.deepEqual(next.goal,{x:.4,z:0});
  n.x=.4;
  assert.deepEqual(intent(n,world,resume+.6).goal,{x:.8,z:0});
  assert.equal(n.visits,2);
});

test('walkers and riders pass a player standing on a mapped junction and keep the connected exit',()=>{
  // Approach the same bend from either side with the real movement, crowd
  // separation, street collision and walking graph. citizen-4 would usually rest here.
  const a=point([-6.84,354.2]),at=point([-18,348.1]),b=point([-27.87,340.93]);
  const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
  for(const hz of [30,60,120])for(const motion of ['walk','cycle'])for(const [from,to] of [[a,b],[b,a]]){
    const t=4/gap(from,at);
    const n={...walker(from,at),id:motion==='walk'?'citizen-4':'citizen-7',motion,
      x:at.x+(from.x-at.x)*t,z:at.z+(from.z-at.z)*t,heading:Math.atan2(from.x-at.x,from.z-at.z),speed:0};
    const local={...at,id:'local',health:100,wanted:0,inputAt:-10,lastCrime:-100};
    const state={mode:'solo',phase:'active',missionId:FREE_ROAM.id,elapsed:0,players:{local},
      npcs:[n],traffic:[],units:[],cars:[],effects:[],policeVersion:1,dispatchQueue:{}};
    let closest=Infinity;
    for(let frame=0;frame<10*hz&&gap(n,to)>gap(at,to)-3;frame++){
      const before={x:n.x,z:n.z};
      stepState(state,1/hz);
      closest=Math.min(closest,gap(n,local));
      // One ordinary stride plus the capped separation impulse when touching.
      const correction=gap(n,local)<.78?1.8:0;
      assert.ok(gap(before,n)<=(n.speed+correction)/hz+1e-7,'no snap across the player');
      assert.equal(onCarriageway(n.x,n.z,.3),false);
      assert.equal(n.anim,motion==='cycle'?'ride':'walk');
    }
    assert.ok(closest>.73&&closest<1,'the player keeps their personal space');
    assert.ok(gap(n,to)<=gap(at,to)-3,'clears the bend without circling');
    assert.equal(n.visits,1);
    assert.deepEqual(n.path,[at,to]);
    assert.equal(n.pathIndex,1);
  }
});

test('passing alongside a waypoint needs a visible stationary occupant and forward progress in Career',()=>{
  const at=point([0,0]);
  function approach({mode='solo',speed=0,visible=true,x=0,offset=0,length=10,cars=[]}={}){
    const n={...walker(point([-8,0]),at),x,z:.8};
    const other={...at,id:'other',health:100,speed,x:offset};
    const world={roads:[{walk:true,a:[-8,0],b:[0,0]},{walk:true,a:[0,0],b:[length,0]}]};
    const result=pedestrianIntent(n,{mode,elapsed:1,players:{}},cars,[n,other],world,undefined,[],()=>visible);
    return {n,result};
  }
  for(const options of [{mode:'coop'},{speed:1.2},{visible:false},{x:-.3},{offset:.6},{length:.4}]){
    assert.equal(approach(options).n.visits,undefined,JSON.stringify(options));
  }
  const {n,result}=approach({cars:[{x:2,z:-4,vz:5,w:2,d:4,heading:Math.PI,npcDriver:true}]});
  assert.equal(n.visits,1);
  assert.equal(n.behavior,'yield','crossing traffic still has priority on the new exit');
  assert.equal(result.speed,0);
});

function curb({heading=0,side=1.25,end=0,wall=false,occupied=false,into=false},hz=60){
  const sin=Math.sin(heading),cos=Math.cos(heading);
  const at=(x,z)=>({x:x*cos+z*sin,z:z*cos-x*sin});
  const car={id:'parked',x:0,z:0,speed:0,heading,w:2,d:4,npcDriver:occupied};
  const start=at(side,end),goal=at(Math.sign(side)*(into?-6:6),Math.sign(end)*6);
  const n={...walker(start,goal),...start,id:'walker'};
  const visitor={x:10,z:10,id:'visitor',health:100,finished:true};
  const state={mode:'solo',units:[],cars:[car],traffic:[],elapsed:0,difficulty:'normal',
    effects:[],npcs:[n],policeVersion:1,dispatchQueue:{},players:{visitor}};
  const env={collide(){},world:{roads:[]},clear:()=>!wall,along(actor,target,speed,dt){
    const dx=target.x-actor.x,dz=target.z-actor.z,d=Math.hypot(dx,dz);
    if(d<.02)return true;
    const t=Math.min(1,speed*dt/d);
    actor.x+=dx*t;actor.z+=dz*t;
    return t===1;
  }};
  for(let i=0;i<hz;i++){
    const {x,z}=n;
    state.elapsed+=1/hz;
    updateCityLife(state,1/hz,env,FREE_ROAM);
    assert.ok(Math.hypot(n.x-x,n.z-z)<=1.6/hz+1e-8,'no displacement beyond walk speed');
    if(side)assert.ok((n.x*cos-n.z*sin)*Math.sign(side)>=Math.abs(side)-1e-8);
    if(end)assert.ok((n.x*sin+n.z*cos)*Math.sign(end)>=Math.abs(end)-1e-8);
  }
  assert.doesNotThrow(()=>JSON.stringify(state));
  return {n,travel:Math.hypot(n.x-start.x,n.z-start.z)};
}

test('walkers inside a parked vehicle margin can take outward steps along rotated sides and ends',()=>{
  for(const hz of [30,60])for(const heading of [0,Math.PI/3,Math.PI/2]){
    for(const [side,end] of [[1.25,0],[-1.5,0],[0,2.25],[0,-2.5]]){
      const {n,travel}=curb({heading,side,end},hz);
      assert.ok(travel>1);
      assert.equal(n.anim,'walk');
    }
  }
});

test('the escape check cannot cross a parked car or wall and a blocked plan remains serializable',()=>{
  assert.ok(curb({into:true}).travel>0);
  const blocked=curb({wall:true});
  assert.equal(blocked.travel,0);
  assert.equal(blocked.n.anim,'idle');
  const queue=curb({occupied:true});
  assert.equal(queue.travel,0);
  assert.equal(queue.n.behavior,'yield');
});

// citizen-46 spawns 54 cm from a waypoint in the middle of a 6.2 m
// carriageway. Its first visit normally schedules a 3.4 s break.
const crossingStart=point([74.06466,86.76088]);
const crossingAt=point([73.95,86.23]),crossingExit=point([70.12,55.24]);
function crossingScene(mode='solo',far=false){
  const n={...walker(point([76.68,98.87]),crossingAt),...crossingStart,
    id:'citizen-46',heading:0,speed:0};
  const local={id:'local',x:far?574:80,z:74,health:100,wanted:0,inputAt:-10,lastCrime:-100};
  const state={mode,phase:'active',missionId:FREE_ROAM.id,elapsed:0,players:{local},
    npcs:[n],traffic:[],units:[],cars:[],effects:[],policeVersion:1,dispatchQueue:{}};
  return {state,n};
}

test('a Career walker continues through a mapped crossing when a break is due',()=>{
  for(const hz of [30,60,120])for(const far of [false,true]){
    const {state,n}=crossingScene('solo',far);
    assert.ok(onCarriageway(n.x,n.z));
    for(let tick=0;tick<4*hz;tick++){
      stepState(state,1/hz);
      assert.notEqual(n.behavior,'rest');
    }
    assert.equal(n.visits,1);
    assert.deepEqual(n.path,[crossingAt,crossingExit]);
    assert.equal(n.anim,'walk');
    assert.equal(onCarriageway(n.x,n.z,.4),false);
  }
});

test('a restored break in the road gives way to traffic checks without a second visit',()=>{
  const {state:coop}=crossingScene('coop');
  stepState(coop,1/30);
  assert.equal(coop.npcs[0].behavior,'rest','other modes retain their original breaks');
  assert.ok(Math.abs(coop.npcs[0].restUntil-coop.elapsed-3.4)<1e-8);
  // Resume the same route in Career with a driver stopped across it.
  const state={...structuredClone(coop),mode:'solo'},n=state.npcs[0];
  state.cars.push({id:'queue',x:n.x,z:n.z-2.4,heading:Math.PI/2,
    w:2,d:4,speed:0,npcDriver:true});
  stepState(state,1/30);
  assert.equal(n.behavior,'yield');
  assert.equal(n.speed,0);
  state.cars.length=0;
  for(let i=0;i<12;i++)stepState(state,1/30);
  assert.equal(n.behavior,'walk');
  assert.ok(n.z<crossingStart.z);
  assert.equal(n.visits,1);
  assert.deepEqual(n.path,[crossingAt,crossingExit]);
});

test('the same Career walker can still pause on a clear mapped pavement',()=>{
  const {state,n}=crossingScene();
  Object.assign(n,point([-18,348.1]));
  n.path=[point([-6.84,354.2]),point([-18,348.1])];
  Object.assign(state.players.local,{x:-11,z:340});
  assert.equal(onCarriageway(n.x,n.z,.4),false);
  for(let i=0;i<90;i++)stepState(state,1/30);
  assert.equal(n.behavior,'rest');
  assert.equal(n.visits,1);
  assert.equal(n.speed,0);
  for(let i=0;i<18;i++)stepState(state,1/30);
  assert.equal(n.behavior,'walk');
  assert.equal(n.visits,1);
  assert.ok(n.speed>0);
});
