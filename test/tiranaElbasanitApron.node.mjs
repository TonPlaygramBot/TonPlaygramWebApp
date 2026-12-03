import assert from 'node:assert/strict';
import {test} from 'node:test';
import {WORLD as streets} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {generatedPavingRing,roadRing} from '../webapp/src/games/tirana-environment/roadSurfaceCore.mjs';

for (const [profile, world] of Object.entries({streets,november})) {
  test(profile+' retains asphalt and removes only the unsupported Elbasanit apron', () => {
    const roads=world.roads.filter(r=>r.name==='Rruga e Elbasanit'&&!r.bridge);
    const ways=new Set(['624942332','624942344']);
    const audited=roads.filter(r=>ways.has(String(r.way)));
    assert.deepEqual(new Set(audited.map(r=>String(r.way))),ways);
    for(const r of audited) {
      assert.equal(r.tags.sidewalk,'no');
      assert.equal(r.tags.surface,'asphalt');
      assert.equal(generatedPavingRing(r),null);
      assert.ok(roadRing(r)?.length===4);
      assert.ok(generatedPavingRing({...r,walk:true}));
      assert.ok(generatedPavingRing({...r,tags:{...r.tags,sidewalk:'right'}}));
    }
    assert.ok(roads.filter(r=>!ways.has(String(r.way))).every(r=>generatedPavingRing(r)?.length===4));
    console.log(profile,audited.length,'segments excluded');
  });
}
