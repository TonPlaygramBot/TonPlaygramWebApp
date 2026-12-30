import { afterEach, expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { createSupportFleet } from './supportFleet';
import { createVan, custodyBayFor, vanBayFor } from './parkedVan.mjs';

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
    expect.stringContaining('/albanian-forces/glb/police_van.glb'),
    expect.stringContaining('/vehicle-collection/benz.glb')
  ]);
  expect(fleet.group.children.filter(car=>car.visible)).toHaveLength(2);
  expect(fleet.group.getObjectByName('FNSH · custody')?.visible).toBe(false);
  fleet.update(state('free'),false);
  expect(fleet.group.children).toHaveLength(3);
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
  // Streamed districts do not get a damage state until first visited.
  // Crossing the boundary must preserve both the van and its camera mask.
  for (const index of [6,3,0]) {
    const bay=vanBayFor(index);
    eye.z=bay.z;
    support.update(travel,false,eye,{...street,index});
    expect(root.position.z).toBe(bay.z);
    const other=support.group.getObjectByName('FNSH · custody')!;
    const second=custodyBayFor(index);
    expect(other.position.toArray()).toEqual([second.x,0,second.z]);
    expect(other.rotation.y).toBe(second.yaw);
    const active={...travel,duel:{van:createVan(index)}};
    support.update(active,false,new THREE.Vector3(bay.x,1.5,bay.z));
    expect(root.visible).toBe(false);
    expect(other.visible).toBe(true);
    support.update(active,false,new THREE.Vector3(second.x,1.5,second.z));
    expect(root.visible).toBe(true);
    expect(other.visible).toBe(false);
    active.duel.van.custody.doorOpen=1;
    support.update(active,false,new THREE.Vector3(second.x,1.5,second.z));
    expect(other.visible).toBe(true);
    support.update(active,false,eye);
    expect(root.position.z).toBe(bay.z);
    expect(root.visible).toBe(true);
  }
  expect(parser).toHaveBeenCalledTimes(2);
  support.dispose();
  shadow.geometry.dispose();
  shadow.material.dispose();
});

test('the van reuses the imported panes and a bounded smoke pass on both sides of a street transition', async () => {
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());
  vi.mocked(loadCityAssetBytes).mockResolvedValue(new ArrayBuffer(0));
  vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(async () => {
    const glb = vehicle();
    glb.scene.children[0].name = 'Sprinter_windows';
    return glb;
  });
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
    fillRect:vi.fn(), moveTo:vi.fn(), lineTo:vi.fn(), beginPath:vi.fn(), stroke:vi.fn(), fill:vi.fn()
  } as unknown as CanvasRenderingContext2D);
  const fleet = createSupportFleet(shadow);
  const van = {cracked:true,litAt:1};
  const state = {elapsed:1.5, session:{mode:'free'}, duel:{van}};
  const transit = {x:60,y:.1,z:90,yaw:1.06,van};
  fleet.update(state,false);
  await fleet.whenIdle();
  fleet.update(state,false,undefined,transit);
  const root = fleet.group.getObjectByName('FNSH')!;
  const glass = root.getObjectByName('FNSH · frosted cracks') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  const original = root.getObjectByName('Sprinter_windows')!;
  expect(!!glass?.visible).toBe(true);
  expect(glass.geometry).not.toBe((original as THREE.Mesh).geometry);
  const center = (part: THREE.Object3D) => new THREE.Box3().setFromObject(part).getCenter(new THREE.Vector3());
  expect(center(glass).distanceTo(center(original))).toBeLessThan(.001);
  const smoke = root.getObjectsByProperty('name','FNSH · festival plume') as THREE.Mesh<THREE.PlaneGeometry,THREE.ShaderMaterial>[];
  expect(smoke).toHaveLength(3);
  expect(smoke.every(w => w.visible)).toBe(true);
  const uniforms = smoke[0].material.uniforms;
  const releaseNoise = vi.spyOn(uniforms.grain.value,'dispose');
  const releaseMap = vi.spyOn(glass.material.map!,'dispose');
  expect(uniforms.time.value).toBe(.5);
  fleet.update(state,false,undefined,{...transit,van:undefined});
  expect(glass.visible).toBe(false);
  expect(smoke.some(w => w.visible)).toBe(false);
  fleet.update(state,true);
  expect(glass.visible).toBe(true);
  expect(center(glass).distanceTo(center(original))).toBeLessThan(.001);
  const still = uniforms.time.value;
  state.elapsed += 1;
  fleet.update(state,true);
  expect(uniforms.time.value).toBe(still);
  expect(smoke.every(w => w.visible)).toBe(true);
  state.elapsed += 10;
  fleet.update(state,false,root.position.clone().add(new THREE.Vector3(1.8,1,0)));
  expect(root.visible).toBe(true);
  expect(glass.visible).toBe(true);
  expect(smoke.some(w => w.visible)).toBe(false);
  fleet.update(state,false,root.position);
  expect(root.visible).toBe(false);
  const custody=fleet.group.getObjectByName('FNSH · custody')!;
  expect(custody.getObjectByName('FNSH · frosted cracks')).toBeUndefined();
  const pair=createVan();
  pair.custody.cracked=true;
  pair.custody.litAt=state.elapsed;
  fleet.update({...state,duel:{van:pair}},false);
  expect(glass.visible).toBe(false);
  expect(smoke.some(w=>w.visible)).toBe(false);
  expect(custody.getObjectByName('FNSH · frosted cracks')?.visible).toBe(true);
  expect(custody.getObjectsByProperty('name','FNSH · festival plume').filter(w=>w.visible)).toHaveLength(3);
  fleet.dispose();
  expect(releaseNoise).toHaveBeenCalledTimes(1);
  expect(releaseMap).toHaveBeenCalledTimes(1);
  shadow.geometry.dispose();
  shadow.material.dispose();
});

