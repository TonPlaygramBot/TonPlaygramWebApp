import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createTrucks, moveTrucks, previewBreakdown, previewTrucks, serviceRestSeconds, suspendTruck } from './waterCycle.mjs';
import { createWaterFleet } from './waterFleet';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function fixture() {
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillText: vi.fn(), fillRect: vi.fn(), save: vi.fn(), restore: vi.fn(), translate: vi.fn(),
    transform: vi.fn(), fill: vi.fn(), createLinearGradient: () => ({addColorStop: vi.fn()})
  } as unknown as CanvasRenderingContext2D);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI/2), new THREE.MeshBasicMaterial());
  shadow.position.set(5, .035, -17);
  shadow.rotation.y = Math.PI;
  shadow.visible = false;
  const fleet = createWaterFleet(shadow);
  const street = new THREE.Group();
  street.add(fleet.white, fleet.black, fleet.reserve);
  return {fleet, street, shadow};
}

function meshes(group: THREE.Object3D) {
  const result: THREE.Mesh[] = [];
  group.traverse(n => { if (n instanceof THREE.Mesh) result.push(n); });
  return result;
}

it('lazily adds parked units without copying the primary water systems or inheriting a gallery pose', () => {
  const {fleet, shadow} = fixture();
  const gallery = previewTrucks(1);
  previewBreakdown(gallery, 9, false);
  fleet.update(9, false, false, gallery);
  expect(fleet.reserve.children).toHaveLength(0);
  const trucks = createTrucks(0, 4);
  fleet.update(9, false, false, trucks, 0, false);
  expect(fleet.reserve.visible).toBe(false);
  fleet.update(9, false, false, trucks);
  expect(fleet.reserve.children).toHaveLength(2);
  for (const tank of trucks.filter(t => t.reserveUnit)) {
    const root = fleet.reserve.getObjectByName(tank.id)!;
    const parked = meshes(root);
    const primary = meshes(fleet[tank.model]);
    const primaryBody = primary.find(m => m.material instanceof THREE.MeshStandardMaterial)!;
    expect(parked.some(m => m.geometry === primaryBody.geometry)).toBe(true);
    expect(parked.every(m => !(m.geometry instanceof THREE.InstancedBufferGeometry))).toBe(true);
    expect(root.getObjectByName('Street · wet paving')).toBeUndefined();
    expect(root.position.toArray()).toEqual([tank.x, 0, tank.z]);
    expect(root.rotation.y).toBe(tank.yaw);
    expect(parked.filter(m => m.position.y === .465)).toHaveLength(tank.model === 'white' ? 3 : 2);
    const shade = parked.find(m => m.geometry === shadow.geometry)!;
    expect(shade.visible).toBe(true);
    expect(shade.position.toArray()).toEqual([0, .035, 0]);
    expect(shade.rotation.y).toBe(0);
    // Transparent light halos extend below the vehicle. Check tyre contact
    // and cab height using only the solid, lit geometry.
    const box = new THREE.Box3();
    for (const part of parked) {
      if (part.material instanceof THREE.MeshStandardMaterial) box.expandByObject(part);
    }
    expect(box.min.y).toBeCloseTo(0, 4);
    expect(box.max.y).toBeGreaterThan(3);
  }
  const parked = [...fleet.reserve.children];
  const frame = vi.spyOn(parked[0],'updateMatrix');
  for (let i = 0; i < 60; i++) fleet.update(i/30, false, false, trucks);
  expect(frame).not.toHaveBeenCalled();
  const glow = meshes(parked[0]).find(m => m.material instanceof THREE.ShaderMaterial)!.material as THREE.ShaderMaterial;
  fleet.update(10, true, false, trucks);
  expect(glow.uniforms.pulse.value).toBe(0);
  fleet.update(12, false, true, previewTrucks(0));
  expect(fleet.reserve.visible).toBe(false);
  fleet.update(13, false, false, createTrucks(0,5).reverse());
  expect(fleet.reserve.children[0]).toBe(parked[0]);
  expect(parked[0].position.z).not.toBe(trucks[2].z);
  expect(fleet.reserve.children).toHaveLength(2);
  fleet.dispose();
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('releases shared truck geometry and unique decals once and leaves the city shadow to its owner', () => {
  const {fleet, street, shadow} = fixture();
  const trucks = createTrucks(0,0);
  fleet.update(0,false,false,trucks);
  const disposable = new Set<THREE.Material | THREE.BufferGeometry>();
  for (const m of meshes(fleet.reserve)) {
    if (m.geometry === shadow.geometry) continue;
    disposable.add(m.geometry);
    for (const material of Array.isArray(m.material) ? m.material : [m.material]) disposable.add(material);
  }
  const release = [...disposable].map(item => vi.spyOn(item, 'dispose'));
  const shade = vi.spyOn(shadow.geometry, 'dispose');
  fleet.dispose(); fleet.dispose();
  fleet.update(1,false,false,trucks);
  expect(street.children).toHaveLength(0);
  expect(fleet.reserve.children).toHaveLength(0);
  expect(shade).not.toHaveBeenCalled();
  for (const call of release) expect(call).toHaveBeenCalledTimes(1);
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('combines lasting ink and earned festival paint per vehicle in a single draw', () => {
  const {fleet, shadow} = fixture();
  const trucks = createTrucks(0, 5);
  const primary = trucks.find(t => t.model === 'white' && !t.reserveUnit)!;
  const spare = trucks.find(t => t.model === 'white' && t.reserveUnit)!;
  primary.painted = true;
  fleet.update(0, false, false, trucks);
  const stamp = fleet.white.getObjectByName('Festival · colour') as THREE.Mesh;
  const range = stamp.geometry.drawRange;
  const ink = range.count;
  expect(ink).toBeGreaterThan(0);
  expect(range.start).toBe(0);
  const parked = fleet.reserve.getObjectByName(spare.id)!;
  expect(parked.getObjectByName('Festival · colour')).toBeUndefined();
  primary.colour = 2;
  fleet.update(1, true, false, trucks);
  const festival = range.count - ink;
  expect(festival).toBeGreaterThan(0);
  primary.painted = false;
  spare.painted = true;
  fleet.update(2, true, false, trucks);
  expect(range).toEqual({ start:ink, count:festival });
  const other = parked.getObjectByName('Festival · colour') as THREE.Mesh;
  expect(other.geometry.drawRange).toEqual({ start:0, count:ink });
  fleet.update(0, false, false, createTrucks(0,5));
  expect(stamp.visible).toBe(false);
  expect(other.visible).toBe(false);
  fleet.dispose();
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('keeps three festival layers independent across identical models and clears the paint on restart', () => {
  const {fleet, shadow} = fixture();
  const trucks = createTrucks(0, 5);
  const painted = (root: THREE.Object3D) => root.getObjectByName('Festival · colour') as THREE.Mesh | undefined;
  const primary = trucks.find(t => t.model === 'white' && !t.reserveUnit)!;
  const spare = trucks.find(t => t.model === 'white' && t.reserveUnit)!;
  const other = trucks.find(t => t.model === 'black' && t.reserveUnit)!;
  expect(trucks.every(t => t.colour === 0)).toBe(true);
  primary.colour = 1;
  fleet.update(0, true, false, [primary]);
  const mark = painted(fleet.white)!;
  const first = mark.geometry.drawRange.count;
  expect(first).toBeGreaterThan(0);
  fleet.update(1, true, false, trucks);
  const white = fleet.reserve.getObjectByName(spare.id)!;
  const black = fleet.reserve.getObjectByName(other.id)!;
  expect(painted(white)).toBeUndefined();
  primary.colour = 3;
  spare.colour = 2;
  other.colour = 1;
  fleet.update(2, true, false, trucks.reverse());
  expect(painted(fleet.white)).toBe(mark);
  expect(mark.geometry.drawRange.count).toBe(first * 3);
  expect(painted(white)!.geometry.drawRange.count).toBe(first * 2);
  expect(painted(black)!.geometry.drawRange.count).toBe(first);
  expect(painted(fleet.black)).toBeUndefined();
  expect(trucks.every(t => t.state === 'parked' && t.water === 1)).toBe(true);
  const drop = vi.spyOn(painted(white)!.geometry, 'dispose');
  fleet.update(0, false, true, previewTrucks(0));
  expect(mark.visible).toBe(false);
  fleet.update(0, false, false, createTrucks(0,0));
  expect(painted(white)!.visible).toBe(false);
  expect(painted(black)!.visible).toBe(false);
  fleet.dispose();
  expect(drop).toHaveBeenCalledTimes(1);
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('reuses a single condition mesh per vehicle while preserving independent lamp and paint state', () => {
  const {fleet, shadow} = fixture();
  const trucks = createTrucks(0, 4);
  const primary = trucks.find(t => t.model === 'white' && !t.reserveUnit)!;
  const twin = trucks.find(t => t.model === 'white' && t.reserveUnit)!;
  const mark = (root: THREE.Object3D) => root.getObjectByName('Free Protest · vehicle condition') as
    THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
  primary.energy = 4;
  primary.flash = .3;
  fleet.update(0, false, false, [primary]);
  const stripe = mark(fleet.white)!;
  const first = stripe.geometry.drawRange.count;
  expect(first).toBeGreaterThan(0);
  expect(stripe.material.color.r).toBeGreaterThan(1);
  expect(stripe.parent!.rotation.z).not.toBe(0);
  primary.energy = 2;
  fleet.update(1, true, false, trucks);
  const root = fleet.reserve.getObjectByName(twin.id)!;
  expect(mark(root)).toBeUndefined();
  expect(stripe.geometry.drawRange.count).toBeGreaterThan(first);
  expect(stripe.parent!.rotation.z).toBe(0);
  expect(stripe.material.color.r).toBe(1);
  const lights = meshes(root).find(piece=>piece.material instanceof THREE.ShaderMaterial)!;
  twin.energy = 0;
  twin.state = 'offline';
  fleet.update(2, false, false, trucks);
  const alt = mark(root)!;
  expect(alt.geometry.drawRange.count).toBe(alt.geometry.attributes.position.count);
  expect(lights.visible).toBe(false);
  expect(stripe).toBe(mark(fleet.white));
  expect(stripe.geometry).not.toBe(alt.geometry);
  const release = [alt.geometry, stripe.geometry, alt.material, stripe.material].map(x=>vi.spyOn(x,'dispose'));
  primary.painted = true;
  fleet.update(3, false, false, trucks);
  expect(stripe.visible).toBe(false);
  expect(fleet.white.getObjectByName('Festival · colour')?.visible).toBe(true);
  fleet.update(4, false, false, createTrucks(0,4));
  expect(alt.visible).toBe(false);
  expect(lights.visible).toBe(true);
  fleet.dispose();
  fleet.dispose();
  for (const call of release) expect(call).toHaveBeenCalledTimes(1);
  shadow.geometry.dispose(); shadow.material.dispose();
});

it('fades the remaining water splash and settles suspension before a service departure', () => {
  const {fleet, shadow} = fixture();
  const trucks = createTrucks(0, 4);
  const t = trucks.find(t => t.model === 'black' && !t.reserveUnit)!;
  const splash = meshes(fleet.black).find(m => m.material instanceof THREE.ShaderMaterial &&
    m.material.uniforms.spread && m.material.uniforms.strength)!;
  const water = splash.material as THREE.ShaderMaterial;
  const body = meshes(fleet.black).find(m => m.material instanceof THREE.MeshStandardMaterial)!.parent!;
  t.water = .49;
  t.energy = 0;
  suspendTruck(t,[]);
  moveTrucks([t],1);
  fleet.update(1, false, false, trucks);
  expect(splash.parent!.visible).toBe(true);
  expect(water.uniforms.strength.value).toBeGreaterThan(0);
  expect(water.uniforms.spread.value).toBeLessThan(.7);
  expect(body.position.y).toBeLessThan(0);
  fleet.update(1, true, false, trucks);
  expect(water.uniforms.phase.value).toBe(0);
  moveTrucks([t],serviceRestSeconds-1);
  fleet.update(serviceRestSeconds, false, false, trucks);
  expect(t.state).toBe('leaving');
  expect(t.reserve).toBe(0);
  expect(splash.parent!.visible).toBe(false);
  expect(body.position.y).toBeCloseTo(0,7);
  fleet.dispose();
  shadow.geometry.dispose(); shadow.material.dispose();
});
