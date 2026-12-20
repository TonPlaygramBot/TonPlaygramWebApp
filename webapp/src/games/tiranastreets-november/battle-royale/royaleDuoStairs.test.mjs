import test from 'node:test';
import assert from 'node:assert/strict';
import {DuoLink} from './royaleDuoLink.mjs';

const start={x:0,z:0,y:0},turn={x:10,z:0,y:5},roof={x:10,z:3,y:5};
function scene(){
 const link=new DuoLink(),ally={...start,x:-5},motion={...roof,z:5,active:true};
 const arena={outlook:{x:2,z:0,radius:30}};
 const world={royaleRoofStairs:[{start,turn,roof}],clear:()=>true};
 const step=()=>link.stairGoal(ally,motion,arena,world,()=>[]);
 return {link,ally,motion,arena,world,step};
}

test('the companion follows the landing in order and only rejoins a flight at the right height',()=>{
 const {ally,step}=scene();
 assert.equal(step().point,start);
 Object.assign(ally,start);
 assert.equal(step().point,turn);
 Object.assign(ally,turn);
 assert.equal(step().point,roof);
 Object.assign(ally,roof);
 assert.equal(step(),null);
 for(const y of [0,3]){
  const partway=scene();
  Object.assign(partway.ally,{x:6,y});
  assert.equal(partway.step().point,y===0?start:turn);
 }
});

test('a different floor, boarding, a jump or an exposed entrance cancels stair following',()=>{
 for(const change of ['inactive','floor','closing','left']){
  const {step,link,motion,arena}=scene();
  assert.equal(step().point,start);
  if(change==='inactive')motion.active=false;
  if(change==='floor')motion.y+=2;
  if(change==='closing')arena.outlook={x:10,z:4,radius:9};
  if(change==='left')motion.z+=14;
  assert.equal(step(),null);
  assert.equal(link.stairs,null);
 }
});

test('a hidden roof, disconnected floor or absent staircase leaves ordinary navigation in charge',()=>{
 for(const change of ['hidden','level','missing']){
  const {step,world,ally}=scene();
  if(change==='hidden')world.clear=()=>false;
  if(change==='level')ally.y=2;
  if(change==='missing')delete world.royaleRoofStairs;
  assert.equal(step(),null);
 }
});

test('the last step clears a waiting player only over supported, visible pavement',()=>{
 for(const blocked of ['none','gap','wall']){
  const {ally,motion,world,step}=scene();
  Object.assign(ally,roof);
  Object.assign(motion,start);
  assert.equal(step().point,turn);
  Object.assign(ally,turn);
  assert.equal(step().point,start);
  Object.assign(ally,{x:1,z:0,y:.4});
  world.surface=()=>blocked==='gap'?-2:0;
  world.clearance=()=>true;
  world.clear=(_,b)=>blocked!=='wall'||Math.hypot(b.x,b.z)<.1;
  const next=step();
  if(blocked==='none'){
   assert.equal(next.point.x,-2);
   assert.equal(next.stairs,true);
  }else assert.equal(next,null);
 }
});
