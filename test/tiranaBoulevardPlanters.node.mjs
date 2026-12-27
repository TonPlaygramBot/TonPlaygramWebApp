import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {WORLD as street} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {MAPPED_CYCLING} from '../webapp/src/games/tirana-city-source/registry.mjs';
import {onCarriageway,pavementHeight} from '../webapp/src/games/tiranastreets/shared/streetLayout.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {
  BOULEVARD_PLANTER_REFERENCE as ref, boulevardPlanterPlacements as placements, boulevardSquares
} from '../webapp/src/games/tirana-environment/boulevardPlanters.mjs';

test('both map profiles place two July-reference pots outside traffic',()=>{
  const places=placements(street.roads,MAPPED_CYCLING.segments);
  assert.deepEqual(places,placements(racing.roads,MAPPED_CYCLING.segments));
  assert.equal(places.length,2);
  assert.equal(ref.captured,'2026-07');
  for(const p of places){
    assert.equal(onCarriageway(p.x,p.z,.7),false);
    assert.equal(pavementHeight(p.x,p.z),.23);
  }
});

test('the authored fixture cannot spill onto the racing ribbon',()=>{
  const sites=placements(racing.roads,MAPPED_CYCLING.segments);
  const blocked=ribbonExclusion({width:10,points:sites.map(({x,z})=>[x,z])});
  assert.deepEqual(placements(racing.roads,MAPPED_CYCLING.segments,blocked),[]);
});

test('without the underlying mapped east-side cycling alignment the props do not mount',()=>{
  assert.deepEqual(placements(street.roads,[]),[]);
});

test('shared scene owns lifecycle for both render paths',()=>{
  const src=(s)=>readFileSync(new URL('../webapp/src/games/'+s,import.meta.url),'utf8');
  assert.match(src('tiranastreets-november/renderer.ts'),/attachEnhancements\(this.scene/);
  assert.match(src('kartroyale/tiranaScenery.ts'),/new TiranaCityScene\(/);
  assert.match(src('tiranastreets/TiranaCityScene.ts'),/new WorldEnhancements\(/);
  const shared=src('tirana-expansion/WorldEnhancements.ts');
  for (const action of ['group', 'update', 'retire', 'dispose'])
    assert.ok(shared.includes('this.boulevardPlanters.'+action));
});

test('Dajti grid extends to both pavements and leaves junctions and Lana clear',()=>{
  const rows=boulevardSquares(street.roads,MAPPED_CYCLING.segments);
  assert.deepEqual(rows,boulevardSquares(racing.roads,MAPPED_CYCLING.segments));
  assert.deepEqual(boulevardSquares(street.roads,MAPPED_CYCLING.segments,()=>true),[]);
  for(const side of ['east','west']){
    const group=rows.filter(p=>p.id.includes(side));
    assert.ok(group.length>25);
    assert.ok(group.some(p=>p.z<300)&&group.some(p=>p.z>700));
    for(const p of group){
      assert.equal((p.z-6)%10,0);
      assert.ok(p.z<370||p.z>454);
      assert.equal(onCarriageway(p.x,p.z,.37),false,p.id);
      if(side==='east')assert.ok(![316,326].includes(p.z));
    }
  }
  console.log(rows.length,'candidates before excluding street fixtures and racing routes');
});
