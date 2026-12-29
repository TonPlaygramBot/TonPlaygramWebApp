import test from 'node:test';
import assert from 'node:assert/strict';
import { auditCareerStorefronts } from '../webapp/scripts/tirana/auditCareerStorefronts.mjs';

const { summary, rows } = auditCareerStorefronts();
const sites = new Map(rows.map((site) => [site.id, site]));
const rooms = rows.filter((site) => site.room);

test('inventory keeps distinct mapped tenants and only includes plausible planned doors', () => {
  assert.equal(sites.size, rows.length);
  const sources = rows.map((s) => s.osm).filter(Boolean);
  assert.equal(new Set(sources).size, sources.length);
  assert.equal(summary.attribution, '© OpenStreetMap contributors');
  assert.equal(summary.candidates, rooms.length);
  assert.equal(
    Object.values(summary.byRoom).reduce((a, b) => a + b, 0),
    rooms.length
  );
  for (const layer of ['city', 'arterial', 'market', 'kit']) assert.ok(summary.byDoorLayer[layer] > 0);
  for (const site of rooms) {
    assert.ok(site.buildingId, site.id);
    if (site.room === 'car_wash') {
      // Open-sided wash portals have posts instead of a glazed door.
      assert.equal(site.trade, 'car_wash');
      assert.equal(site.panes, 0);
    } else assert.ok(site.panes >= 2 || site.layer === 'reviewed', site.id);
    assert.ok(site.doorXZ.every(Number.isFinite), site.id);
  }
});

test('opens only the lodging fronts with a mapped host and a glazed door', () => {
  const lobbies = rooms.filter((site) => site.room === 'lodging');
  assert.equal(lobbies.filter((site) => site.trade === 'hostel').length, 9);
  assert.equal(lobbies.filter((site) => site.trade === 'guest_house').length, 7);
  for (const site of lobbies) {
    assert.ok(site.osm && site.name && site.panes === 2, site.id);
    assert.equal(site.hostAccess, null, site.id);
  }
  for (const id of ['commercial-frontage/node/6684921127', 'commercial-frontage/node/4548116099']) {
    assert.equal(sites.get(id).room, null);
  }
});

test('opens repair shops only where the map supplies a host and separate workshop glazing', () => {
  const workshops = rooms.filter((site) => site.room === 'garage');
  assert.equal(workshops.filter((site) => site.trade === 'car_repair').length, 8);
  assert.equal(workshops.filter((site) => site.trade === 'motorcycle_repair').length, 1);
  for (const site of workshops) {
    assert.ok(site.osm && site.name && site.panes === 2, site.id);
    assert.equal(site.hostAccess, null, site.id);
    assert.equal(site.layer, 'city', site.id);
  }
});

test('retains schedules, host overlaps and unknowns separately from the proposed interior', () => {
  const bakery = sites.get('commercial-frontage/node/6369831134');
  assert.equal(bakery.room, 'bakery');
  assert.equal(bakery.simulatedHours, 'Mo-Su 06:30-22:00');
  assert.equal(bakery.osm, 'https://www.openstreetmap.org/node/6369831134');
  assert.equal(
    new URL(bakery.manualSearch).searchParams.get('query'),
    [bakery.name, bakery.street, 'Tiranë', 'Albania'].join(', ')
  );
  const cafe = sites.get('node/6863923286');
  assert.equal(cafe.room, 'cafe');
  assert.equal(cafe.simulatedHours, null);
  assert.equal(cafe.exteriorReference, null);
  assert.equal(sites.get('commercial-frontage/node/11197280647').room, 'pharmacy');
  assert.equal(sites.get('arterial/node/10887963692').hostAccess, 'public-foyer');
  assert.ok(rows.every((site) => site.name || site.manualSearch === null));
});

test('bespoke facades and district owners do not create duplicate generic entrances', () => {
  for (const id of [
    'node/12779107687',
    'way/1111613943',
    'tower-front/amo-sushi',
    'reviewed-front/beautyline-myslym-shyri',
    'reviewed-front/burger-heaven-myslym-shyri',
    'node/10950616148',
    'node/9124938665',
    'node/6824084783',
    'node/11386381423',
    'node/11769866127',
    'node/12412793811'
  ]) {
    const site = sites.get(id);
    assert.equal(site.layer, 'bespoke', id);
    assert.equal(site.room, null, id);
    assert.equal(site.doorXZ, null, id);
  }
  const beauty = sites.get('reviewed-front/beautyline-myslym-shyri');
  assert.equal(beauty.osm, null);
  assert.equal(beauty.exteriorReference, 'https://beautyline.al/');
});

test('the byrektore uses its own lower landing without impersonating a mapped business listing', () => {
  const bakery = sites.get('user-byrektore-unit2');
  assert.equal(bakery.room, 'bakery');
  assert.equal(bakery.buildingId, '651919189');
  assert.equal(bakery.panes, 0);
  assert.equal(bakery.osm, null);
  assert.equal(bakery.manualSearch, null);
  assert.deepEqual(bakery.doorXZ, [bakery.x, bakery.z]);
  assert.equal(bakery.exteriorReference, 'docs/tirana-petro-nini-shop-fittings.md');
});

test('bakery entrance follows the downstairs flight without covering the office stairs', async () => {
  const { doorDistance, unitTwoDoor } =
    await import('../webapp/src/games/tirana-street-life/businessDoor.mjs');
  const { petroMarketRow, petroMarketSteps } =
    await import('../webapp/src/games/tirana-tabakeve/petroMarketRow.mjs');
  const { NEIGHBOURHOOD } = await import('../webapp/src/games/tirana-neighbourhood/data.mjs');
  const bays = petroMarketRow(NEIGHBOURHOOD);
  const door = unitTwoDoor(bays);
  const bakery = bays.find((b) => b.name === 'BYREKTORE');
  const stairs = petroMarketSteps(bakery);
  const at = (x) => ({ x: bakery.x + x * door.nz + door.nx, z: bakery.z - x * door.nx + door.nz });
  assert.ok(Number.isFinite(doorDistance(door, at(stairs[0].x))));
  assert.equal(doorDistance(door, at(1.085)), Infinity);
  assert.equal(unitTwoDoor([]), undefined);
});
