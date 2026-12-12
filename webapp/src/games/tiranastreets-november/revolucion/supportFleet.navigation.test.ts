import { afterEach, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { createSupportFleet } from './supportFleet';

vi.mock('../cityAssetBytes.mjs', () => ({ loadCityAssetBytes: vi.fn() }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

function vehicle() {
  const scene = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(5.5,2,2.2),new THREE.MeshStandardMaterial());
  scene.add(mesh);
  return {scene} as Awaited<ReturnType<GLTFLoader['parseAsync']>>;
}

test('only the Free and Sandbox sessions share parked vehicles, one beacon and borrowed shadows', async () => {
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
  const releaseShadow = vi.spyOn(shadow.geometry,'dispose');
  const parser = vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(async () => vehicle());
  const releaseWorker = vi.spyOn(DRACOLoader.prototype,'dispose');
  vi.mocked(loadCityAssetBytes).mockResolvedValue(new ArrayBuffer(0));
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    fillRect: vi.fn(), fillText: vi.fn()
  } as unknown as CanvasRenderingContext2D);
  const fleet = createSupportFleet(shadow);
  const state = (mode: string) => ({ elapsed: 0, session: { mode } });
  fleet.update({elapsed:0, session:null},false);
  fleet.update(state('police'),false);
  expect(loadCityAssetBytes).not.toHaveBeenCalled();
  fleet.update(state('free'),false);
  await fleet.whenIdle();
  fleet.update(state('sandbox'),false);
  expect(parser).toHaveBeenCalledTimes(2);
  expect(releaseWorker).toHaveBeenCalledTimes(1);
  expect(vi.mocked(loadCityAssetBytes).mock.calls.map(([url]) => url)).toEqual([
    expect.stringContaining('/albanian-forces/glb/fnsh_armored_van.glb'),
    expect.stringContaining('/vehicle-collection/benz.glb')
  ]);
  expect(fleet.group.children.length).toBe(2);
  expect(fleet.group.getObjectsByProperty('name','Operacionalja · beacon')).toHaveLength(1);
  for (const root of fleet.group.children) {
    expect(root.visible).toBe(true);
    const box = new THREE.Box3().setFromObject(root);
    expect(box.max.x < -8.7 || box.min.x > 8.7).toBe(true);
  }
  fleet.update(state('free'),true,new THREE.Vector3(0,3,-70));
  expect(fleet.group.children.every(car=>!car.visible)).toBe(true);
  fleet.update({elapsed:0,session:null},true);
  expect(fleet.group.visible).toBe(false);
  fleet.dispose();
  expect(fleet.group.children).toHaveLength(0);
  expect(releaseShadow).not.toHaveBeenCalled();
  shadow.geometry.dispose();
  shadow.material.dispose();
});

test('exit aborts both vehicle downloads and releases a late GLB before it can reach the street', async () => {
  const parser = vi.spyOn(GLTFLoader.prototype,'parseAsync');
  const loaded = vehicle();
  const dispose = vi.spyOn((loaded.scene.children[0] as THREE.Mesh).geometry,'dispose');
  let finish!: (value: typeof loaded) => void;
  parser.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;})).mockResolvedValueOnce(vehicle());
  vi.mocked(loadCityAssetBytes).mockResolvedValue(new ArrayBuffer(0));
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
  const fleet = createSupportFleet(shadow);
  fleet.update({elapsed:0,session:{mode:'sandbox'}},true);
  await Promise.resolve();
  fleet.dispose();
  finish(loaded);
  await fleet.whenIdle();
  expect(dispose).toHaveBeenCalledTimes(1);
  expect(vi.mocked(loadCityAssetBytes).mock.calls.every(([,options]) => options?.signal?.aborted)).toBe(true);
  expect(fleet.group.children).toHaveLength(0);
  shadow.geometry.dispose();
  shadow.material.dispose();
});

test('support units retain their GLBs and contact shadows across a travel frame change', async () => {
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());
  shadow.visible = false;
  shadow.rotation.y = Math.PI;
  vi.mocked(loadCityAssetBytes).mockResolvedValue(new ArrayBuffer(0));
  const parser = vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(async () => vehicle());
  const support = createSupportFleet(shadow);
  const travel = {session:{mode:'free'},elapsed:0};
  const street = {x:50, y:.04, z:71, yaw:Math.PI/2};
  const eye = new THREE.Vector3(0,2,-5);
  support.update(travel,false,eye,street);
  await support.whenIdle();
  support.update(travel,false,eye,street);
  const root = support.group.getObjectByName('FNSH')!;
  const shade = root.children.find(x=>x instanceof THREE.Mesh && x.geometry === shadow.geometry)!;
  expect(root.visible).toBe(true);
  expect(shade.visible).toBe(true);
  expect(shade.rotation.y).toBe(0);
  const world = root.getWorldPosition(new THREE.Vector3());
  expect(world.x).toBeCloseTo(street.x+root.position.z);
  expect(world.z).toBeCloseTo(street.z-root.position.x);
  expect(world.y).toBeCloseTo(street.y);
  support.update(travel,false,eye);
  expect(support.group.getObjectByName('FNSH')).toBe(root);
  expect(root.getWorldPosition(world).distanceTo(root.position)).toBeCloseTo(0);
  expect(parser).toHaveBeenCalledTimes(2);
  support.dispose();
  shadow.geometry.dispose();
  shadow.material.dispose();
});
