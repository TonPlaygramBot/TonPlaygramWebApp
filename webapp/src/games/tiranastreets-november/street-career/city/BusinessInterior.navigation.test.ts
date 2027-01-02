// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { URL as FileURL } from 'node:url';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as T from 'three';
import { humanoidBones } from '../humanoidRig.mjs';
import { humanoidPalmPoint } from '../humanoidHands.mjs';
import { BusinessInterior } from './BusinessInterior';
import { furnish, trades, tradeWelcome } from './businessFittings';
import { shopReference } from './localShop';
import { BusinessRoom } from './BusinessRoom';
import { businessKind } from '../../../tirana-street-life/businessDoor.mjs';
import type { BusinessDoor, BusinessKind } from '../../../tirana-street-life/businessDoor.mjs';

const door = (kind: BusinessKind): BusinessDoor => ({
  kind,
  id: kind === 'bakery' ? 'user-byrektore-unit2' : 'front-' + kind,
  trade: kind,
  name: '',
  street: '',
  x: 0,
  z: 0,
  nx: 0,
  nz: 1
});
const render = vi.fn();
const size = new T.Vector2(390, 844);
const renderer = {
  render,
  getDrawingBufferSize: (dest: T.Vector2) => dest.copy(size)
} as unknown as T.WebGLRenderer;
const late: NonNullable<Parameters<T.TextureLoader['load']>[1]>[] = [];
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(T.TextureLoader.prototype, 'load').mockImplementation((_, onLoad) => {
    if (onLoad) late.push(onLoad);
    return new T.Texture(document.createElement('img'));
  });
});
afterEach(() => {
  late.length = 0;
  vi.restoreAllMocks();
  render.mockClear();
});

it('retains a clear aisle for every trade without waiting for an actor, font or textures', () => {
  for (const kind of Object.keys(trades) as BusinessKind[]) {
    const room = new BusinessInterior(door(kind), 0.8, () => undefined, vi.fn());
    const batches: T.InstancedMesh[] = [];
    room.scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) batches.push(o);
    });
    expect(batches.length).toBeLessThanOrEqual(10);
    let triangles = 0;
    for (const batch of batches) {
      triangles += (batch.count * batch.geometry.index!.count) / 3;
      batch.computeBoundingBox();
      expect(Number.isFinite(batch.boundingBox!.max.y)).toBe(true);
    }
    expect(triangles, kind).toBeLessThan(28000);
    room.walk(0, 1);
    for (let i = 0; i < 75; i++) room.draw(renderer, 1 / 30, false);
    expect(room.camera.position.z, kind).toBeLessThan(-0.9);
    expect(room.camera.position.z, kind).toBeGreaterThan(-1);
    room.walk(0, -1);
    for (let i = 0; i < 90; i++) room.draw(renderer, 1 / 30, false);
    expect(room.camera.position.z).toBeGreaterThan(2.88);
    expect(room.camera.position.z).toBeLessThan(3);
    room.dispose();
    expect(room.scene.children).toHaveLength(0);
  }
});

it('slides along table footprints, clamps long frames and releases input on blur', () => {
  const room = new BusinessInterior(door('cafe'), 0, () => undefined, vi.fn());
  room.look(0.115 / 0.006, 0);
  room.key('w', true);
  room.draw(renderer, 4, true);
  expect(room.camera.position.z).toBeGreaterThan(2.3);
  for (let i = 0; i < 33; i++) room.draw(renderer, 1 / 30, true);
  room.key('w', false);
  room.walk(1, 0);
  for (let i = 0; i < 48; i++) room.draw(renderer, 1 / 30, true);
  expect(room.camera.position.x).toBeGreaterThan(1);
  expect(room.camera.position.x).toBeLessThan(1.2);
  render.mockClear();
  room.draw(renderer, 1 / 30, true);
  expect(render).not.toHaveBeenCalled(); // Held against the table, no camera displacement.
  room.stop();
  const p = room.camera.position.clone();
  room.look(30, 0);
  room.draw(renderer, 0.04, true);
  expect(room.camera.position.equals(p)).toBe(true);
  expect(room.camera.rotation.y).toBeLessThan(0);
  room.dispose();
});

