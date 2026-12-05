import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createState,FREE_ROAM,advanceState,interact,control} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
test('Tirana city mode has stationary parked cars and pickups, with no ambient city actors',()=>{
 const s=createState([{id:'local',name:'You'}],FREE_ROAM.id,'royale-local-3d');
 const before=s.cars.map(c=>[c.x,c.z]);
 advanceState(s,1);
 assert.equal(s.npcs.length+s.traffic.length+s.units.length,0);
 assert.deepEqual(before,s.cars.map(c=>[c.x,c.z]));
 assert.ok(s.pickups.length>0&&s.cars.length>0);
 assert.ok(s.cars.every(c=>c.speed===0&&!c.driver&&!c.npcDriver));
 const p=s.players.local,c=s.cars[0];
 p.x=c.x;p.z=c.z;interact(s,'local','vehicle');assert.equal(p.carId,c.id);
 const old=[c.x,c.z];for(let i=0;i<60;i++){control(s,'local',{y:1,seq:i+1});advanceState(s,1/60);}
 assert.ok(Math.hypot(c.x-old[0],c.z-old[1])>.025);
 for(let i=60;i<240;i++){control(s,'local',{brake:true,seq:i+1});advanceState(s,1/60);}
 assert.ok(Math.abs(c.speed)<2.5);interact(s,'local','vehicle');assert.equal(p.carId,null);
 const parked=[c.x,c.z];advanceState(s,.5);assert.deepEqual([c.x,c.z],parked);
 const career=createState([{id:'local',name:'You'}],FREE_ROAM.id,'solo');
 assert.ok(career.npcs.length>0&&career.traffic.length>0);
});
