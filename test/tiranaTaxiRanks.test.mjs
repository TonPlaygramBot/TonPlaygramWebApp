import test from 'node:test';
import assert from 'node:assert/strict';
import {TAXI_RANKS} from '../webapp/src/games/tirana-street-life/taxiRankData.mjs';
import {WORLD as STREETS} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as RACING} from '../webapp/src/games/kartroyale/racingWorld.mjs';
import {spatialIndex,bounds,inside} from '../webapp/src/games/tirana-city-completion/placementCore.mjs';
import {rackIntersectsSegment} from '../webapp/src/games/tirana-environment/kavajaRacks.mjs';
import {createRide} from '../webapp/src/games/tiranastreets-november/revolucion/cityRide.mjs';
import {createState} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';

test('taxi poses stay on their original mapped blocks, with clear separation at each stand',()=>{
  assert.equal(new Set(TAXI_RANKS.map(s=>s.id)).size,72);
  assert.equal(TAXI_RANKS.length,72);
  assert.equal(TAXI_RANKS.filter(s=>s.bay).length,15);
  const named=id=>TAXI_RANKS.find(s=>s.id==='node/'+id);
  assert.ok(named(4545057672).bay);
  assert.ok(named(4637479820).bay);
  assert.ok(!named(4551484161).bay&&!named(4551484176).bay);
  for(const {id,point:[u,v],x,z,yaw,bay} of TAXI_RANKS){
    assert.match(id,/^(node|way)\/\d+$/);
    assert.ok(Math.hypot(x-u,z-v)<4.101,id);
    if(!bay)continue;
    assert.ok(Math.hypot(bay[0]-u,bay[1]-v)<4.101,id);
    assert.ok(Math.abs((x-bay[0])*Math.cos(yaw)-(z-bay[1])*Math.sin(yaw))>=3.25,id);
  }
});

const parked=[...createRide(0).parked,...createState([],undefined,'royale-local-3d').cars];
for(const [game,world] of [['Tirana 27',STREETS],['Racing',RACING]]){
  test(game+' rank signs and marked cars clear buildings, mapped roads, paths and existing parked vehicles',()=>{
    const roads=spatialIndex(world.roads,r=>bounds([r.a,r.b]));
    const houses=spatialIndex(world.buildings,b=>bounds(b.p));
    for(const {id,x,z,yaw,bay} of TAXI_RANKS){
      const check=(x,z,car)=>{
        const site={x,z,yaw,halfWidth:car?2.68:.435,halfDepth:car?1.16:.1};
        const cuts=(a,b,pad)=>rackIntersectsSegment(site,a,b,pad);
        for(const road of roads(x,z,35)){
          const margin=car&&!road.walk&&!road.cycle?2:.17;
          assert.ok(!cuts(road.a,road.b,road.w/2+margin),id+' road '+road.name);
        }
        for(const b of houses(x,z,6)){
          assert.ok(!inside(x,z,b.p,b.holes),id+' building');
          assert.ok(!b.p.some((a,i)=>cuts(a,b.p[(i+1)%b.p.length],.17)),id+' facade');
        }
        for(const p of parked)assert.ok(Math.hypot(p.x-x,p.z-z)>3.39,id+' parked vehicle');
      };
      check(x,z,false);
      if(bay)check(...bay,true);
    }
  });
}