it('skips unchanged draws and cleans up instance buffers and late texture responses once', () => {
  const room = new BusinessInterior(door('bakery'), 0, () => undefined, vi.fn());
  room.draw(renderer, 0.04, true);
  room.draw(renderer, 0.04, true);
  expect(render).toHaveBeenCalledTimes(1);
  size.set(360, 800);
  room.draw(renderer, 0.04, true);
  expect(room.camera.aspect).toBeCloseTo(0.45);
  expect(render).toHaveBeenCalledTimes(2);
  const batch = room.scene.getObjectByName('shop-wood') as T.InstancedMesh;
  const release = vi.spyOn(batch, 'dispose');
  const loaded = new T.Texture(document.createElement('img')),
    delayed = new T.Texture(document.createElement('img'));
  const a = vi.spyOn(loaded, 'dispose'),
    b = vi.spyOn(delayed, 'dispose');
  late[0](loaded);
  room.draw(renderer, 0.04, true);
  expect(render).toHaveBeenCalledTimes(3);
  room.dispose();
  room.dispose();
  late[1](delayed);
  room.draw(renderer, 0.04, true);
  expect(render).toHaveBeenCalledTimes(3);
  expect(a).toHaveBeenCalledTimes(1);
  expect(b).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
});

it.each([
  ['clinic', 'optician', 'Optikë'],
  ['office', 'travel_agency', 'Agjenci udhëtimi'],
  ['office', 'office_travel_agent', 'Agjenci udhëtimi'],
  ['tech', 'mobile_phone', 'Telefoni'],
  ['tech', 'telecommunication', 'Telefoni']
] as const)('fits extra counter details for %s / %s on the same footprint', (kind, trade, title) => {
  const site = { ...door(kind), trade };
  expect(tradeWelcome(site)[0]).toBe(title);
  function stats(s: BusinessDoor) {
    const room = new BusinessInterior(s, 0.5, () => undefined, vi.fn());
    let boxes = 0,
      tris = 0,
      calls = 0;
    room.scene.traverse((o) => {
      if (o instanceof T.InstancedMesh) {
        if (o.name === 'shop-box') boxes = o.count;
        tris += (o.count * o.geometry.index!.count) / 3;
        calls++;
      }
    });
    room.walk(0, 1);
    for (let j = 0; j < 45; j++) room.draw(renderer, 0.08, true);
    const z = room.camera.position.z;
    room.dispose();
    return { boxes, tris, calls, z };
  }
  const a = stats(door(kind)),
    b = stats(site);
  expect(b.boxes).toBeGreaterThan(a.boxes);
  expect(b.tris).toBeLessThan(28000);
  expect(b.calls).toBeLessThanOrEqual(10);
  expect(b.z).toBe(a.z);
});

// Exercise the real trade -> room mapping. A tag can replace a complete
// furniture aisle, so an increase in box count is not a reliable signal.
function mapped(trade: string): BusinessDoor {
  const kind = businessKind({ id: 'site', kind: trade, buildingId: 'host', x: 0, z: 0, yaw: 0 });
  if (!kind) throw new Error('Unmapped trade ' + trade);
  return { ...door(kind), id: 'site', trade };
}

function layout(trade: string) {
  const room = new BusinessRoom(32, vi.fn());
  try {
    furnish(room, mapped(trade), 0.5);
    const batches = room.group.children.filter(
      (item): item is T.InstancedMesh => item instanceof T.InstancedMesh
    );
    const triangles = batches.reduce((n, batch) => n + (batch.count * batch.geometry.index!.count) / 3, 0);
    expect(batches.length, trade).toBeLessThanOrEqual(10);
    expect(triangles, trade).toBeLessThan(28000);
    for (const x of [-1.1, 0, 1.1]) {
      for (let i = 0; i <= 19; i++) expect(room.clear(x, 2.85 - i * 0.2), trade).toBe(true);
    }
    return Object.fromEntries(batches.map((batch) => [batch.name, batch.count]));
  } finally {
    room.dispose();
  }
}

