import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  URBAN_ELEVATION as grid, geoToStreet, streetToGeo, urbanElevation
} from '../webapp/src/games/tirana-east/urbanElevation.mjs';
import { URBAN_BOUNDS } from '../webapp/src/games/tiranastreets/shared/urbanBounds.mjs';
import { fromGeo, toGeo } from '../webapp/src/games/tiranastreets/map/mapCore.mjs';
import { selectMappedLakes } from '../webapp/src/games/tirana-environment/mappedLakeCore.mjs';

const receipt = JSON.parse(readFileSync(new URL('../assets-source/tirana-east/urban-elevation.json', import.meta.url)));
const hash = data => createHash('sha256').update(data).digest('hex');
const { x: x0, z: z0, step, nx, nz } = grid;
const x1 = x0 + (nx-1)*step, z1 = z0 + (nz-1)*step;

test('WGS84 conversion follows the existing north-up street map across the playable cut', () => {
  const world = { origin: [41.3275, 19.8188] };
  assert.deepEqual(receipt.projection.originLatLon, world.origin);
  assert.deepEqual(geoToStreet(...world.origin), { x: 0, z: 0 });
  const [west, north, east, south] = URBAN_BOUNDS;
  assert.ok(x0 <= west-600 && x1 >= east+600 && z0 <= north-600 && z1 >= south+600);
  for (const x of [west, 0, 871.4, east]) for (const z of [north, 0, -1265.8, south]) {
    const coords = streetToGeo(x,z);
    assert.deepEqual(coords, toGeo(world, { x, z }));
    const p = geoToStreet(coords.latitude, coords.longitude);
    const map = fromGeo(world, coords);
    assert.ok(Math.hypot(x-p.x, z-p.z) < 1e-8);
    assert.ok(Math.hypot(p.x-map.x, p.z-map.z) < 1e-8);
  }
});

test('each quarter-metre sample survives signed 2-D delta decoding in row order', () => {
  assert.equal(receipt.source.url, grid.source);
  assert.equal(receipt.source.attribution, grid.attribution);
  assert.match(grid.attribution, /produced using Copernicus WorldDEM-30/);
  assert.match(grid.attribution, /do not incur any liability/);
  assert.equal(receipt.projection.vertical, 'EPSG:3855');
  const samples = Buffer.alloc(2*nx*nz);
  let min = Infinity, max = -Infinity;
  for (let j=0; j<nz; j++) for (let i=0; i<nx; i++) {
    const h = urbanElevation(x0+i*step, z0+j*step);
    assert.ok(Number.isInteger(h*4));
    min = Math.min(min,h);
    max = Math.max(max,h);
    samples.writeInt16LE(h*4, 2*(j*nx+i));
  }
  assert.equal(hash(samples), receipt.grid.int16LeSha256);
  assert.equal(min, receipt.grid.minMetres);
  assert.equal(max, receipt.grid.maxMetres);
});

test('absolute heights preserve both low western streets and high southern relief, with no seam at x=0', () => {
  assert.equal(urbanElevation(0,0), 109.5);
  assert.ok(urbanElevation(-4650,-1720) < 75);
  assert.ok(urbanElevation(-1590,3030) > 300);
  assert.ok(urbanElevation(3420,-2940) > 220);
  for (let z=z0; z<=z1; z+=step) {
    assert.ok(Math.abs(urbanElevation(-.001,z)-urbanElevation(.001,z)) < .002);
  }
  for (const [x,z] of [[-30,-60], [0,0], [x0,z0], [x1-step,z1-step]]) {
    const corners = [[0,0],[0,step],[step,0],[step,step]].map(([dx,dz]) => urbanElevation(x+dx,z+dz));
    assert.equal(urbanElevation(x+step/2,z+step/2), corners.reduce((a,b)=>a+b)/4);
  }
  assert.equal(urbanElevation(x0-100,z0-100), urbanElevation(x0,z0));
  assert.equal(urbanElevation(x1+100,z1+100), urbanElevation(x1,z1));
});

test('all mapped banks and their 4×4 interpolation footprints stay on each individual lake level', async () => {
  const { NEIGHBOURHOOD } = await import('../webapp/src/games/tirana-neighbourhood/data.mjs');
  const lakes = selectMappedLakes(NEIGHBOURHOOD.water).map(({id, polygons}) => ({id, polygons}));
  assert.equal(hash(JSON.stringify(lakes)+'\n'), receipt.lakes.sha256);
  assert.deepEqual(lakes.map(({id})=>receipt.lakes.levels[id].metres), [114,124.5]);
  // A simple shoreline fade doubled this west-bank service-road grade.
  const west = urbanElevation(-420,2670), east = urbanElevation(-390,2670);
  assert.ok(west > east && (west-east)/step < .30);
  for (const {id, polygons} of lakes) {
    const level = receipt.lakes.levels[id].metres;
    for (const {outer, holes=[]} of polygons) for (const ring of [outer, ...holes]) {
      for (let i=0; i<ring.length; i++) {
        const [x,z] = ring[i], [xNext,zNext] = ring[(i+1)%ring.length];
        const count = Math.max(1,Math.ceil(Math.hypot(xNext-x,zNext-z)/8));
        for (let j=0; j<count; j++) {
          const a = Math.floor((x+(xNext-x)*j/count)/step)*step;
          const b = Math.floor((z+(zNext-z)*j/count)/step)*step;
          for (let r=-1; r<=2; r++) for (let c=-1; c<=2; c++) {
            assert.equal(urbanElevation(a+c*step,b+r*step), level, id);
          }
        }
      }
    }
  }
});
