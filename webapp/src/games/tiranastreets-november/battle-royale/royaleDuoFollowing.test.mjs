import test from 'node:test';
import assert from 'node:assert/strict';
import {BuddyTrail,createRunner} from './royaleEntrants.mjs';
import {RoyaleMatch3D} from './royaleMatch3D.mjs';

const origin={x:0,y:.08,z:0};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// An eye ray can just clear the end of the wall while a runner's shoulders
// still slide along it. Mirror the street to exercise both turn directions.
function corner(side,wall,end,start){
 const free=(x,z)=>Math.abs(x-wall)>=.34||side*z>=end+.34;
 const world={
  surface:()=>0,clearance:p=>free(p.x,p.z),
  clear:(a,b)=>(a.x-wall)*(b.x-wall)>0||side*(a.z+(b.z-a.z)*(wall-a.x)/(b.x-a.x))>=end,
  move(p,dx,dz){
   const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.14));
   let blocked=false;
   for(let i=0;i<n;i++){
    if(free(p.x+dx/n,p.z))p.x+=dx/n;
    else blocked=true;
    if(free(p.x,p.z+dz/n))p.z+=dz/n;
    else blocked=true;
   }
   return blocked;
  }
 };
 const player={...origin,id:'local',health:100};
 const sim={world,player,cars:()=>[],body:{grounded:true,y:.08},state:{npcs:[],pickups:[]}};
 const match=new RoyaleMatch3D(sim,origin,{mode:'duo',seatCount:3,zoneSeed:92});
 const ally=match.ally;
 Object.assign(ally,origin,{x:start});
 Object.assign(match.bots[1],{x:-80,z:-30});
 const tick=()=>{
  const before={x:ally.x,z:ally.z},attempts=match.routes.attempts;
  for(let i=0;i<3;i++)match.step(.05);
  assert.ok(match.routes.attempts-attempts<=4);
  assert.ok(gap(before,ally)<1.1&&free(ally.x,ally.z));
  assert.equal(match.allyCueState().active,false);
  if(ally.goal.wait)assert.ok(world.clear(ally,player));
 };
 return {world,player,match,ally,tick};
}

test('the companion follows ordinary turns and sprints around either end without Come here',t=>{
 let walks=0,trails=0,detours=0,pivots=0;
 for(const side of [-1,1])for(const wall of [1.3,3.1])for(const end of [1,2,4])
 for(const start of [-3,-6])for(const speed of [2,6,8,10]){
  const {world,player,match,ally,tick}=corner(side,wall,end,start);
  const z=side*(end+.85);
  const path=[[0,z],[6,z],[6,0]];
  let stopped=0;
  while(stopped<54){
   if(path.length){
    const dx=path[0][0]-player.x,dz=path[0][1]-player.z;
    const step=Math.min(1,speed*.15/Math.hypot(dx,dz));
    player.x+=dx*step;
    player.z+=dz*step;
    if(step===1)path.shift();
   }else stopped++;
   tick();
   if(ally.royaleNavigation==='trail')trails++;
   if(ally.royaleNavigation==='detour')detours++;
   if(ally.royaleNavigation==='pivot')pivots++;
   if(!path.length&&ally.goal.wait)break;
  }
  walks++;
  assert.ok(ally.goal.wait&&world.clear(ally,player),JSON.stringify({side,wall,end,start,speed}));
  assert.ok(gap(ally,player)>=1.25&&gap(ally,player)<5);
  assert.deepEqual([player.x,player.z],[6,0]);
  assert.ok(match.allyCueState().canCall);
 }
 t.diagnostic(JSON.stringify({walks,trails,detours,pivots}));
 assert.ok(trails>0&&detours>0&&pivots<walks);
});

test('nearby partners on opposite sides of a wall still need a visible meeting spot',()=>{
 for(const side of [-1,1]){
  const {world,player,match,ally,tick}=corner(side,.42,1.2,0);
  player.x=.84;
  tick();
  assert.equal(ally.royaleIntent,'buddy');
  assert.equal(ally.runner.route.key,'meet');
  for(let i=0;i<20&&!ally.goal.wait;i++)tick();
  assert.ok(ally.goal.wait&&world.clear(ally,player));
  assert.ok(gap(ally,player)>1.25);
  assert.ok(match.allyCueState().canCall);
  assert.notEqual(ally.runner.route?.key,'meet');
 }
});

test('reaching a visible bend never sends the companion back to earlier footprints',()=>{
 const trail=new BuddyTrail(),ally={...origin,runner:createRunner(92,0)};
 const player={...origin,health:100},sim={player,body:{grounded:true,y:.08}};
 const area={center:origin,radius:115};
 let time=0;
 for(const [x,z] of [[0,0],[0,2],[0,4],[2,4],[4,4],[4,2],[4,0]]){
  Object.assign(player,{x,z});
  trail.record(sim,time+=.2);
 }
 const follow=()=>trail.follow(ally,player,area,null,false,p=>p.x<1);
 assert.equal(follow().z,4);
 ally.z=3.4;
 assert.equal(follow().z,4);
 ally.z=3.95;
 assert.equal(follow(),null);
 assert.equal(ally.runner.regroup,false);
 assert.equal(trail.follow(ally,player,area,null,false,p=>p.z===4).x,4);
});