it.each([
  ['supermarket', 'variety_store', 'Supermarket'],
  ['restaurant', 'fast_food', 'Restorant'],
  ['pastry', 'bakery', 'Pastiçeri'],
  ['seafood', 'butcher', 'Peshk'],
  ['cheese', 'deli', 'Bulmet'],
  ['laundry', 'clothes', 'Lavanderi'],
  ['dry_cleaning', 'laundry', 'Pastrim kimik'],
  ['beauty', 'perfumery', 'Sallon bukurie'],
  ['dentist', 'clinic', 'Klinikë dentare'],
  ['fitness_centre', 'sports', 'Palestër'],
  ['post_office', 'bureau_de_change', 'Dërgesa'],
  ['office_estate_agent', 'office_company', 'Pasuri të paluajtshme'],
  ['computer', 'video_games', 'Kompjuterë'],
  ['camera', 'electronics', 'Aparate fotografike'],
  ['stationery', 'copyshop', 'Kancelari'],
  ['lighting', 'hardware', 'Ndriçim'],
  ['paint', 'appliance', 'Bojëra'],
  ['art', 'gift', 'Art'],
  ['bed', 'houseware', 'Dyshekë'],
  ['watches', 'jewelry', 'Ora dore'],
  ['tailor', 'fashion_accessories', 'Rrobaqepësi']
])('distinguishes %s from %s inside one broad room category', (trade, other, title) => {
  expect(mapped(trade).kind).toBe(mapped(other).kind);
  expect(tradeWelcome(mapped(trade))[0]).toBe(title);
  expect(layout(trade)).not.toEqual(layout(other));
});

it('blocks the replacement furniture itself and leaves the foreground clear', () => {
  for (const [trade, x, z] of [
    ['laundry', -1.74, 0.69],
    ['dentist', -1.77, 1.38],
    ['fitness_centre', 1.78, 0.8]
  ] as const) {
    const room = new BusinessRoom(7, vi.fn());
    furnish(room, mapped(trade), 0);
    expect(room.clear(x, z), trade).toBe(false);
    expect(room.clear(0, z), trade).toBe(true);
    room.dispose();
  }
});

it('does not infer a trade from a storefront name', () => {
  const anonymous = { ...door('office'), trade: 'office_unknown', name: 'Optician' };
  expect(tradeWelcome(anonymous)).toEqual(trades.office);
});

it('keeps brand references scoped to the trade and site they describe', () => {
  const cafe = { ...mapped('cafe'), name: 'Mon Chéri' };
  expect(shopReference(cafe)).toBe('mon');
  expect(shopReference({ ...mapped('clothes'), name: 'Mon Cheri' })).toBeUndefined();
  expect(shopReference({ ...mapped('office_company'), name: 'One' })).toBeUndefined();
  const branch = { ...cafe, name: 'Harli', id: 'node/10101347122' };
  expect(shopReference(branch)).toBe('harli');
  expect(shopReference({ ...branch, id: 'node/4602176085' })).toBeUndefined();
  expect(shopReference({ ...branch, id: 'node/4602176085', name: 'Harli Kafe' })).toBe('harli20');
});

it.each([
  ['travel_agency', 'Choose Balkans', 'commercial-frontage/node/11180620474', 'Theth'],
  ['mobile_phone', 'One', 'way/1174006990', 'SIM'],
  ['electronics', 'Neptun', 'commercial-frontage/node/6841201390', 'lagështisë']
])(
  'puts the %s service next to the attendant in portrait and keeps the counter reachable',
  async (tag, name, id, text) => {
    const visit = { ...mapped(tag), id, name };
    expect(tradeWelcome(visit)[1]).toContain(text);
    const panel = vi.spyOn(BusinessRoom.prototype, 'panel');
    const near = vi.fn();
    const actor = readFileSync(
      new FileURL('../../../../../public/assets/tirana-streets/population/citizen-0.glb', import.meta.url)
    );
    const loader = new GLTFLoader().register(() => ({
      name: 'stub-image',
      loadTexture: async () => new T.Texture()
    }));
    const model = (await loader.parseAsync(Uint8Array.from(actor).buffer, '')).scene;
    const interior = new BusinessInterior(visit, 0, () => model, near);
    try {
      interior.draw(renderer, 1 / 30, false);
      const camera = interior.camera;
      camera.updateMatrixWorld();
      const center = new T.Vector3(0, 1.5, -2.28).project(camera);
      expect(Math.abs(center.x)).toBeLessThan(0.05);
      if (tag !== 'electronics') {
        const item = panel.mock.calls.find(([, y]) => y < 1.5);
        expect(item).toBeDefined();
        const [x, y, z, w] = item!;
        for (const edge of [x - w / 2, x + w / 2]) {
          const screen = new T.Vector3(edge, y, z).project(camera);
          expect(Math.abs(screen.x)).toBeLessThan(0.9);
          expect(Math.abs(screen.y)).toBeLessThan(0.9);
        }
      }
      interior.walk(0, 1);
      for (let i = 0; i < 72; i++) interior.draw(renderer, 1 / 30, false);
      expect(near).toHaveBeenCalledWith(true);
      expect(camera.position.z).toBeLessThan(-0.9);
    } finally {
      interior.dispose();
    }
  }
);

