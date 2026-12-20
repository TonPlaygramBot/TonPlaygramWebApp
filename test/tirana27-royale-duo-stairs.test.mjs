import test from 'node:test';
import assert from 'node:assert/strict';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {RoyaleMatch3D} from '../webapp/src/games/tiranastreets-november/battle-royale/royaleMatch3D.mjs';

const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('Duo climbs and descends both shapes of Royale stairs using the live city capsule',t=>{
 const world=new StreetWorld(undefined,true,'royale-local-3d');
 const routes=world.royaleRoofStairs;
 let walks=0,decisions=0;
 for(const bend of [false,true]){
  const options=routes.filter(r=>!!r.turn===bend);
  assert.ok(options.length>=3);
  for(const route of options.slice(0,3))for(const up of [true,false]){
   const start=up?route.start:route.roof,end=up?route.roof:route.start;
   const sim={world,cars:()=>[],state:{npcs:[],pickups:[]},
    body:{y:end.y,grounded:true},player:{x:end.x,z:end.z,id:'local',health:100}};
   const match=new RoyaleMatch3D(sim,start,{mode:'duo',seatCount:3,zoneSeed:92});
   const ally=match.ally;
   Object.assign(ally,start);
   const player={...sim.player};
   let turned=false;
   for(let tick=0;tick<75;tick++){
    const before={x:ally.x,y:ally.y,z:ally.z};
    for(let i=0;i<3;i++)match.step(.05);
    decisions++;
    assert.ok(gap(ally,before)<1.1&&Math.abs(ally.y-before.y)<1.2);
    assert.ok(world.clearance(ally,1.78));
    if(route.turn&&gap(ally,route.turn)<.12)turned=true;
    if(ally.goal?.wait)break;
   }
   const info=JSON.stringify({route:route.id,up,turned,distance:gap(ally,end),dy:ally.y-end.y});
   assert.ok(ally.goal?.wait&&gap(ally,end)>=1.25&&gap(ally,end)<5,info);
   assert.ok(Math.abs(ally.y-end.y)<.6,info);
   if(bend)assert.ok(turned,info);
   assert.deepEqual(sim.player,player);
   walks++;
  }
 }
 t.diagnostic(JSON.stringify({walks,decisions}));
});
