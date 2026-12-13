import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ReturnRoute} from './royaleReturnRoute.mjs';
import {RingCompass} from './royaleWalk.mjs';
import {RoyaleMatch3D} from './royaleMatch3D.mjs';

const start={x:0,y:.08,z:0},ring={x:16,z:0,radius:5};
const clock=()=>0;
const length=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function fixture(){
 return {player:{id:'local',health:100,...start},body:{y:start.y,grounded:true},cars:()=>[],state:{npcs:[],pickups:[]},
  world:{surface:()=>start.y,clearance:()=>true,clear:()=>true,
   move(q,dx,dz){q.x+=dx;q.z+=dz;return false;}}};
}
function wallAt3(a,b){
 if((a.x-3)*(b.x-3)>0)return true;
 const hitZ=a.z+(b.z-a.z)*(3-a.x)/(b.x-a.x);
 return Math.abs(hitZ)>3.2;
}
function detour(){
 const sim=fixture(),plan=new ReturnRoute(start,ring,0);
 sim.world.clear=wallAt3;
 let guide;
 for(let i=0;i<12;i++)guide=plan.advance(sim.world,start,ring,[],clock);
 return {sim,plan,guide};
}

test('a checked return path rounds an occluding wall and reaches the ring without steering the avatar',()=>{
 const {guide,sim}=detour(),{trail}=guide;
 assert.deepEqual(guide,detour().guide);
 assert.deepEqual(sim.player,{...start,id:'local',health:100});
 assert.ok(guide.detour&&trail.next&&trail.points.length>2);
 let p=start;
 for(const point of trail.points){
  assert.ok(wallAt3(p,point));
  assert.ok(length(p,point)<=2.55);
  p=point;
 }
 assert.ok(length(p,ring)<ring.radius);
 assert.ok(trail.meters<=18);
 assert.deepEqual(trail.next,{degrees:180,meters:3});
});

test('the return path advances past corners, rejects floor changes and invalidates for new traffic',()=>{
 const {guide,sim,plan}=detour();
 const [first,second]=guide.trail.points;
 const after={...first,y:start.y,z:first.z+.58};
 assert.ok(plan.current(after,ring,.85));
 const next=plan.advance(sim.world,after,ring,[],clock);
 assert.deepEqual(next.trail.points[0],second);
 assert.ok(next.trail.meters<guide.trail.meters);
 assert.equal(plan.current({...after,y:4},ring,.9),false);
 assert.equal(plan.current(after,{...ring,x:21},.9),false);
 assert.equal(plan.current(after,ring,3),false);
 sim.world.clear=(a,b,cars)=>wallAt3(a,b)&&!cars.some(car=>length(car,b)<.1);
 assert.equal(plan.advance(sim.world,after,ring,[{x:5.4,z:3.6}],clock),null);
 assert.equal(plan.current(after,ring,1),false);
});

test('every edge respects intermediate ground, even with matching heights at both ends',()=>{
 const {world}=fixture(),plan=new ReturnRoute(start,ring,0);
 world.surface=x=>x>.35&&x<1.5?-6:start.y;
 for(let i=0;i<32;i++)assert.equal(plan.advance(world,start,ring,[],clock),null);
 assert.ok(plan.attempts<=64);
});

test('time and operation budgets bound search independently of browser timer precision',()=>{
 const {world}=fixture(),plan=new ReturnRoute(start,ring,0);
 let reads=0;
 assert.equal(plan.advance(world,start,ring,[],()=>reads++*2),null);
 assert.equal(plan.attempts,0);
 reads=0;
 plan.advance(world,start,ring,[],()=>reads++);
 assert.equal(plan.attempts,1);
 const before=plan.attempts;
 plan.advance(world,start,ring,[],clock);
 assert.equal(plan.attempts-before,4);
});

test('an observed change of movement or zone invalidates the search, and remount starts clean',()=>{
 const sim=fixture(),compass=new RingCompass();
 compass.step(sim,ring,0);
 const original=compass.plan;
 assert.ok(original);
 sim.player.carId='kart';
 compass.step(sim,ring,.14);
 assert.equal(compass.plan,null);
 assert.equal(compass.read(sim),null);
 delete sim.player.carId;
 compass.step(sim,ring,.28);
 assert.notEqual(compass.plan,original);
 compass.step(sim,null,.42);
 assert.equal(compass.plan,null);
 assert.equal(compass.read(sim),null);
});

test('both local match modes publish the walked trail and freeze it on pause',()=>{
 for(const mode of ['solo','duo']){
  const sim=fixture(),match=new RoyaleMatch3D(sim,start,{mode,seatCount:4,zoneSeed:23});
  match.time=110;
  Object.assign(sim.player,{x:match.finale.x+10,z:match.finale.z});
  for(let n=0;n<14;n++)match.step(.10);
  const info=match.zoneBrief();
  assert.ok(info.walk.trail.points.length>=2);
  assert.ok(info.walk.trail.meters>1.8);
  match.step(0);
  assert.deepEqual(match.zoneBrief(),info);
  Object.assign(sim.player,{x:match.finale.x,z:match.finale.z});
  match.step(.1);match.step(.1);
  assert.equal(match.zoneBrief().walk,null);
 }
});

test('parked vehicle paths are reused and a changed pose is checked even when the array is reused',()=>{
 const {world}=fixture(),plan=new ReturnRoute(start,ring,0),cars=[{x:3,z:6,heading:0}];
 let checks=0;
 world.clear=()=>{checks++;return cars[0].z>1;};
 for(let i=0;i<4;i++)plan.advance(world,start,ring,cars,clock);
 const checked=checks;
 for(let i=0;i<5;i++)assert.ok(plan.advance(world,start,ring,cars,clock));
 assert.equal(checks,checked);
 cars[0].z=0;
 assert.equal(plan.advance(world,start,ring,cars,clock),null);
 assert.ok(checks>checked);
});