async function loadShopActor() {
  const actor = readFileSync(
    new FileURL('../../../../../public/assets/tirana-streets/population/citizen-0.glb', import.meta.url)
  );
  const loader = new GLTFLoader().register(() => ({
    name: 'stub-image',
    loadTexture: async () => new T.Texture()
  }));
  return (await loader.parseAsync(Uint8Array.from(actor).buffer, '')).scene;
}

it('keeps an unseen shopper browsing without redrawing the room, then draws the shopper alone', async () => {
  const model = await loadShopActor();
  const room = new BusinessInterior({ ...door('tech'), id: 'site' }, 0, () => model, vi.fn());
  const draw = (frames = 1) => {
    for (let i = 0; i < frames; i++) room.draw(renderer, 1 / 60, false);
  };
  try {
    draw();
    const shopper = room.scene.getObjectByName('Browsing customer')!;
    expect(shopper.visible).toBe(true);
    const head = humanoidBones(shopper).get('head')!;
    const pose = head.quaternion.clone();
    room.look(Math.PI / 0.006, 0);
    draw();
    render.mockClear();
    draw(60);
    expect(render).not.toHaveBeenCalled();
    expect(head.quaternion.angleTo(pose)).toBeGreaterThan(0.001);
    room.invalidate();
    draw();
    expect(render).toHaveBeenCalledTimes(1);
    // The left shelf is visible, but the clerk behind the counter is not.
    room.look((room.camera.rotation.y - 1.02) / 0.006, 0);
    draw();
    render.mockClear();
    draw(60);
    expect(render).toHaveBeenCalledTimes(10);
  } finally {
    room.dispose();
  }
});

it('runs offset wash cycles on shared rigs, swaps in the street car and frees only local resources', async () => {
  const model = await loadShopActor();
  const vehicle = new T.Group();
  const paint = new T.MeshStandardMaterial({ name: 'Car_Paint', color: 0x336699 });
  const shell = new T.Mesh(new T.BoxGeometry(1.8, 1.45, 4), paint);
  vehicle.add(shell);
  const releasePaint = vi.spyOn(paint, 'dispose'),
    releaseBody = vi.spyOn(shell.geometry, 'dispose');
  let ready = false;
  const near = vi.fn();
  const visit = new BusinessInterior(
    mapped('car_wash'),
    0,
    () => (ready ? model : undefined),
    near,
    () => (ready ? vehicle : undefined)
  );
  visit.draw(renderer, 1 / 30, false);
  expect(visit.scene.getObjectByName('Pressure spray')!.visible).toBe(false);
  ready = true;
  for (let i = 0; i < 10; i++) visit.draw(renderer, 1 / 30, false);
  const jets = visit.scene.getObjectsByProperty('name', 'Pressure spray') as T.InstancedMesh<
    T.BufferGeometry,
    T.MeshBasicMaterial
  >[];
  const cars = visit.scene.getObjectsByProperty('name', 'Wash vehicle');
  expect(cars).toHaveLength(2);
  const clone = cars[0].children[0] as T.Mesh;
  expect(clone.material).not.toBe(paint);
  expect(clone.geometry).toBe(shell.geometry);
  const film = vi.spyOn(clone.material as T.Material, 'dispose');
  expect(jets).toHaveLength(2);
  expect(jets.every((jet) => jet.visible)).toBe(true);
  const first = jets[0].material.color.getHex();
  expect(first).not.toBe(jets[1].material.color.getHex());
  const matrix = new T.Matrix4();
  jets[0].getMatrixAt(0, matrix);
  for (let i = 0; i < 120; i++) visit.draw(renderer, 1 / 30, false);
  const next = new T.Matrix4();
  jets[0].getMatrixAt(0, next);
  expect(next.elements.every(Number.isFinite)).toBe(true);
  expect(matrix.equals(next)).toBe(false);
  expect(first).not.toBe(jets[0].material.color.getHex());
  visit.draw(renderer, 1 / 30, true);
  render.mockClear();
  for (let i = 0; i < 15; i++) visit.draw(renderer, 1 / 30, true);
  expect(render).not.toHaveBeenCalled();
  visit.walk(0, 1);
  for (let i = 0; i < 42; i++) visit.draw(renderer, 1 / 30, true);
  expect(near).toHaveBeenCalledWith(true);
  const release = vi.spyOn(jets[0], 'dispose');
  visit.dispose();
  visit.dispose();
  expect(visit.scene.children).toHaveLength(0);
  expect(film).toHaveBeenCalledTimes(1);
  expect(release).toHaveBeenCalledTimes(1);
  expect(releaseBody).not.toHaveBeenCalled();
  expect(releasePaint).not.toHaveBeenCalled();
  expect(paint.color.getHex()).toBe(0x336699);
});

