import * as T from 'three';
import {expect,test,vi} from 'vitest';
import {TaxiRankLayer} from './TaxiRankLayer';
import {TAXI_RANKS} from './taxiRankData.mjs';
import {taxiBay,taxiPole} from './taxiGeometry';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import {TRACKS,makeTrack} from '../kartroyale/simulation.mjs';

test('taxi vehicle and pole are original finite colour geometry inside the reserved rectangles',()=>{
  for(const [g,x,z,cap] of [[taxiPole(),.435,.1,420],[taxiBay(),2.68,1.16,6000]] as const){
    const positions=g.getAttribute('position');
    expect(positions.count).toBeLessThanOrEqual(cap*3);
    expect(g.getAttribute('normal').count).toBe(positions.count);
    expect(g.getAttribute('color').count).toBe(positions.count);
    expect(positions.array.every(Number.isFinite)).toBe(true);
    expect(Math.max(Math.abs(g.boundingBox!.min.x),g.boundingBox!.max.x)).toBeLessThan(x);
    expect(Math.max(Math.abs(g.boundingBox!.min.z),g.boundingBox!.max.z)).toBeLessThan(z);
    g.dispose();
  }
});

test('stand, marked sedan, shadows, repeated views and retirement use two lazy batches',()=>{
  const layer=new TaxiRankLayer(), rank=TAXI_RANKS.find(s=>s.street==='Rruga Çamëria')!;
  layer.update({x:4700,z:2600});
  expect(layer.group.children).toHaveLength(0);
  layer.update(rank);
  expect(layer.group.children).toHaveLength(2);
  const [poles,cars]=layer.group.children as T.InstancedMesh[];
  const m=new T.Matrix4();
  cars.getMatrixAt(0,m);
  expect(m.elements[12]).toBeCloseTo(rank.bay![0],3);
  expect(m.elements[14]).toBeCloseTo(rank.bay![1],3);
  expect(cars.castShadow).toBe(true);
  const version=cars.instanceMatrix.version;
  layer.update(rank);
  expect(cars.instanceMatrix.version).toBe(version);
  for(const battery of [true,false])for(const s of TAXI_RANKS){
    layer.update(s,battery);
    expect(poles.count).toBeLessThanOrEqual(battery?6:12);
    expect(cars.count).toBeLessThanOrEqual(battery?1:3);
    expect(cars.castShadow).toBe(!battery);
  }
  const release=vi.fn();
  for(const m of [poles,cars])m.geometry.addEventListener('dispose',release);
  expect(cars.material).toBe(poles.material);
  (cars.material as T.Material).addEventListener('dispose',release);
  layer.retire();layer.update(rank);expect(layer.group.visible).toBe(false);
  layer.dispose();expect(release).toHaveBeenCalledTimes(3);
});

test('on every active Racing track the sign and wider parked footprint can be excluded independently',()=>{
  for(const track of TRACKS){
    const blocked=ribbonExclusion(makeTrack(track.id));
    const layer=new TaxiRankLayer(blocked);
    const permitted=TAXI_RANKS.filter(p=>!blocked(p.x,p.z,.46));
    expect(layer.group.userData.ranks).toBe(permitted.length);
    expect(layer.group.userData.bays).toBe(permitted.filter(p=>p.bay&&!blocked(p.bay[0],p.bay[1],2.94)).length);
    layer.dispose();
  }
  const signsOnly=new TaxiRankLayer((_x,_z,r)=>r>1);
  signsOnly.update(TAXI_RANKS.find(s=>s.bay)!);
  expect(signsOnly.group.children.map(m=>m.name)).toEqual(['Taxi stands']);
  signsOnly.dispose();
},30000);
