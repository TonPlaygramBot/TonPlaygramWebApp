import assert from 'node:assert/strict';
import test from 'node:test';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {traceShot} from '../webapp/src/games/tiranastreets-november/street-career/shotCore.mjs';
import {LANA_TREES} from '../webapp/src/games/tirana-environment/lanaBankTrees.mjs';
import {KAVAJE_21_CURBSIDE_TREES,SOLO_STREET_TREE_INFILL} from '../webapp/src/games/tiranastreets-november/shared/streetTreeSites.mjs';
import {omittedStems} from '../webapp/src/games/tiranastreets-november/street-career/fixtureExclusions.mjs';

test('Career uses visible trunks for swept walking and ballistic cover without blocking the canopy',()=>{
  const world=new StreetWorld(undefined,true,'solo');
  const trunks=world.solids.filter(s=>String(s.id).startsWith('trunk:'));
  const registry=new Map(trunks.map(t=>[t.id,t]));
  assert.equal(trunks.length,registry.size);
  for(const tree of [...SOLO_STREET_TREE_INFILL,...KAVAJE_21_CURBSIDE_TREES,...LANA_TREES]){
    const solid=registry.get('trunk:'+tree.id);
    assert.ok(solid,tree.id);
    assert.ok(Math.abs((solid.minX+solid.maxX)/2-tree.x)<1e-6);
    assert.ok(Math.abs((solid.minZ+solid.maxZ)/2-tree.z)<1e-6);
    assert.equal(solid.fixture,true);
  }
  // A real Rinia root that the shared path clearance filter omits.
  const id='trunk:node/4545056442',x=-47.2,z=393.53;
  assert.ok(omittedStems.has(id));
  const start={x:x-2,z,y:.08};
  assert.ok(world.clearance(start,1.76));
  assert.ok(world.move(start,4,0,1.76));
  assert.ok(start.x<x-.34&&start.x>x-.78);
  assert.equal(world.surface(x,z),.08);
  assert.equal(world.vault(start,-Math.PI/2,1.76),null);
  const from={x:x-2,z,y:1.6},target={id:'behind',x:x+2,z,health:100};
  const d={x:1,y:0,z:0};
  const shot=traceShot(world,from,d,4,[],[target]);
  assert.equal(shot.hit.objectId,id);
  assert.equal(shot.target,null);
  assert.equal(world.clear(from,{...from,x:x+2}),false);
  assert.equal(world.cast({...from,y:4},d,4).kind,'air');
  assert.equal(world.fracture(id,shot.hit.point,.3),null);
  assert.equal(new StreetWorld([],false,'solo').cast(from,d,4).kind,'air');
});
