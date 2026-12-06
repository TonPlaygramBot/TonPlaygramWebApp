import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ROYALE_ORBIT,royaleDropPoint,selectRoyaleDropTarget,createRoyaleInsertion,sampleRoyaleInsertion,advanceRoyaleInsertion,releaseRoyaleInsertion,beginRoyalePractice,stepRoyaleGlide} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleInsertion.mjs';

const flat={surface:()=>0,clearance:()=>true,move(q,dx,dz){q.x+=dx;q.z+=dz;return true;}};
function tick(route,t){for(let i=0;i<Math.ceil(t*60);i++)advanceRoyaleInsertion(route,1/60);return sampleRoyaleInsertion(route);}
function sim(success=true){
 const s={player:{x:2,z:7,speed:0,heading:0},body:{y:0,yaw:0,grounded:true,vx:4,vy:0,vz:2},
   access:{parachute:{packed:false,open:false},calls:0,execute(action){
    assert.equal(action.id,'parachute');assert.ok(s.access.parachute.packed&&!s.body.grounded);
    s.access.calls++;
    if(success)s.access.parachute={packed:false,open:true};
    return success;
   }}};
 return s;
}
test('transport completes a smooth closed 3D route and never advances with invalid time',()=>{
 assert.equal(createRoyaleInsertion({...flat,clearance:()=>false}),null);
 assert.equal(createRoyaleInsertion({...flat,surface:()=>NaN}),null);
 const route=createRoyaleInsertion(flat),start=sampleRoyaleInsertion(route);
 const elevated=createRoyaleInsertion({...flat,surface:(_,__,limit)=>limit===undefined?200:18});
 assert.ok(elevated.y>=222);
 assert.equal(start.canJump,false);assert.equal(start.secondsLeft,52);
 for(const v of [NaN,Infinity,-1,0])advanceRoyaleInsertion(route,v);
 assert.equal(route.elapsed,0);
 advanceRoyaleInsertion(route,1000);assert.ok(route.elapsed<1);
 const quadrants=new Set();
 for(let i=0;i<54*60;i++){
  const s=advanceRoyaleInsertion(route,1/60);
  quadrants.add([Math.sign(s.x-ROYALE_ORBIT.x),Math.sign(s.z-ROYALE_ORBIT.z)].join(','));
  assert.ok(Math.abs(Math.hypot(s.fx,s.fz)-1)<1e-8);
 }
 assert.equal(quadrants.size,4);
 const end=sampleRoyaleInsertion(route);assert.ok(Math.hypot(end.x-start.x,end.z-start.z)<1e-6);
 assert.equal(end.autoJump,true);assert.equal(end.secondsLeft,0);
});
test('chosen window drops at the aircraft, not a pre-selected site; attempts are one-shot',()=>{
 const a=createRoyaleInsertion(flat),b=createRoyaleInsertion(flat),p=sim(),q=sim();
 assert.equal(releaseRoyaleInsertion(a,p),false);assert.equal(p.access.calls,0);
 const first=tick(a,5),later=tick(b,25);
 assert.equal(first.canJump,true);assert.equal(later.canJump,true);
 assert.equal(releaseRoyaleInsertion(a,p),true);assert.equal(releaseRoyaleInsertion(a,p),false);
 assert.equal(releaseRoyaleInsertion(b,q),true);
 assert.deepEqual([p.player.x,p.body.y,p.player.z],[first.x,first.y-3,first.z]);
 assert.deepEqual([q.player.x,q.body.y,q.player.z],[later.x,later.y-3,later.z]);
 assert.ok(Math.hypot(p.player.x-q.player.x,p.player.z-q.player.z)>100);
 assert.ok(p.access.parachute.royale&&p.access.parachute.open);
});
test('blocked jump, failed canopy activation and last-lap auto release are recoverable',()=>{
 let blocked=false;const route=createRoyaleInsertion({...flat,clearance:()=>!blocked}),s=sim(false),old=structuredClone({body:s.body,player:s.player,parachute:s.access.parachute});
 tick(route,6);blocked=true;
 assert.equal(sampleRoyaleInsertion(route).canJump,false);
 assert.equal(releaseRoyaleInsertion(route,s),false);assert.equal(s.access.calls,0);
 blocked=false;
 assert.equal(releaseRoyaleInsertion(route,s),false);assert.equal(route.released,false);assert.equal(s.access.calls,1);
 assert.deepEqual({body:s.body,player:s.player,parachute:s.access.parachute},old);
 tick(route,60);const q=sim();blocked=true;
 assert.equal(releaseRoyaleInsertion(route,q),true);
 assert.deepEqual([q.player.x,q.body.y,q.player.z],[route.fallback.x,route.fallback.y,route.fallback.z]);
});
test('stick heading steers independently of look; pulling back slows and roof support ends glide',()=>{
 function glide(x,y,pitch){
  const p={x:0,z:0,speed:0,heading:0},b={y:18,yaw:0,grounded:false,vx:0,vy:0,vz:-9};
  const chute={packed:false,open:true,royale:true,steer:0,brake:0};
  for(let i=0;i<42;i++)assert.equal(stepRoyaleGlide(p,b,chute,{x,y,yaw:pitch},flat,1.8,1/60),false);
  return {p,b,chute};
 }
 const left=glide(-1,0,Math.PI),right=glide(1,0,-Math.PI),brake=glide(0,-1,Math.PI),fast=glide(0,1,Math.PI);
 assert.ok(left.p.x<0&&right.p.x>0);
 assert.ok(brake.p.speed<fast.p.speed&&brake.b.vy>fast.b.vy);
 assert.ok(brake.b.y>fast.b.y&&brake.chute.brake>.9);
 assert.ok(Math.abs(brake.p.x)<1e-8); // Look directions do not steer.
 for(let i=0;i<200&&brake.chute.open;i++)
  stepRoyaleGlide(brake.p,brake.b,brake.chute,{x:0,y:0},{...flat,surface:()=>12},1.8,1/60);
 assert.deepEqual([brake.b.y,brake.b.grounded,brake.chute.open,brake.p.speed],[12,true,false,0]);
});
test('pilot lowers nominal orbit while retaining roof clearance',()=>{
 assert.equal(createRoyaleInsertion(flat).y,123);
 const obstacles={...flat,surface:(_x,_z,below)=>below===undefined?160:7};
 assert.ok(createRoyaleInsertion(obstacles).y>=182);
});

