import assert from 'node:assert/strict';
import {test} from 'node:test';
import {placeCafeConversation,cafeNod} from '../webapp/src/games/tiranastreets-november/shared/cafeConversations.mjs';
import {createState,FREE_ROAM,collide,lineOfSight} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
const path={a:[0,0],b:[12,0],w:3,walk:true,bridge:false};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('a pair shares one clear side of a wide authored footpath and faces one another',()=>{
  const [a,b]=placeCafeConversation(path,.5,0,(first)=>first.z>0);
  assert.ok(Math.abs(a.z)<=1.1&&a.z===b.z);
  assert.ok(Math.abs(distance(a,b)-1.26)<1e-8);
  assert.ok(Math.abs(b.heading-a.heading-Math.PI)<1e-10);
  assert.ok((b.x-a.x)*-Math.sin(a.heading)>0);
});
test('blocked, occupied, narrow and bridge paths add no pair',()=>{
  assert.equal(placeCafeConversation(path,.5,0,()=>false),null);
  assert.equal(placeCafeConversation(path,.5,0,()=>true,[{x:5.37,z:1},{x:5.37,z:-1}]),null);
  assert.equal(placeCafeConversation({...path,w:2},.5,0,()=>true),null);
  assert.equal(placeCafeConversation({...path,bridge:true},.5,0,()=>true),null);
});
test('café nods are small and delayed; other civilian roles are untouched',()=>{
  const a={role:'cafe-guest',cafePair:0},b={...a,cafeReply:true};
  assert.equal(cafeNod(a,0),0);
  assert.ok(cafeNod(a,.36)>.13);
  assert.equal(cafeNod(b,.36),0);
  assert.ok(cafeNod(b,1.06)>.13);
  assert.equal(cafeNod({role:'cafe-guest'},.36),0);
  assert.equal(cafeNod({...a,role:'child'},.36),0);
  assert.ok(Math.abs(cafeNod(a,7.56)-cafeNod(a,.36))<1e-9);
  assert.equal(cafeNod(a,Infinity),0);
});
test('active November free roam keeps all ten existing IDs and creates only verified clear pairs',()=>{
  const state=createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo');
  const guests=state.npcs.filter(n=>n.role==='cafe-guest');
  assert.deepEqual(guests.map(n=>n.id),Array.from({length:10},(_,i)=>'cafe-regular-'+i));
  const paired=guests.filter(n=>n.cafePair!==undefined);
  assert.equal(paired.length,10);
  for(let i=0;i<5;i++){
    const [a,b]=paired.filter(n=>n.cafePair===i);
    assert.ok(Math.abs(distance(a,b)-1.26)<1e-8);
    assert.equal(a.cafeReply,false);assert.equal(b.cafeReply,true);
    assert.ok(lineOfSight(a,b));
    for(const n of [a,b]){const probe={x:n.x,z:n.z};collide(probe,.4);assert.ok(distance(probe,n)<.01);}
  }
});
