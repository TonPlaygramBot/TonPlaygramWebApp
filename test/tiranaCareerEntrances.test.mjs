import assert from 'node:assert/strict';
import test from 'node:test';
import { buildingAccessSites, SKY_TOWER_ID } from '../webapp/src/games/tiranastreets-november/shared/buildingAccess.mjs';
import { roofClearance } from '../webapp/src/games/tiranastreets-november/shared/rooftops.mjs';
import { streetFootprints } from '../webapp/src/games/tiranastreets-november/shared/streetFootprints.mjs';
import { WORLD } from '../webapp/src/games/tiranastreets-november/shared/world.mjs';

test('the shared street index leaves every mapped entrance clear in a full polygon check', () => {
  assert.equal(streetFootprints(), streetFootprints(WORLD.buildings));
  const sites = buildingAccessSites();
  assert.ok(sites.length >= 32);
  assert.equal(buildingAccessSites(WORLD), sites);
  for (const { entrance, building, id } of sites) {
    assert.ok(!WORLD.buildings.some(other => other !== building && roofClearance(entrance, other) > 0), id);
  }
});

const box = (x, z, w, h) => [[x,z], [x+w,z], [x+w,z+h], [x,z+h]];
const tower = { id: Number(SKY_TOWER_ID), h: 24, p: box(-87, -87, 14, 14) };

test('a neighbouring footprint spanning several cells blocks a door unless it opens into a courtyard', () => {
  const [original] = buildingAccessSites({ buildings: [tower] });
  const { x, z } = original.entrance;
  assert.equal(x, -80);
  assert.equal(z, -89.8);
  const wall = { id: 'wall', h: 6, p: box(-255, z - 2, 180, 4) };
  const [blocked] = buildingAccessSites({ buildings: [tower, wall] });
  assert.notDeepEqual(blocked.entrance, original.entrance);
  assert.equal(roofClearance(blocked.entrance, wall), 0);
  const yard = { ...wall, holes: [box(x - 1, z - 1, 2, 2)] };
  const [open] = buildingAccessSites({ buildings: [tower, yard] });
  assert.deepEqual(open.entrance, original.entrance);
});

test('distant shells are indexed once and duplicate IDs keep the first matching shell', () => {
  const far = box(800, 800, 10, 10);
  let reads = 0;
  const duplicate = { id: SKY_TOWER_ID, h: 4, get p() { reads++; return far; } };
  const world = { buildings: [tower, duplicate] };
  const [site] = buildingAccessSites(world);
  assert.equal(site.building, tower);
  assert.equal(reads, 1);
  assert.equal(buildingAccessSites(world)[0], site);
  assert.equal(reads, 1);
});