test('a vehicle transfer timeout can recover on the same live scene without cloning either vehicle twice',async()=>{
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());
  const load=vi.mocked(loadCityAssetBytes).mockRejectedValueOnce(new DOMException('timeout','AbortError'))
    .mockResolvedValue(new ArrayBuffer(0));
  const parser=vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(async()=>vehicle());
  const fleet=createSupportFleet(shadow);
  fleet.update({elapsed:0,session:{mode:'free'}},false);
  await fleet.whenIdle();
  expect(load).toHaveBeenCalledTimes(3);
  expect(load.mock.calls[2]).toEqual(load.mock.calls[0]);
  expect(parser).toHaveBeenCalledTimes(2);
  expect(fleet.group.children).toHaveLength(3);
  fleet.dispose();
  shadow.geometry.dispose();
  shadow.material.dispose();
});

test.each([false,true])('vehicle retry is bounded and respects exit (disposed=%s)',async disposed=>{
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());
  const load=vi.mocked(loadCityAssetBytes).mockRejectedValue(new DOMException('timeout','AbortError'));
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  const fleet=createSupportFleet(shadow);
  fleet.update({elapsed:0,session:{mode:'free'}},false);
  if (disposed) fleet.dispose();
  await fleet.whenIdle();
  expect(load).toHaveBeenCalledTimes(disposed?2:4);
  expect(warn).toHaveBeenCalledTimes(disposed?0:2);
  expect(fleet.group.children).toHaveLength(0);
  if (!disposed) fleet.dispose();
  shadow.geometry.dispose();
  shadow.material.dispose();
});

test('Piramida only uses the spare van batch and fills missing Sprinters without more GLBs',async()=>{
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial());
  const releaseShadow=vi.spyOn(shadow.geometry,'dispose');
  const fleet=createSupportFleet(shadow);
  vi.mocked(loadCityAssetBytes).mockResolvedValue(new ArrayBuffer(0));
  vi.spyOn(GLTFLoader.prototype,'parseAsync').mockImplementation(async()=>vehicle());
  const march={session:{mode:'free',config:{pyramidStart:true}},elapsed:0,duel:{van:createVan(1)}};
  fleet.update(march,false,new THREE.Vector3());
  const reserve=fleet.group.getObjectByName('Piramida · reserve vans')!;
  const paint=reserve.children[0] as THREE.InstancedMesh;
  const release=vi.spyOn(paint,'dispose');
  expect(paint.count).toBe(8);
  expect(paint.geometry.index!.count/3).toBeLessThan(500);
  expect((reserve.children[1] as THREE.InstancedMesh).geometry.index!.count/3).toBeLessThan(1100);
  await fleet.whenIdle();
  expect(loadCityAssetBytes).toHaveBeenCalledTimes(2);
  fleet.update(march,false,new THREE.Vector3(0,2,-27));
  expect(paint.count).toBe(6);
  fleet.update({session:{mode:'free'},elapsed:1,duel:march.duel},false);
  expect(reserve.visible).toBe(false);
  fleet.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(releaseShadow).not.toHaveBeenCalled();
  shadow.geometry.dispose();
  shadow.material.dispose();
});
