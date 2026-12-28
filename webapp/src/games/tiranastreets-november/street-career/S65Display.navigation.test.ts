// @vitest-environment node
import {afterEach, expect, test, vi} from 'vitest';
import * as T from 'three';
import {load} from '../../../../scripts/vehicle-wheels/loadAsset.mjs';
import {DriverInterior} from '../DriverInterior';
import {mountS65Display, S65Trip} from './S65Display';

// The parked vehicle is inspected on flat ground, independent of city data.
vi.mock('../shared/trafficSimulation.mjs', () => ({}));
vi.mock('../../tirana-east/terrainCore.mjs', () => ({groundHeight:() => 0}));

const benz = {id:'collection-benz', collectionVehicle:'benz', model:'sedan', x:0, z:0, heading:0, speed:10};
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

test('trip counts actual motion and active time, rebases after jumps and resets on exit', () => {
  const trip = new S65Trip(), car = {...benz};
  trip.step(car, 1/60);
  for (let i=0; i<60; ++i) {
    car.z -= .25;
    trip.step(car, 1/60);
  }
  expect(trip.snapshot()).toEqual({metres:15,seconds:1,average:54});
  car.z = 420;
  trip.step(car, 1/60);
  trip.step(car, 0);
  trip.step(car, 60);
  expect(trip.snapshot()).toEqual({metres:15,seconds:1,average:54});
  for (let i=0; i<60; ++i) trip.step(car, 1/60);
  expect(trip.snapshot()).toEqual({metres:15,seconds:2,average:27});
  trip.step(undefined, 1/60);
  trip.step(car, 1/60);
  expect(trip.snapshot()).toEqual({metres:0,seconds:0,average:0});
  const other = {...car, collectionVehicle:'bmw'};
  trip.step(other, 1/60);
  other.x++;
  trip.step(other, 1/60);
  expect(trip.snapshot().metres).toBe(0);
});

test('real W221 cabin has one visible LCD, bounded uploads, live directions and clean teardown', async () => {
  const source = await load(new URL('../../../../public/assets/tirana-streets/vehicle-collection/benz.glb',import.meta.url));
  const original = source.getObjectByName('Object_19') as T.Mesh;
  const shared = original.material as T.Material;
  const freeMaterial = vi.spyOn(shared,'dispose'), freeGeometry = vi.spyOn(original.geometry,'dispose');
  const ctx = {
    fillStyle:'', fillText:vi.fn(), fillRect:vi.fn(), lineTo:vi.fn(), moveTo:vi.fn(), beginPath:vi.fn(),
    stroke:vi.fn(), arc:vi.fn(), save:vi.fn(), translate:vi.fn(), rotate:vi.fn(),
    closePath:vi.fn(), fill:vi.fn(), restore:vi.fn()
  };
  const createElement = vi.fn(() => ({getContext:() => ctx}));
  vi.stubGlobal('document',{createElement});
  const cabin = new DriverInterior(), flat = () => 0;
  cabin.update(benz, flat, source);
  expect((cabin.group.getObjectByName('Cabin:Object_19') as T.Mesh).material).toBe(shared);
  cabin.update(undefined);
  const state = {
    player:{...benz}, route:[{x:0,z:0},{x:0,z:-50},{x:50,z:-50}],
    destination:{name:'Tirana',x:50,z:-50}, night:0,
    radio:{station:'top-albania',enabled:false,status:'off' as const,volume:.45},
    trip:{metres:200,seconds:20,average:36}
  };
  const read = vi.fn(() => state);
  cabin.mountS65Display = group => mountS65Display(group,read);
  cabin.update({...benz,collectionVehicle:'bmw'},flat,source);
  cabin.update(benz,flat);
  expect(createElement).not.toHaveBeenCalled();
  cabin.update(benz, flat, source);
  cabin.group.updateMatrixWorld(true);
  const panel = cabin.group.getObjectByName('Cabin:Object_19') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
  const twin = cabin.group.getObjectByName('Cabin:Object_23')!;
  const eye = cabin.group.position, aim = new T.Vector3(.4265,-.2211,-.6872).normalize();
  const hit = new T.Raycaster(eye, aim).intersectObjects(cabin.group.children,true).find(h => h.object.visible);
  expect(hit?.object).toBe(panel);
  expect(hit?.uv?.x).toBeCloseTo(.5,1);
  expect(hit?.uv?.y).toBeCloseTo(.5,1);
  expect(twin.visible).toBe(false);
  expect(panel.geometry).toBe(original.geometry);
  expect(original.material).toBe(shared);
  expect(read).not.toHaveBeenCalled();
  const screen = panel.material, map = screen.map!;
  const draw = () => (screen.onBeforeRender as () => void)();
  expect(map).toBeInstanceOf(T.CanvasTexture);
  expect([map.image.width, map.image.height]).toEqual([384,240]);
  const now = vi.spyOn(performance,'now').mockReturnValue(0);
  const labels = () => ctx.fillText.mock.calls.map(([value])=>value);
  draw();
  expect(labels()).toEqual(expect.arrayContaining(['Turn right','50 m','Tirana','Top Albania Radio','Off','45%','36','200 m','00:20']));
  expect(ctx.lineTo).toHaveBeenCalled();
  const initial = map.version;
  const day = ctx.fillStyle;
  ctx.fillText.mockClear();
  state.player.z = -20;
  Object.assign(state.radio,{station:'club-fm',status:'playing',volume:.8});
  for (let t=1; t<100; ++t) { now.mockReturnValue(t); draw(); }
  expect(read).toHaveBeenCalledTimes(1);
  expect(map.version).toBe(initial);
  now.mockReturnValue(100); draw();
  expect(labels()).toEqual(expect.arrayContaining(['30 m','Club FM','LIVE','80%']));
  expect(map.version).toBe(initial+1);
  now.mockReturnValue(200); draw();
  expect(map.version).toBe(initial+1);
  state.night = 1;
  now.mockReturnValue(300); draw();
  expect(map.version).toBe(initial+2);
  expect(ctx.fillStyle).not.toBe(day);
  Object.assign(state,{route:[],destination:null});
  Object.assign(state.radio,{status:'unavailable'});
  now.mockReturnValue(400); draw();
  expect(labels()).toEqual(expect.arrayContaining(['No route','Unavailable']));
  const disposeMap = vi.spyOn(map,'dispose'), disposeMaterial = vi.spyOn(screen,'dispose');
  cabin.update(undefined);
  cabin.dispose();
  expect(disposeMap).toHaveBeenCalledTimes(1);
  expect(disposeMaterial).toHaveBeenCalledTimes(1);
  expect(freeMaterial).not.toHaveBeenCalled();
  expect(freeGeometry).not.toHaveBeenCalled();
  expect(panel.material).toBe(shared);
  expect(twin.visible).toBe(true);
}, 30000);
