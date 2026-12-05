import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRoyaleInsertion,sampleRoyaleInsertion,advanceRoyaleInsertion,releaseRoyaleInsertion} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleInsertion.mjs';

const flat={surface:()=>0,clearance:()=>true,clear:()=>true};
function finish(route){for(let i=0;i<600;i++)advanceRoyaleInsertion(route,1/60);}
test('route rejects blocked air columns and starts each site with a clean flight',()=>{
 assert.equal(createRoyaleInsertion({x:0,z:0},{...flat,clear:()=>false}),null);
 const a=createRoyaleInsertion({x:0,z:0},flat),b=createRoyaleInsertion({x:160,z:210},flat);
 const start=sampleRoyaleInsertion(a);
 assert.ok(Math.hypot(start.x-a.launch.x,start.z-a.launch.z)>80);
 assert.equal(start.canJump,false);assert.equal(start.autoJump,false);
 assert.notDeepEqual(a.target,b.target);
 advanceRoyaleInsertion(a,1000);assert.ok(a.elapsed<1);
 finish(a);
 const final=sampleRoyaleInsertion(a);
 assert.deepEqual([final.x,final.z],[a.launch.x,a.launch.z]);
 assert.equal(final.canJump,true);assert.equal(final.autoJump,true);
 assert.equal(sampleRoyaleInsertion(b).progress,0);
});
function sim(success){
 const s={player:{x:2,z:7,speed:0},body:{y:0,grounded:true,vx:4,vy:0,vz:2},
   access:{parachute:{packed:false,open:false},calls:0,execute(action){
    assert.equal(action.id,'parachute');assert.ok(s.access.parachute.packed&&!s.body.grounded);
    s.access.calls++;
    if(success)s.access.parachute={packed:false,open:true};
    return success;
   }}};
 return s;
}
test('jump starts the existing parachute once and failed release preserves the player',()=>{
 const route=createRoyaleInsertion({x:0,z:0},flat),p=sim(true);
 assert.equal(releaseRoyaleInsertion(route,p),false);assert.equal(p.access.calls,0);
 finish(route);assert.equal(releaseRoyaleInsertion(route,p),true);
 assert.equal(releaseRoyaleInsertion(route,p),false);
 assert.equal(p.access.calls,1);assert.equal(p.access.parachute.open,true);
 assert.deepEqual([p.player.x,p.body.y,p.player.z],[route.launch.x,route.launch.y,route.launch.z]);
 const other=createRoyaleInsertion({x:10,z:10},flat),bad=sim(false);
 finish(other);assert.equal(releaseRoyaleInsertion(other,bad),false);
 assert.deepEqual([bad.player.x,bad.player.z,bad.body.y],[2,7,0]);
 assert.equal(bad.access.parachute.packed,false);assert.equal(other.released,false);
});
