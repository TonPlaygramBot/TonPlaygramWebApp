import test from 'node:test';
import assert from 'node:assert/strict';
import gamesCatalog from '../../../../config/gamesCatalog.js';
import { CITY_VENUES, nearbyVenue, careerLaunchRoute, careerReturnRoute, returningTable } from './venues.mjs';

test('all Games entries except the city have exactly one home club', () => {
  const outside = gamesCatalog.filter(game => game.slug !== 'tiranastreets');
  const halls = CITY_VENUES.filter(place => !place.home).flatMap(place => place.games);
  assert.deepEqual(halls.map(g => g.slug).sort(), outside.map(g => g.slug).sort());
  for (const game of outside) {
    const hall = halls.find(g => g.slug === game.slug);
    assert.equal(hall.route, game.route);
    assert.equal(hall.name, game.name);
    const launch = careerLaunchRoute(hall);
    if (game.slug === 'texasholdem') {
      assert.equal(launch, '/games/texasholdem?mode=local&practice=career');
    } else {
      assert.equal(launch, game.route);
    }
  }
});

test('each outlying hall has unique coordinates, a home club and active catalog games', () => {
  const homeClubs = CITY_VENUES.filter(place => !place.home);
  const branches = CITY_VENUES.filter(place => place.home);
  assert.equal(homeClubs.length, 6);
  assert.equal(branches.length, 20);
  assert.equal(new Set(CITY_VENUES.map(place => place.id)).size, CITY_VENUES.length);
  for (const branch of branches) {
    const home = homeClubs.find(place => place.id === branch.home);
    assert.ok(home?.games.length, branch.name);
    assert.ok(home.games.every(game => branch.games.includes(game)), branch.name);
    assert.ok(branch.games.every(game => homeClubs.some(place => place.games.includes(game))), branch.name);
    assert.equal(new Set(branch.games.map(game => game.slug)).size, branch.games.length);
    for (const other of CITY_VENUES) {
      if (other === branch) continue;
      assert.ok(Math.hypot(other.x - branch.x, other.z - branch.z) > 180, branch.name);
    }
  }
  assert.ok(branches.some(place => place.x < -4000));
  assert.ok(branches.some(place => place.x > 3000));
  assert.ok(branches.some(place => place.z < -2500));
  assert.ok(branches.some(place => place.z > 2000));
});

test('only a nearby pedestrian can enter a venue', () => {
  assert.equal(nearbyVenue(null), null);
  assert.equal(nearbyVenue({x: NaN, z: 0}), null);
  for (const place of CITY_VENUES) {
    assert.equal(nearbyVenue(place), place);
    assert.equal(nearbyVenue({...place, x: place.x + place.radius + 0.01}), null);
    assert.equal(nearbyVenue({...place, carId: 'car'}), null);
    assert.equal(nearbyVenue({...place, aircraftId: 'heli'}), null);
    assert.equal(careerReturnRoute(place.id), '/games/tiranastreets?mode=ai&activity=street-career&returnVenue=' + place.id);
  }
});

test('each entrance has pedestrian clearance and is reachable from the Career spawn', async () => {
  const { WORLD, SPAWN } = await import('../../shared/engine.mjs');
  const { buildMapGraph, findMapRoute } = await import('../../map/mapCore.mjs');
  const { StreetWorld } = await import('../spatialCore.mjs');
  const { groundHeight } = await import('../../../tirana-east/terrainCore.mjs');
  const graph = buildMapGraph(WORLD);
  const roads = buildMapGraph(WORLD, 'drive');
  const world = new StreetWorld(undefined, true, 'solo');
  for (const place of CITY_VENUES) {
    const route = findMapRoute(graph, SPAWN, place);
    assert.equal(route.reachable, true, place.name);
    assert.ok(route.accessDistance < 0.1, place.name);
    const y = groundHeight(place.x, place.z) + 0.08;
    assert.equal(world.clearance({...place, y}, 1.9, place.home ? 1.4 : 0.34), true, place.name);
    const drive = findMapRoute(roads, SPAWN, place);
    assert.ok(drive.reachable && drive.accessDistance <= (place.home ? 42 : 90), place.name);
  }
});

test('every catalog station can resume at its own saved entrance without teleporting or relaunching', () => {
  for (const place of CITY_VENUES) {
    const previous = new URL(careerReturnRoute(place.id), 'https://local.test');
    assert.equal(returningTable(place, previous.searchParams), null);
    assert.equal(careerReturnRoute(place.id, 'unknown'), careerReturnRoute(place.id));
    for (const [index,game] of place.games.entries()) {
      const url = new URL(careerReturnRoute(place.id, game.slug), 'https://local.test');
      assert.equal(url.pathname, '/games/tiranastreets');
      assert.equal(url.searchParams.get('returnGame'), game.slug);
      assert.deepEqual(returningTable(place, url.searchParams), {place, index});
      assert.equal(returningTable({...place, carId:'car'}, url.searchParams), null);
      assert.equal(returningTable({...place, x:place.x+place.radius+.5}, url.searchParams), null);
      assert.equal(returningTable(CITY_VENUES.find(v=>v!==place), url.searchParams), null);
      url.searchParams.set('returnGame', '../games');
      assert.equal(returningTable(place,url.searchParams), null);
    }
  }
});
