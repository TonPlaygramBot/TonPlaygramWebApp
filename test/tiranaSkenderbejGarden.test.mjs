import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SKENDERBEJ_GREEN_RINGS} from '../webapp/src/games/tirana-environment/skenderbejGardenData.mjs';
import {insideRing} from '../webapp/src/games/tirana-environment/surfaceCore.mjs';
import {keepSquareTree} from '../webapp/src/games/tirana-environment/publicRealmCore.mjs';
const rings=new Map(SKENDERBEJ_GREEN_RINGS);
test('monument-adjacent turf and Parku Europa are distinct recorded garden areas',()=>{
 assert.equal(rings.size,25);
 assert.ok(insideRing([-15,10],rings.get(624093777)));
 assert.ok(insideRing([-12,-22],rings.get(624093793)));
 assert.ok(![...rings.values()].some(p=>insideRing([-35,-100],p)));
});
test('paved apron is kept clear without removing the grass-pit or park trunks',()=>{
 assert.equal(keepSquareTree({id:'node/4643946201',x:31.82,z:-27.53}),false);
 assert.equal(keepSquareTree({id:'placeholder',zone:'estimated-area-canopy',x:34,z:12}),false);
 assert.equal(keepSquareTree({id:'node/5893074406',x:16.99,z:11.82}),true);
 assert.equal(keepSquareTree({id:'node/5893074396',x:-17.98,z:43.83}),true);
 assert.equal(keepSquareTree({id:'placeholder',zone:'estimated-area-canopy',x:90,z:12}),true);
});
test('both game visuals share the same garden pass without replacing roads or geometry in WORLD',()=>{
 const source=rel=>readFileSync(new URL('../webapp/src/games/'+rel,import.meta.url),'utf8');
 assert.match(source('tirana-expansion/WorldEnhancements.ts'),/new GroundDetailLayer\(groundWorld/);
 assert.match(source('tirana-environment/GroundDetailLayer.ts'),/clipParkSurfaces\(SKENDERBEJ_GREEN_RINGS/);
 assert.match(source('tirana-environment/GroundDetailLayer.ts'),/\.\.\.ordinaryCuts,\.\.\.racingCuts/);
 assert.match(source('tiranastreets-november/cityBaseRenderer.ts'),/MAPPED_TREES\.filter\(t=>!MATURE_TREE_IDS\.has\(t\.id\)&&keepSquareTree\(t\)\)/);
});
