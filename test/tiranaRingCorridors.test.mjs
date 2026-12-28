import test from 'node:test';
import assert from 'node:assert/strict';
import {DIRECTIONS,DIVIDERS} from '../webapp/src/games/tirana-environment/ringRoadData.mjs';
import {directionPosts,ringObstacles} from '../webapp/src/games/tirana-environment/ringRoad.mjs';
import {WORLD,collisionSolids,collideVehicle} from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {clearRoadSegment} from '../webapp/src/games/tiranastreets/shared/streetSafety.mjs';

test('every median leaves the full road width clear, including crossing paths',()=>{
  const ids=new Set();
  for(const s of ringObstacles()){
    assert.ok(!ids.has(s.id),s.id);
    ids.add(s.id);
    if(!s.a)continue;
    assert.ok(clearRoadSegment(s.a,s.b,s.radius+.04),s.id);
    assert.ok(Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1])<4.36);
  }
  assert.equal(ids.size,DIVIDERS.length+2*DIRECTIONS.length);
});

test('direction boards face the arriving lane, with two clear posts and distinct hosts',()=>{
  assert.ok(DIRECTIONS.some(d=>d[4]==='exit'&&d[5].includes('Sauk')));
  assert.ok(DIRECTIONS.some(d=>d[4]==='link'&&d[5].includes('Kamëz')));
  for(const board of DIRECTIONS){
    const [id,x,z,yaw,,,,way]=board;
    assert.ok(WORLD.roads.some(r=>{
      if(String(r.way)!==String(way)||!r.oneway||r.tunnel||r.bridge)return false;
      const dx=r.b[0]-r.a[0],dz=r.b[1]-r.a[1],len=Math.hypot(dx,dz);
      const t=((x-r.a[0])*dx+(z-r.a[1])*dz)/(len*len);
      return t>=0&&t<=1&&Math.hypot(x-r.a[0]-dx*t,z-r.a[1]-dz*t)<10&&
        (dx*Math.sin(yaw)+dz*Math.cos(yaw))/len<-.9999;
    }),id);
    const [a,b]=directionPosts(board);
    assert.ok(clearRoadSegment([a.x,a.z],[b.x,b.z],.38),id);
  }
});

test('Career capsule and ray cannot cross physical rails, footings and benches at ground level',()=>{
  for(const prefix of ['median:','bridge-rail:','street-rail:','foot-rail:','ring-guide:','bench:']){
    const row=collisionSolids.find(s=>String(s.id).startsWith(prefix));
    assert.ok(row,prefix);
    const world=new StreetWorld([row],false);
    const {minY,h}=world.solids[0];
    const x=row.p.reduce((a,v)=>a+v[0],0)/4,z=row.p.reduce((a,v)=>a+v[1],0)/4;
    assert.equal(world.clearance({x,y:minY+.08,z},1.7),false,prefix);
    assert.equal(world.clearance({x,y:h+.05,z},1.7),true,prefix);
    assert.equal(world.cast({x,y:h+1,z},{x:0,y:-1,z:0},3,[]).objectId,row.id,prefix);
    if(prefix==='median:'){
      const car={x,z,heading:0,model:'audi'};
      assert.ok(collideVehicle(car).some(c=>c.id===row.id));
    }
  }
});
