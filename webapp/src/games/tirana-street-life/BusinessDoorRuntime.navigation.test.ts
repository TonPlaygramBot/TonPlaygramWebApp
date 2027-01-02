// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { ImageLoader, InstancedMesh, Matrix4 } from 'three';
import { StreetLifeLayer } from './StreetLifeLayer';
import { STREET_LIFE } from './registry.mjs';
import { ARTERIAL_FRONTAGES } from './arterialFrontageData.mjs';
import { etchingCells, glassAtlasSize, words } from './shopGlassArt';
import { NEIGHBOURHOOD } from '../tirana-neighbourhood/data.mjs';
import { MARKET_FRONTAGE_WIDTHS } from '../tirana-neighbourhood/marketFrontagesData.mjs';
import { withVerifiedNeighbourhoodStorefront } from '../tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import { reviewedRetailSites } from './reviewedRetailSites.mjs';

const site = STREET_LIFE.storefronts.find((s) => s.id === 'node/4406511693')!; // Bar Foster, Rruga e Durrësit
const layers: StreetLifeLayer[] = [];
afterEach(() => {
  for (const layer of layers.splice(0)) layer.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubArtwork() {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    (() =>
      new Proxy(
        {},
        {
          get: (obj, key) =>
            key === 'measureText'
              ? () => ({ width: 80 })
              : Reflect.has(obj, key)
                ? Reflect.get(obj, key)
                : () => {}
        }
      )) as unknown as typeof HTMLCanvasElement.prototype.getContext
  );
  vi.stubGlobal('Path2D', class {});
  const images = vi.spyOn(ImageLoader.prototype, 'load').mockImplementation(() => new Image());
  return () => images.mock.calls.find(([url]) => url.endsWith('shop-interiors.webp'))![1]!(new Image());
}

// Transform from the actual batched +Z-facing door centre to pavement space.
function approach(m: Matrix4, out: number, across = 0) {
  const e = m.elements;
  return { x: e[12] + e[8] * out + e[10] * across, z: e[14] + e[10] * out - e[8] * across };
}

it('activates only the open Career entrance on the pavement side of the rendered door', () => {
  const finishAtlas = stubArtwork();
  const layer = new StreetLifeLayer(undefined, { careerDetail: true });
  layers.push(layer);
  const windows = layer.group.getObjectByName('Tirana · street window displays') as InstancedMesh;
  layer.update(0, site, true);
  finishAtlas();
  layer.setRetailTime(12);
  layer.update(1, site, true);
  expect(windows.count).toBeGreaterThan(1);
  const door = new Matrix4();
  windows.getMatrixAt(1, door); // nearest store has one display, then its door
  const visitor = approach(door, 1);
  const entry = layer.nearestBusiness(visitor)!;
  expect(entry).toMatchObject({ id: site.id, kind: 'bar', name: 'Bar Foster', street: site.street });
  expect(entry.x).toBeCloseTo(door.elements[12], 4);
  expect(entry.z).toBeCloseTo(door.elements[14], 4);
  expect(layer.nearestBusiness(approach(door, 3.19, 1.44))).toBe(entry);
  for (const point of [
    approach(door, -0.02),
    approach(door, 3.21),
    approach(door, 1, 1.46),
    approach(door, 1, -1.46)
  ]) {
    expect(layer.nearestBusiness(point)?.id).not.toBe(site.id);
  }
  const closer = { ...entry, id: 'nearer-kit', ...approach(door, 0.75) };
  const farther = { ...entry, id: 'farther-kit', ...approach(door, -0.25) };
  expect(layer.nearestBusiness(visitor, closer)).toBe(closer);
  expect(layer.nearestBusiness(visitor, farther)).toBe(entry);

  for (const [i, hour] of [21.95, 21.99, 22, 9.99, 10].entries()) {
    layer.setRetailTime(hour);
    layer.update(2 + i, visitor, false);
    expect(layer.nearestBusiness(visitor)?.id === site.id, String(hour)).toBe(i === 0 || i === 4);
  }
  layer.update(7, { x: 0, z: 0 }, false);
  expect(layer.nearestBusiness(visitor)).toBeUndefined();
  layer.update(8, visitor, false);
  expect(layer.nearestBusiness(visitor)?.id).toBe(site.id);
  layer.dispose();
  expect(layer.nearestBusiness(visitor)).toBeUndefined();
  expect(layer.nearestBusiness(visitor, closer)).toBe(closer);
}, 60000);

it('does not offer business entry when another mode renders the same open storefront', () => {
  const finishAtlas = stubArtwork();
  const layer = new StreetLifeLayer();
  layers.push(layer);
  layer.setRetailTime(12);
  layer.update(0, site);
  finishAtlas();
  layer.update(1, site);
  const windows = layer.group.getObjectByName('Tirana · street window displays') as InstancedMesh;
  expect(windows.count).toBeGreaterThan(1);
  const door = new Matrix4();
  windows.getMatrixAt(1, door);
  expect(layer.nearestBusiness(approach(door, 1))).toBeUndefined();
}, 60000);

it('requires the loaded neighbourhood kit and matches the scaled salon door exactly once', () => {
  const finishAtlas = stubArtwork();
  const salon = reviewedRetailSites(NEIGHBOURHOOD.storefronts)
    .map(withVerifiedNeighbourhoodStorefront)
    .find((store) => store.id === 'node/11352644135')!;
  expect(salon.width).not.toBe(4);
  const layer = new StreetLifeLayer(
    { storefronts: [salon], fuel: [], stops: [], advertising: [] },
    { careerDetail: true },
    true,
    false,
    MARKET_FRONTAGE_WIDTHS
  );
  layers.push(layer);
  const windows = layer.group.getObjectByName('Tirana · street window displays') as InstancedMesh;
  layer.setRetailTime(12);
  const kits = new Map([[salon.model, {}]]);
  layer.update(0, salon, false, false, kits);
  finishAtlas();
  layer.update(1, salon, false, false, kits);
  expect(windows.count).toBe(2);
  const door = new Matrix4();
  windows.getMatrixAt(1, door);
  const visitor = approach(door, 1);
  const entry = layer.nearestBusiness(visitor)!;
  expect(entry).toMatchObject({ id: salon.id, name: 'Sallon Endri', kind: 'barber' });
  expect(entry.x).toBeCloseTo(door.elements[12], 4);
  expect(entry.z).toBeCloseTo(door.elements[14], 4);
  layer.update(2, visitor, false, false, new Map());
  expect(windows.count).toBe(0);
  expect(layer.nearestBusiness(visitor)).toBeUndefined();
});

it('registers mapped wash portals, lodging and repair shop doors only for Career', async () => {
  const { ADDITIONAL_COMMERCIAL_FRONTAGES } = await import('./additionalCommercialFrontages.mjs');
  const { todiVenues } = await import('./todiVenues.mjs');
  const todi = todiVenues(NEIGHBOURHOOD, NEIGHBOURHOOD.storefronts, {
    clear: () => true,
    avoid: () => false
  }).find((v) => v.key === 'wash')!;
  const washes = [...ADDITIONAL_COMMERCIAL_FRONTAGES.filter((s) => s.kind === 'car_wash'), todi];
  const { buildStreetModel } = await import('./streetModels.mjs');
  const doors = reviewedRetailSites(ADDITIONAL_COMMERCIAL_FRONTAGES).filter((s) =>
    ['hostel', 'guest_house', 'car_repair', 'motorcycle_repair'].includes(s.kind)
  );
  expect(washes.length).toBeGreaterThan(1);
  expect(doors.filter((site) => site.kind === 'hostel').length).toBeGreaterThan(1);
  expect(doors.filter((site) => site.kind.endsWith('_repair'))).toHaveLength(9);
  stubArtwork();
  for (const careerDetail of [true, false]) {
    const layer = new StreetLifeLayer(undefined, { careerDetail });
    layers.push(layer);
    layer.setRetailTime(12);
    for (const [i, wash] of washes.entries()) {
      const dx = Math.sin(wash.yaw),
        dz = Math.cos(wash.yaw);
      const point = (out: number) => ({ x: wash.x + dx * out, z: wash.z + dz * out });
      layer.update(i, point(1.4), true);
      const entry = layer.nearestBusiness(point(1.4));
      if (careerDetail) {
        expect(entry, wash.id).toMatchObject({ id: wash.id, name: wash.name, kind: 'car_wash' });
        expect(layer.nearestBusiness(point(-0.2))?.id).not.toBe(wash.id);
      } else expect(entry).toBeUndefined();
    }
    for (const [i, front] of doors.entries()) {
      // Measure the door from the modeled pane independently of careerWindowPlan.
      const pane = buildStreetModel(front, 'storefront')
        .parts.filter((p) => p.shape === 'glass')
        .at(-1)!;
      const nx = Math.sin(front.yaw),
        nz = Math.cos(front.yaw);
      const sill = pane.p[2] + pane.s[2] / 2 + 0.003;
      const x = front.x + nz * pane.p[0] + nx * sill,
        z = front.z - nx * pane.p[0] + nz * sill;
      const point = { x: x + nx, z: z + nz };
      layer.update(50 + i, point, true);
      const door = layer.nearestBusiness(point);
      if (!careerDetail || front.placementMatch === 'estimated-adjacent-footprint') {
        expect(door?.id).not.toBe(front.id);
        continue;
      }
      expect(door, front.id).toMatchObject({
        id: front.id,
        kind: front.kind.endsWith('_repair') ? 'garage' : 'lodging',
        trade: front.kind,
        name: front.name
      });
      expect(door!.x).toBeCloseTo(x, 5);
      expect(door!.z).toBeCloseTo(z, 5);
      expect(layer.nearestBusiness({ x: x - 0.2 * nx, z: z - 0.2 * nz })?.id).not.toBe(front.id);
    }
    layer.update(100, { x: 0, z: 0 }, true);
    expect(layer.nearestBusiness(todi)).toBeUndefined();
  }
}, 60000);

it('prints the pastry engraving only in Career on primary and arterial glass', async () => {
  const { ADDITIONAL_COMMERCIAL_FRONTAGES } = await import('./additionalCommercialFrontages.mjs');
  const fronts = [
    ADDITIONAL_COMMERCIAL_FRONTAGES.find((s) => s.id === 'commercial-frontage/node/6841201387')!, // Reka
    ARTERIAL_FRONTAGES.find((s) => s.id === 'arterial/node/6841113809')! // Dolce Arbi
  ];
  const cell = etchingCells[words.indexOf('PASTIÇERI')]!;
  stubArtwork();
  for (const careerDetail of [false, true]) {
    const layer = new StreetLifeLayer(undefined, { careerDetail });
    layers.push(layer);
    const lettering = layer.group.getObjectByName('Tirana:glass-etchings-and-opening-hours') as InstancedMesh;
    const uv = lettering.geometry.getAttribute('letteringCell');
    const matrix = new Matrix4();
    for (const [i, front] of fronts.entries()) {
      layer.update(i, front, true);
      let matches = 0;
      for (let j = 0; j < lettering.count; j++) {
        lettering.getMatrixAt(j, matrix);
        if (Math.hypot(matrix.elements[12] - front.x, matrix.elements[14] - front.z) > front.width / 2) continue;
        if (Math.round(uv.getZ(j) * glassAtlasSize) === cell.w) matches++;
      }
      expect(matches, front.id).toBe(careerDetail ? 1 : 0);
    }
  }
}, 60000);
