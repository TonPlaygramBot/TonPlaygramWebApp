import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildingAccessSites, SKY_TOWER_ID
} from '../webapp/src/games/tiranastreets-november/shared/buildingAccess.mjs';
import {
  roofClearance, rooftopHelicopterSites
} from '../webapp/src/games/tiranastreets-november/shared/rooftops.mjs';

const square = (x, z, r) => [[x-r,z-r],[x+r,z-r],[x+r,z+r],[x-r,z+r]];
const tower = {id: Number(SKY_TOWER_ID), h: 24, p: square(0,0,10)};
const neighbour = {id:'other', h:7, p:square(0,-12.8,2), minX:500, minZ:500};

test('Career doors keep their edge order, skip a blocked entrance and honour real courtyards', () => {
  const entrance = (...extra) => buildingAccessSites({buildings:[tower,...extra]})[0].entrance;
  const first = entrance();
  assert.deepEqual([first.x, first.z], [0,-12.8]);
  const next = entrance(neighbour);
  assert.deepEqual([next.x,next.z], [12.8,0]);
  assert.deepEqual(entrance({...neighbour,holes:[square(0,-12.8,1)]}),first);
  // An edge has zero clearance, so it cannot block the candidate.
  assert.deepEqual(entrance({...neighbour,p:square(2,-12.8,2)}),first);
  assert.deepEqual(buildingAccessSites({buildings:[tower,{...neighbour,p:square(0,0,20)}]}),[]);
});

test('the first building with a matching ID wins and cached sites stay local to their world', () => {
  const other = {...tower,id:SKY_TOWER_ID,p:square(100,100,10)};
  const world = {buildings:[tower,other]};
  const sites = buildingAccessSites(world);
  assert.equal(sites.length,1);
  assert.equal(sites[0].building,tower);
  assert.equal(buildingAccessSites(world),sites);
  assert.equal(buildingAccessSites({buildings:[other,tower]})[0].building,other);
});

test('roof search keeps the first deepest sample and respects inner rings', () => {
  const roof = {id:7,h:60,p:square(0,0,24),holes:[square(0,0,3)]};
  const [site]=rooftopHelicopterSites({buildings:[roof]},1);
  let best={clearance:0};
  for(let x=-18;x<=18;x+=2)for(let z=-18;z<=18;z+=2){
    const clearance=roofClearance({x,z},roof);
    if(clearance>best.clearance)best={x,z,clearance};
  }
  assert.deepEqual({x:site.x,z:site.z,clearance:site.clearance},best);
  assert.equal(roofClearance({x:0,z:0},roof),0);
  assert.equal(roofClearance({x:4,z:0},roof),1);
});
