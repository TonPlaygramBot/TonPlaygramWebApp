import { PARK_GAMES, VENUE_SITES, venueObstacles } from './venueSites.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import gamesCatalog from '../../../../config/gamesCatalog.js';
import { CITY_VENUES, streetVenue, clubDestination, entranceStation, nearbyVenue, careerLaunchRoute, careerReturnRoute, returningTable } from './venues.mjs';

test('all Games entries except the city have exactly one home club', () => {
  const outside = gamesCatalog.filter(game => game.slug !== 'tiranastreets');
  const halls = CITY_VENUES.filter(place => !place.home).flatMap(place =>
    place.games.filter(game => game.careerVenue === place.id));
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
  assert.equal(branches.length, 34);
  assert.equal(new Set(CITY_VENUES.map(place => place.id)).size, CITY_VENUES.length);
  for (const branch of branches) {
    const home = homeClubs.find(place => place.id === branch.home);
    assert.ok(home?.games.length, branch.name);
    if (!branch.outdoor) {
      assert.ok(home.games.filter(game => game.careerVenue === home.id)
        .every(game => branch.games.includes(game)), branch.name);
    }
    assert.ok(branch.games.every(game => homeClubs.some(place => place.games.includes(game))), branch.name);
    assert.equal(new Set(branch.games.map(game => game.slug)).size, branch.games.length);
    for (const other of CITY_VENUES) {
      if (other === branch) continue;
      assert.ok(Math.hypot(other.x - branch.x, other.z - branch.z) > branch.radius + other.radius, branch.name);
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

test('park tables fit inside their mapped greens and retain a path and both playable seats', async () => {
  const {MAPPED_PARKS}=await import('../../../tirana-environment/mappedAmenitiesCore.mjs');
  const {PARK_FITTINGS}=await import('../../../tirana-environment/parkFittings.mjs');
  const {roofClearance}=await import('../../../tirana-city-source/housingCore.mjs');
  const {CANOPY_TREES}=await import('../../../tirana-street-life/canopyRegistry.mjs');
  for(const {way,id} of PARK_GAMES) {
    const park=MAPPED_PARKS.find(p=>p.id==='way/'+way);
    assert.equal(park.category,'park');
    const hall=CITY_VENUES.find(v=>v.id===id);
    const pair=VENUE_SITES.filter(v=>v.id===id);
    assert.ok(hall.outdoor);
    assert.deepEqual(pair.map(v=>v.slug),['murlanroyale','domino-royal']);
    assert.ok(Math.hypot(pair[0].x-pair[1].x,pair[0].z-pair[1].z)>4);
    for (const {x,z,slug} of pair) {
      assert.ok(roofClearance(x,z,park.ring)>1.79,id);
      assert.ok(PARK_FITTINGS.every(([,a,b,,r])=>Math.hypot(x-a,z-b)>r+1.69),id);
      assert.ok(CANOPY_TREES.every(t=>Math.hypot(t.x-x,t.z-z)>2.34),id);
      const t=1.65/Math.hypot(hall.x-x,hall.z-z);
      const seat={x:x+(hall.x-x)*t,z:z+(hall.z-z)*t};
      assert.equal(nearbyVenue(seat),hall);
      assert.equal(hall.games[entranceStation(hall,seat)].slug,slug);
    }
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
  const {segmentDistance}=await import('../../../tirana-city-source/sourceCore.mjs');
  const doors=CITY_VENUES.filter(p=>p.door);
  assert.equal(doors.length,23);
  assert.equal(new Set(doors.map(p=>p.door.building)).size,doors.length);
  for(const place of doors) {
    const d=place.door;
    const shell=WORLD.buildings.find(b=>String(b.id)===d.building);
    assert.ok(shell && !shell.special && !shell.name && shell.h>=3.18,place.name);
    for (const u of [-1.46,0,1.46]) {
      assert.ok(shell.p.some((a,i,p)=>segmentDistance(d.x+u*d.nz,d.z-u*d.nx,a,p[(i+1)%p.length])<.01),place.name);
    }
    const stop=clubDestination(place);
    assert.equal(streetVenue(stop),place);
    assert.equal(streetVenue({...stop,carId:'car'}),null);
    assert.equal(streetVenue({x:d.x-d.nx,z:d.z-d.nz}),null);
    const route=findMapRoute(graph, SPAWN, {x:d.routeX,z:d.routeZ});
    assert.ok(route.reachable && route.accessDistance<.1,place.name);
    const n=Math.max(1,Math.ceil(Math.hypot(stop.x-d.routeX,stop.z-d.routeZ)/.35));
    for(let i=0;i<=n;i++){
      const x=d.routeX+(stop.x-d.routeX)*i/n,z=d.routeZ+(stop.z-d.routeZ)*i/n;
      assert.ok(world.clearance({x,z,y:groundHeight(x,z)+.08},2.5,.36),place.name);
    }
    const url=new URL(careerReturnRoute(place.id,place.games[0].slug),'https://local.test');
    assert.deepEqual(returningTable(stop,url.searchParams),{place,index:0});
  }
  const fixtures = venueObstacles(groundHeight);
  for (const [index, site] of VENUE_SITES.entries()) {
    const y = groundHeight(site.x, site.z) + .08;
    const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
    for (const u of [-site.w/2, 0, site.w/2]) for (const v of [-site.d/2, 0, site.d/2]) {
      const point = {x:site.x + u*c + v*s, z:site.z - u*s + v*c, y};
      assert.ok(world.clearance(point, 2, .15), site.id);
    }
    world.indexSolid(fixtures[index]);
    assert.equal(world.clearance({...site, y}, 1.9), false, site.id);
  }
  for (const place of CITY_VENUES) {
    const route = findMapRoute(graph, SPAWN, place);
    assert.equal(route.reachable, true, place.name);
    assert.ok(route.accessDistance < 0.1, place.name);
    const y = groundHeight(place.x, place.z) + 0.08;
    assert.equal(world.clearance({...place, y}, 1.9, place.home ? 1.4 : 0.34), true, place.name);
    // No motor road within 90 m of the clay court inside the park.
    if (place.id === 'liqeni-clay') continue;
    const drive = findMapRoute(roads, SPAWN, place);
    assert.ok(drive.reachable && drive.accessDistance <= (place.home && place.id !== 'rinia' && place.id !== 'park-248993659' ? 42 : 90), place.name);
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

test('the outdoor entrance opens the nearest table and the two squares lead with city racing', () => {
  const hall = (id) => CITY_VENUES.find(place => place.id === id);
  const slugs = id => hall(id).games.map(game => game.slug);
  assert.deepEqual(slugs('rinia'), ['murlanroyale', 'domino-royal']);
  assert.deepEqual(slugs('lounge'), ['texasholdem']);
  assert.deepEqual(slugs('piramida').slice(0,4), ['poolroyale','tabletennisroyal','snake','ludobattleroyal']);
  for (const id of ['skenderbej', 'mother']) assert.equal(slugs(id)[0], 'kartroyale');
  for (const id of ['west', 'liqeni', 'liqeni-clay']) assert.equal(slugs(id)[0], 'tennisroyal');
  assert.equal(nearbyVenue({x: 228.91, z: 1800.57}), hall('liqeni-clay'));
  assert.equal(nearbyVenue({x: 28, z: 494}), hall('west'));
  assert.equal(nearbyVenue({x: 29, z: 503.5}), null); // adjacent basketball court
  for (const site of VENUE_SITES) {
    const place = nearbyVenue(site);
    assert.equal(place.id, site.id);
    assert.equal(place.games[entranceStation(place,site)].slug, site.slug);
  }
  for (const place of CITY_VENUES.filter(v => v.home && !v.outdoor && !['mother','skenderbej'].includes(v.id))) {
    for (const game of ['poolroyale','snookerroyale']) assert.ok(slugs(place.id).includes(game), place.name);
  }
});
