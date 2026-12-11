import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chapters, distance } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { gearFor } from '../webapp/src/games/tiranastreets-november/revolucion/gear.mjs';
import { startCheerPickup } from '../webapp/src/games/tiranastreets-november/revolucion/cheer.mjs';
import { routeFor } from '../webapp/src/games/tiranastreets-november/revolucion/route.mjs';
import { WORLD, collide } from '../webapp/src/games/tiranastreets-november/shared/engine.mjs';
import { roadsNear, segmentDistance } from '../webapp/src/games/tiranastreets-november/shared/streetLayout.mjs';
import { insideRing } from '../webapp/src/games/tirana-environment/surfaceCore.mjs';
import { CITY_BUILDING_DATA } from '../webapp/src/games/tirana-city-source/cityBuildingData.mjs';

function worldPoint(stage, { x, z }) {
  const route = routeFor(stage);
  const c = Math.cos(route.yaw), s = Math.sin(route.yaw);
  return { x: route.x + c * x + s * z, z: route.z - s * x + c * z };
}

test('the direct route and the route collecting the cheer and all gear can both be walked in Tirana 27', () => {
  for (const [stage, chapter] of chapters.entries()) {
    const withGear = [...chapter.stops, ...gearFor(stage), startCheerPickup(stage)].sort((a, b) => b.z - a.z);
    for (const route of [chapter.stops, withGear]) {
      let from = routeFor(stage);
      for (const stop of route) {
        const to = worldPoint(stage, stop);
        const steps = Math.ceil(distance(from, to) / .5);
        assert.ok(steps > 0, stop.label ?? stop.name);
        for (let i = 0; i <= steps; i++) {
          const x = from.x + (to.x - from.x) * i / steps;
          const z = from.z + (to.z - from.z) * i / steps;
          assert.equal(collide({ x, z }, .45), false, stop.label ?? stop.name);
        }
        from = to;
      }
    }
  }
});

test('the march stays on the mapped square, boulevard, bridge and landmark approaches', () => {
  const stops = chapters.map((chapter, stage) => chapter.stops.map(stop => worldPoint(stage, stop)));
  const square = WORLD.areas.find(ring => insideRing([0, 0], ring));
  assert.ok(stops[0].every(p => insideRing([p.x, p.z], square)));
  const onBoulevard = ({ x, z }, bridge = false) => roadsNear(x, z).some(road =>
    road.name === 'Bulevardi Dëshmorët e Kombit' && road.bridge === bridge &&
    segmentDistance(x, z, road.a, road.b) <= road.w / 2);
  assert.ok([...stops[1], ...stops[4]].every(p => onBoulevard(p)));
  assert.ok(onBoulevard(stops[2][1], true) && onBoulevard(stops[2][2], true));
  const pyramid = WORLD.landmarks.find(point => point.id === 'pyramid');
  assert.ok(distance(stops[3].at(-1), pyramid) < 55);
  const building = CITY_BUILDING_DATA.buildings.find(b => b.site === 'prime-minister');
  assert.ok(building.p.some(([x, z]) => distance(stops[4].at(-1), { x, z }) < 40));
});