test('chosen pin waits for a reachable window, releases at live plane and guides without a snap',()=>{
 const route=createRoyaleInsertion(flat),target=royaleDropPoint(.12,.5),s=sim();
 assert.ok(target);
 assert.equal(selectRoyaleDropTarget(route,.99,.99),false);
 assert.equal(selectRoyaleDropTarget(route,.12,.5),true);
 assert.equal(sampleRoyaleInsertion(route).inRange,false);
 assert.equal(releaseRoyaleInsertion(route,s),false);
 let shot=sampleRoyaleInsertion(route);
 for(let i=0;i<60*52&&!shot.autoJump;i++)shot=advanceRoyaleInsertion(route,1/60);
 assert.ok(shot.autoJump&&shot.inRange&&shot.secondsLeft>0);
 assert.ok(releaseRoyaleInsertion(route,s));
 assert.deepEqual([s.player.x,s.player.z,s.body.y],[shot.x,shot.z,shot.y-3]);
 assert.deepEqual(s.access.parachute.target,{...target,y:0});
 let landed=false;
 for(let i=0;i<60*36&&!landed;i++){
  const prev={...s.player};
  landed=stepRoyaleGlide(s.player,s.body,s.access.parachute,{x:0,y:0},flat,1.8,1/60);
  assert.ok(Math.hypot(s.player.x-prev.x,s.player.z-prev.z)<.25);
 }
 assert.equal(landed,true);
 assert.ok(Math.hypot(s.player.x-target.x,s.player.z-target.z)<1,JSON.stringify({p:s.player,target,shot}));
});

test('passing the target rejects a late pin without resetting the flight or losing an earlier choice',()=>{
 const route=createRoyaleInsertion(flat);
 tick(route,45);
 assert.equal(selectRoyaleDropTarget(route,.12,.5),false);
 assert.equal(route.target,undefined);
 assert.ok(route.elapsed>44.99);
 assert.equal(selectRoyaleDropTarget(route,.8,.28),true);
 const accepted=route.target;
 assert.equal(selectRoyaleDropTarget(route,.12,.5),false);
 assert.equal(route.target,accepted);
});

test('practice uses a short unassisted glide and ordinary city surface landing',()=>{
 const s=sim();
 const target=beginRoyalePractice(flat,s);
 assert.ok(target);
 assert.equal(s.body.y-target.y,33);
 assert.equal(Math.hypot(s.player.x-target.x,s.player.z-target.z),53);
 assert.equal(s.access.parachute.target,undefined);
 assert.ok(s.access.parachute.open&&s.access.parachute.royale);
 let ticks=0;
 for(;ticks<600&&s.access.parachute.open;ticks++)stepRoyaleGlide(s.player,s.body,s.access.parachute,{x:0,y:0},flat,1.8,1/60);
 assert.ok(ticks>120&&ticks<540,'short autonomous descent');
 assert.equal(s.body.grounded,true);
 assert.equal(s.body.y,target.y);
 assert.ok(Math.hypot(s.player.x-target.x,s.player.z-target.z)>5,'unassisted approach requires steering/braking for accuracy');
});

test('practice rejects inaccessible candidates and rolls back failed deployment without changing inventory',()=>{
 const s=sim(false);
 s.player.inventory={practiceDummy:3};
 const before=structuredClone({body:s.body,player:s.player,parachute:s.access.parachute});
 assert.equal(beginRoyalePractice({...flat,clearance:()=>false},s),null);assert.equal(s.access.calls,0);
 assert.equal(beginRoyalePractice(flat,s),null);assert.equal(s.access.calls,1);
 assert.deepEqual({body:s.body,player:s.player,parachute:s.access.parachute},before);
});

test('correcting and braking can reach the five metre practice target',()=>{
 const s=sim(),target=beginRoyalePractice(flat,s);
 for(let i=0;i<540&&s.access.parachute.open;i++)
  stepRoyaleGlide(s.player,s.body,s.access.parachute,{x:i<7?1:0,y:i>=30&&i<330?-1:0},flat,1.8,1/60);
 assert.equal(s.body.grounded,true);
 assert.ok(Math.hypot(s.player.x-target.x,s.player.z-target.z)<5);
});
