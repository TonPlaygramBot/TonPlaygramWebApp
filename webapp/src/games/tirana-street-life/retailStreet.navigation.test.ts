// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {ImageLoader,InstancedMesh} from 'three';
import {StreetLifeLayer} from './StreetLifeLayer';
import {doorHours} from './shopHours';

it('updates the same doorway, window and projecting sign at closing time while the viewer stands still',()=>{
 const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(obj,key)=>key==='measureText'?()=>({width:80}):Reflect.has(obj,key)?Reflect.get(obj,key):()=>{}})) as unknown as typeof HTMLCanvasElement.prototype.getContext);
 vi.stubGlobal('Path2D',class {});
 const images=vi.spyOn(ImageLoader.prototype,'load').mockImplementation(()=>new Image());
 const layer=new StreetLifeLayer();
 try{
  const site={x:-493.371,z:-273.364}; // Bar Foster, Rruga e Durrësit
  const windows=layer.group.getObjectByName('Tirana · street window displays') as InstancedMesh;
  const enamel=layer.group.getObjectByName('Tirana · two-sided shop signs') as InstancedMesh;
  const plaques=layer.group.getObjectByName('Tirana:glass-etchings-and-opening-hours') as InstancedMesh;
  expect(doorHours.has('node/4406511693')).toBe(true);
  layer.update(0,site,true);
  expect(windows.count).toBe(0);
  const labels=layer.group.children.find(m=>m instanceof InstancedMesh&&m.geometry.hasAttribute('instanceAtlas')) as InstancedMesh;
  const power=labels.geometry.getAttribute('instanceShopPower');
  expect(power.getX(0)).toBe(1);
  const atlas=images.mock.calls.find(([url])=>url.endsWith('shop-interiors.webp'));
  expect(atlas).toBeDefined();
  atlas![1]!(new Image());
  const before=[windows,plaques,enamel].map(m=>m.geometry);
  for(const [i,hour] of [21.99,22,9.99,10].entries()){
   const open=i===0||i===3;
   layer.setRetailTime(hour);
   layer.update(i+1,site,true);
   expect(power.getX(0)).toBeCloseTo([.66912,.06,.39088,1][i],4);
   expect(windows.count).toBeGreaterThan(1);
   expect(plaques.count).toBeGreaterThan(1);
   expect(enamel.count).toBeGreaterThan(0);
   expect(windows.geometry.getAttribute('room').getY(0)>=128).toBe(!open);
   expect(enamel.geometry.getAttribute('enamel').getY(0)).toBe(Number(open));
   expect(plaques.geometry.getAttribute('letteringCell').getX(1)).toBeCloseTo(open?0:208/1536);
  }
  for(const [i,mesh] of [windows,plaques,enamel].entries())expect(mesh.geometry).toBe(before[i]);
 }finally{layer.dispose();images.mockRestore();canvas.mockRestore();vi.unstubAllGlobals();}
},60000);