it('keeps a clear approach to both lobbies and blocks their distinct luggage furniture', () => {
  expect(layout('hostel')).not.toEqual(layout('guest_house'));
  for (const trade of ['hostel', 'guest_house']) {
    const room = new BusinessRoom(32, vi.fn());
    furnish(room, mapped(trade), 0.55);
    expect(room.clear(-2.1, 0.6)).toBe(false); // sofa
    expect(room.clear(2.05, -0.22)).toBe(false); // locker or suitcase
    expect(room.clear(1.54, 0.6)).toBe(trade !== 'hostel'); // hostel bench
    room.dispose();
  }
});

it.each(['guest_house', 'hostel'])(
  'keeps the %s clerk in contact with the stamp and register',
  async (trade) => {
    const actor = readFileSync(
      new FileURL(
        '../../../../../public/assets/tirana-streets/population/citizen-' +
          Number(trade === 'hostel') +
          '.glb',
        import.meta.url
      )
    );
    const loader = new GLTFLoader().register(() => ({
      name: 'stub-image',
      loadTexture: async () => new T.Texture()
    }));
    const model = (await loader.parseAsync(Uint8Array.from(actor).buffer, '')).scene;
    const near = vi.fn();
    const visit = new BusinessInterior(mapped(trade), 0, () => model, near);
    const stamp = visit.scene.getObjectByName('Register stamp') as T.Mesh;
    const release = vi.spyOn(stamp.geometry, 'dispose');
    expect(stamp.visible).toBe(false);
    visit.walk(0, 1);
    for (let i = 0; i < 15; i++) visit.draw(renderer, 1 / 24, false);
    expect(stamp.visible).toBe(true);
    const bones = humanoidBones(visit.scene);
    const ink = stamp.position.clone();
    const foot = bones.get('rightfoot')!.getWorldPosition(new T.Vector3());
    const head = bones.get('head')!.quaternion.clone();
    let error = 0;
    for (let i = 15; i < 60; i++) {
      visit.draw(renderer, 1 / 24, false);
      const handle = stamp.position.clone().add(new T.Vector3(-0.033, 0.086, 0));
      error = Math.max(error, humanoidPalmPoint(bones, 'right').distanceTo(handle));
    }
    expect(error).toBeLessThan(0.018);
    expect(stamp.position.x - ink.x).toBeGreaterThan(0.2);
    expect(stamp.position.y).toBeCloseTo(ink.y, 4);
    expect(humanoidPalmPoint(bones, 'left').y).toBeCloseTo(ink.y + 0.032, 3);
    expect(near).toHaveBeenCalledWith(true);
    visit.stop();
    for (let i = 0; i < 32; i++) visit.draw(renderer, 1 / 24, false);
    expect(bones.get('head')!.quaternion.angleTo(head)).toBeGreaterThan(0.4);
    expect(foot.distanceTo(bones.get('rightfoot')!.getWorldPosition(new T.Vector3()))).toBeLessThan(0.001);
    visit.draw(renderer, 1 / 24, true);
    render.mockClear();
    for (let i = 0; i < 24; i++) visit.draw(renderer, 1 / 24, true);
    expect(render).not.toHaveBeenCalled();
    visit.dispose();
    visit.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  }
);

