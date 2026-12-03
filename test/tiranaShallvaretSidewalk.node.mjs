import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {generatedPavingRing,roadRing,roadSurfaceIndex,splitRoadCells} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

const key = points => points.map(p => p.map(n => n.toFixed(8)).join(',')).sort();
const target = r => ['Rruga Dëshmorët e 4 Shkurtit','Rruga Ibrahim Rugova'].includes(r.name);
for (const [profile, world] of Object.entries({streets,november})) {
  test(profile+' applies the west apron on only the ten Shallvaret source segments', () => {
    const roads = world.roads.filter(target);
    const modified = roads.filter(r => !r.bridge && key(generatedPavingRing(r)).join('|') !== key(roadRing(r,r.w+3.8)).join('|'));
    assert.equal(modified.length,10);
    assert.ok(modified.some(r => r.a[1]===211.7));
    assert.ok(modified.some(r => r.b[1]===433.91));
    for (const r of modified) {
      const old = roadRing(r,r.w+3.8), next = generatedPavingRing(r);
      const westward = [r.a[1]-r.b[1],r.b[0]-r.a[0]];
      const len = Math.hypot(...westward);
      const sign = Math.sign(r.b[1]-r.a[1]);
      const west = p => ((p[0]-r.a[0])*westward[0]+(p[1]-r.a[1])*westward[1])*sign/len;
      assert.ok(Math.abs(Math.max(...next.map(west))-r.w/2-2.5)<1e-8);
      assert.ok(Math.abs(Math.min(...next.map(west))-Math.min(...old.map(west)))<1e-8);
      assert.deepEqual(key(next),key(generatedPavingRing({...r,a:r.b,b:r.a})));
      const clipped = roadSurfaceIndex([r])([next]);
      assert.ok(clipped.flat(2).every(p => Math.abs(west(p)) >= r.w/2-.002));
    }
    const bridge = roads.find(r=>r.bridge && r.a[1]===433.91);
    assert.ok(bridge);
    assert.equal(generatedPavingRing(bridge),null);
  });
}

test('the widened visual donor is indexed across a cell boundary', () => {
  const r = {a:[-117.8,380],b:[-117.8,399],name:'Rruga Dëshmorët e 4 Shkurtit',w:0.5};
  assert.ok(splitRoadCells([r],120).get('-2:3')?.roads.includes(r));
});
