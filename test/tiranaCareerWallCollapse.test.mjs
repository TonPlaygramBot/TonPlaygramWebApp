import test from 'node:test';
import assert from 'node:assert/strict';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {CombatSimulation} from '../webapp/src/games/tiranastreets-november/street-career/CombatSimulation.mjs';

const direction={x:0,y:0,z:-1};
function impact(kit=true,height=9){
 const world=new StreetWorld([{id:'wall',p:[[-1,-7],[8,-7],[8,-6],[-1,-6]],h:height}],false);
 const state={effectSeq:0,elapsed:1,effects:[],npcs:[],players:{}};
 const combat=new CombatSimulation({world,state,player:{id:'local'},streetKitOnly:kit,cars:()=>[]});
 const hit=world.cast({x:0,y:1.5,z:0},direction,10);
 assert.equal(hit.kind,'wall');
 combat.impact(hit,75,true);
 return {world,state,combat,hit};
}
test('only accepted local wall breaches carry the exact struck edge and height',()=>{
 const {world,state,combat,hit}=impact();
 assert.deepEqual(state.effects.map(e=>e.kind),['blast','fracture']);
 const face=state.effects[1].face;
 assert.deepEqual([face.left,face.right,face.bottom,face.top],[-1,8,0,9]);
 assert.equal(Math.abs(face.nx),0);
 assert.equal(face.nz,1);
 const sample=(x,y)=>world.cast({x,y,z:0},direction,10).kind;
 assert.equal(sample(0,1.5),'air');
 assert.equal(sample(0,6),'wall');
 assert.equal(sample(6,1.5),'wall');
 combat.impact(hit,75,true);
 assert.equal(state.effects.filter(e=>e.kind==='fracture').length,1);
 assert.equal(world.fractures.length,1);
 assert.equal(world.fractures[0].face,undefined);
});
test('a low solid stays intact and other modes retain unmodified fracture events',()=>{
 const low=impact(true,3);
 assert.equal(low.world.fractures.length,0);
 assert.deepEqual(low.state.effects.map(e=>e.kind),['blast']);
 const other=impact(false);
 assert.equal(other.state.effects[1].kind,'fracture');
 assert.equal('face' in other.state.effects[1],false);
});
