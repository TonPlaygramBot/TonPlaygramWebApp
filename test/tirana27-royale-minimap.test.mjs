import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildRoyaleMiniMapRoads,projectRoyaleMiniMap} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleMiniMap.mjs';
import {RoyaleMatch3D} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleMatch3D.mjs';

test('minimap projects road coordinates north-up and limits drawing to the arena bounds',()=>{
 const roads=[
  {a:[-146,-146],b:[146,146],w:12,walk:false},
  {a:[-146,0],b:[146,0],w:6,walk:false},
  {a:[200,0],b:[260,0],w:7,walk:false},
  {a:[0,-5],b:[0,5],w:2,walk:true},
  {a:[0,-9],b:[0,9],w:4,walk:false,tunnel:true}
 ];
 assert.deepEqual(buildRoyaleMiniMapRoads(roads,{x:0,z:0}),{
  local:'M0.00 60.00L120.00 60.00',major:'M0.00 0.00L120.00 120.00'
 });
});

test('Turi marker reads heading and clamps outside the map without hiding zone warning',()=>{
 const zone={x:50,z:-20,radius:115};
 const center=projectRoyaleMiniMap({x:50,z:-20,heading:0},zone);
 assert.equal(center.x,60);assert.equal(center.y,60);assert.equal(center.outside,false);
 const east=projectRoyaleMiniMap({x:600,z:-20,heading:-Math.PI/2},zone);
 assert.equal(east.x,113);assert.equal(east.y,60);assert.equal(east.heading,90);
 assert.equal(east.offMap,true);assert.equal(east.outside,true);
 const smaller=projectRoyaleMiniMap({x:75,z:-20,heading:0},{...zone,radius:12});
 assert.equal(smaller.outside,true);assert.ok(smaller.radius<center.radius);
});

test('minimap zone reads the live match center and shrinks without falling below the floor',()=>{
 const world={surface:()=>0,clearance:()=>true,move(p,dx,dz){p.x+=dx;p.z+=dz;return false;}};
 const game=new RoyaleMatch3D({world,player:{x:17,z:-9,health:100},state:{}},{x:17,z:-9});
 const start=game.zone();
 assert.deepEqual(start,{x:17,z:-9,radius:115,anchorX:17,anchorZ:-9});
 game.time=38;
 assert.equal(game.zone().radius,91.75);
 game.time=200;
 assert.equal(game.zone().radius,12);
 assert.equal(start.radius,115);
});
