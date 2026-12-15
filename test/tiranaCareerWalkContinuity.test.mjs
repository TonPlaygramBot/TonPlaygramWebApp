import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {FREE_ROAM} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {pedestrianIntent} from '../webapp/src/games/tiranastreets-november/shared/pedestrianBehavior.mjs';
import {updateCityLife} from '../webapp/src/games/tiranastreets-november/shared/cityLife.mjs';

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