it('distinguishes the two repair rooms from a tyre shop and keeps their aisles clear', () => {
  const garage = layout('car_repair');
  const bike = layout('motorcycle_repair');
  expect(garage['shop-ring']).toBeGreaterThan(bike['shop-ring']);
  expect(garage).not.toEqual(layout('tyres'));
  expect(tradeWelcome(mapped('car_repair'))[0]).toBe('Autoservis');
  expect(tradeWelcome(mapped('motorcycle_repair'))[0]).toBe('Servis motorësh');
  for (const trade of ['car_repair', 'motorcycle_repair']) {
    const room = new BusinessRoom(32, vi.fn());
    furnish(room, mapped(trade), 0.6);
    expect(room.clear(-2, 1.3)).toBe(false);
    expect(room.clear(2, -0.1)).toBe(false);
    room.dispose();
  }
});

it.each(['car_repair', 'motorcycle_repair'])(
  'holds the %s ratchet through a sweep, pauses and looks up without losing contact',
  async (trade) => {
    const actor = readFileSync(
      new FileURL(
        '../../../../../public/assets/tirana-streets/population/citizen-' +
          Number(trade === 'car_repair') +
          '.glb',
        import.meta.url
      )
    );
    const loader = new GLTFLoader().register(() => ({
      name: 'stub-image',
      loadTexture: async () => new T.Texture()
    }));
    const model = (await loader.parseAsync(Uint8Array.from(actor).buffer, '')).scene;
    let ready = false;
    const near = vi.fn();
    const visit = new BusinessInterior(mapped(trade), 0.55, () => (ready ? model : undefined), near);
    const jacket = (root: T.Object3D) => {
      let coat: T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined;
      root.traverse((item) => {
        if (item instanceof T.SkinnedMesh && item.material.name.includes('Outfit_Top')) coat = item;
      });
      return coat!;
    };
    const source = jacket(model);
    const initial = source.material.color.clone();
    const tool = visit.scene.getObjectByName('Bench ratchet') as T.Mesh;
    const release = vi.spyOn(tool.geometry, 'dispose');
    visit.draw(renderer, 1 / 24, false);
    expect(tool.visible).toBe(false);
    ready = true;
    visit.walk(0, 1);
    for (let i = 0; i < 12; i++) visit.draw(renderer, 1 / 24, false);
    expect(tool.visible).toBe(true);
    const shirt = jacket(visit.scene);
    expect(shirt.material).not.toBe(source.material);
    expect(source.material.color.equals(initial)).toBe(true);
    expect(shirt.material.color.equals(initial)).toBe(false);
    expect(source.geometry.index!.count).toBe(10257);
    expect(shirt.geometry.index!.count).toBe(8511);
    const releaseCoat = vi.spyOn(shirt.geometry, 'dispose');
    const releaseShirt = vi.spyOn(shirt.material, 'dispose');
    const bones = humanoidBones(visit.scene);
    const head = bones.get('head')!.quaternion.clone();
    const pivot = tool.position.clone();
    const left = humanoidPalmPoint(bones, 'left');
    let min = Infinity,
      max = -Infinity,
      contactError = 0,
      glance = 0;
    for (let i = 0; i < 120; i++) {
      visit.draw(renderer, 1 / 24, false);
      const point = tool.localToWorld(new T.Vector3(-0.221, 0.035, 0));
      min = Math.min(min, point.z);
      max = Math.max(max, point.z);
      contactError = Math.max(contactError, humanoidPalmPoint(bones, 'right').distanceTo(point));
      glance = Math.max(glance, bones.get('head')!.quaternion.angleTo(head));
      expect(tool.position.equals(pivot)).toBe(true);
      expect(humanoidPalmPoint(bones, 'left').distanceTo(left)).toBeLessThan(0.001);
    }
    expect(contactError).toBeLessThan(0.002);
    expect(left.distanceTo(new T.Vector3(0.14, 1.05, -1.757))).toBeLessThan(0.002);
    expect(max - min).toBeGreaterThan(0.14);
    expect(glance).toBeGreaterThan(0.4);
    expect(near).toHaveBeenCalledWith(true);
    visit.stop();
    visit.draw(renderer, 1 / 24, true);
    render.mockClear();
    for (let i = 0; i < 10; i++) visit.draw(renderer, 1 / 24, true);
    expect(render).not.toHaveBeenCalled();
    visit.dispose();
    visit.dispose();
    expect(releaseShirt).toHaveBeenCalledTimes(1);
    expect(releaseCoat).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);
  }
);
