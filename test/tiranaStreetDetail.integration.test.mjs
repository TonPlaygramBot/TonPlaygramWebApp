// Full-checkout tests. Not replaced with a synthetic WORLD when sources are absent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {STREET_DETAILS,detailPostObstacles} from '../webapp/src/games/tirana-street-detail/sharedRoadDetails.mjs';
import {ribbonExclusion} from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';
import {OBSTACLES,ORIGIN} from '../webapp/src/games/blackwater/shared/layout.mjs';
import {TRACKS,makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {WORLD as city} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../webapp/src/games/tiranastreets/shared/world.mjs';

test('central source and the complete road, routing and seam data match the original city',()=>{
 // Pin the actual source and the runtime geometry from 94e1bc7. Hashing the
 // adapter's JS stopped detecting map changes once it imported its data.
 const b=readFileSync(new URL('../webapp/src/games/tiranastreets/shared/centralWorld.mjs',import.meta.url));
 assert.equal(createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'),'69157413d6ebc8eeb2c822436dde2761e793b6b7');
 for (const world of [city,racing]) {
   const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
   assert.equal(digest(world.roads),'9f5dd817c0276836ad68e91a9f5a5c9f26b1b941bc5044bcbdd0429c038279d3');
   assert.equal(digest(world.graph),'c36179f99077038018b364e49ddb957927e08e97e962c86f08af55c857422e84');
   assert.equal(digest(world.sourceNodeAliases),'c1193cd92bca1161d7bec5ba9155963b9c0059e4fd36cb58c4a7f8e5be513022');
 }
 for (const field of ['roads','buildings','graph','water','waterAreas','sourceNodeAliases','regionalCoverage']) assert.notEqual(city[field],racing[field]);
 for (const field of ['nodes','edges','directions']) assert.notEqual(city.graph[field],racing.graph[field]);
 assert.notEqual(city.graph.nodes[0],racing.graph.nodes[0]);
 assert.notEqual(city.graph.edges[0],racing.graph.edges[0]);
 assert.ok(STREET_DETAILS.decals.some(p=>p.kind==='bicycle'),'Real stored city must produce a visible cycle section');
 assert.equal(STREET_DETAILS.posts.length,0,'Concrete pedestrian posts are removed');
});
test('removed concrete posts leave no invisible FPS collision boxes',()=>{
 assert.deepEqual(detailPostObstacles(ORIGIN),[]);
 assert.equal(OBSTACLES.filter(o=>o.minY===.23).length,0);
});
test('every Racing Royal circuit has a closed ribbon exclusion without changing its points',()=>{
 for(const config of TRACKS){const track=makeTrack(config.id),before=JSON.stringify(track.points),exclude=ribbonExclusion(track);
  assert.ok(track.points.every(p=>exclude(p.x,p.z,1)));
  const retained=STREET_DETAILS.posts.filter(p=>!exclude(p.x,p.z,1));
  assert.ok(retained.length<=STREET_DETAILS.posts.length);assert.equal(JSON.stringify(track.points),before);
 }
});
