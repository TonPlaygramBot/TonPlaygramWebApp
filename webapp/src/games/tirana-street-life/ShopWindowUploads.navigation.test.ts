import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {ShopWindowLayer} from './ShopWindowLayer';
import {windowPlan} from './shopWindows.mjs';

const plan=windowPlan({id:'cafe',buildingId:'42',width:4,kind:'cafe'})!;
const fields=(layer:ShopWindowLayer)=>[layer.mesh.instanceMatrix,
 ...['opening','room','windowDisplay'].map(name=>layer.mesh.geometry.getAttribute(name) as T.BufferAttribute)];
const versions=(layer:ShopWindowLayer)=>fields(layer).map(field=>field.version);
const ranges=(layer:ShopWindowLayer)=>fields(layer).map(field=>field.updateRanges.map(r=>({...r})));
const clear=(layer:ShopWindowLayer)=>fields(layer).forEach(field=>field.clearUpdateRanges());

it('preserves Career window matrices and asynchronous stock/shutter updates while skipping unchanged upload prefixes',()=>{
 const request=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
 const legacy=new ShopWindowLayer(96),career=new ShopWindowLayer(96,{value:new T.Vector2()},true);
 const originalImage=Image,stockImage=new originalImage();
 const transform=new T.Matrix4().makeTranslation(3,0,4);
 vi.useFakeTimers();
 const create=vi.fn(()=>'blob:stock'),revoke=vi.fn();
 vi.stubGlobal('URL',class extends URL {static createObjectURL=create;static revokeObjectURL=revoke;});
 vi.stubGlobal('Image',class {constructor(){return stockImage;}});
 const render=(layer:ShopWindowLayer,count=1,distance=5,battery=false,open=true,travel=0)=>{
  layer.begin();
  for(let i=0;i<count;i++)layer.add(plan,transform.clone().premultiply(new T.Matrix4().makeTranslation(i*4,0,0)),distance,battery,open,travel);
  layer.end();
 };
 const both=(count=1,distance=5,battery=false,open=true,travel=0)=>{
  render(legacy,count,distance,battery,open,travel);render(career,count,distance,battery,open,travel);
  expect(career.mesh.visible).toBe(legacy.mesh.visible);
  expect(career.mesh.count).toBe(legacy.mesh.count);
  for(let i=0;i<4;i++){
   const a=fields(career)[i],b=fields(legacy)[i],n=career.mesh.count*a.itemSize;
   expect(a.array.slice(0,n)).toEqual(b.array.slice(0,n));
  }
 };
 try{
  both(48);expect(request).toHaveBeenCalledTimes(1);
  expect(career.mesh.count).toBe(0);
  request.mock.calls[0][1]!(new originalImage());
  both(48);expect(career.mesh.count).toBe(96);
  const initial=versions(career),pending=ranges(career);
  both(48);expect(versions(career)).toEqual(initial);expect(ranges(career)).toEqual(pending);
  clear(career);clear(legacy);
  for(let i=0;i<12;i++)both(48);
  expect(versions(career)).toEqual(initial);
  expect(ranges(career)).toEqual([[],[],[],[]]);
  // Async stock page completion modifies display metadata, not geometry.
  vi.runAllTimers();expect(create).toHaveBeenCalledTimes(1);
  stockImage.onload!(new Event('load'));
  both(48);expect(versions(career)).toEqual([initial[0],initial[1],initial[2],initial[3]+1]);
  expect(ranges(career)[3]).toEqual([{start:0,count:96*4}]);
  // Camera/selection, quality and shutter motion rebuild the appropriate fields.
  both(48,5,true);expect(career.mesh.count).toBe(30);
  both(8,5,false,false,.25);
  const closed=versions(career);both(8,5,false,false,.25);
  expect(versions(career)).toEqual(closed);
  // The fitting atlas still gets its upload/strength update on unchanged rows.
  expect(request.mock.calls.some(c=>c[0].includes('leaves.webp'))).toBe(true);
  const leaf=request.mock.calls.find(c=>c[0].includes('leaves.webp'))!;
  leaf[1]!(new originalImage());
  const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  career.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  both(8,5,false,false,.25);
  expect(shader.uniforms.fittingStrength.value).toBe(1);
  expect(versions(career)).toEqual(closed);
  both(8,5,false,false,.7);transform.makeTranslation(-40,0,28);both(8,5,false,true,0);
  both(8,90);expect(career.mesh.count).toBe(0);
  both(48);expect(career.mesh.count).toBe(96);
  // Pending prefix must survive another identical update before renderer draw.
  const beforeDraw=ranges(career),beforeVersion=versions(career);
  both(48);expect(ranges(career)).toEqual(beforeDraw);expect(versions(career)).toEqual(beforeVersion);
 }finally{
  career.dispose();legacy.dispose();vi.useRealTimers();vi.unstubAllGlobals();vi.restoreAllMocks();
 }
});
