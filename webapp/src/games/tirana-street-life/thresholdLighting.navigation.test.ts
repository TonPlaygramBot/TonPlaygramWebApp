// @vitest-environment jsdom
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {STREET_LIFE} from './registry.mjs';
import {StreetLifeLayer} from './StreetLifeLayer';
import {ShopPavingLayer} from './ShopPavingLayer';
import {shopPavingRows} from './barrikadaPaving.mjs';
import {thresholdOwners} from './thresholdLighting';
import {weekMinute} from './retailClock';

const shop=STREET_LIFE.storefronts.find(front=>front.id==='node/4406511693')!;
const clock={value:new T.Vector2(.8,1),wetness:{value:0}};
const fronts=[shop];
it('matches a clipped entrance to one mapped owner only, including the original yaw',()=>{
 const row=shopPavingRows.find(thresholdOwners(fronts))!;
 expect(thresholdOwners(fronts)(row)).toBe(shop);
 for(const other of [{...shop,x:shop.x+.002},{...shop,yaw:shop.yaw+.001},{...shop,wallPlaque:true}])
  expect(thresholdOwners([other])(row)).toBeUndefined();
 expect(thresholdOwners([...fronts,{...shop,id:'disputed'}])(row)).toBeUndefined();
 const match=thresholdOwners(STREET_LIFE.storefronts);
 expect(shopPavingRows.filter(match).length).toBeGreaterThan(290);
});
it('moves the light with the shutter on a stationary camera without re-uploading a pavement',()=>{
 const layer=new ShopPavingLayer(undefined,undefined,{weather:clock,fronts});
 const plain=new ShopPavingLayer();
 try{
  const g=layer.mesh.geometry;
  const light=g.getAttribute('shopLamp') as T.BufferAttribute;
  layer.update(shop,true,weekMinute(21));
  plain.update(shop,true);
  const position=g.getAttribute('position') as T.BufferAttribute;
  const v=position.version;
  expect(plain.mesh.geometry.getAttribute('shopLamp')).toBeUndefined();
  expect(g.drawRange).toEqual(plain.mesh.geometry.drawRange);
  expect(g.getIndex()!.array).toEqual(plain.mesh.geometry.getIndex()!.array);
  const indices=Array.from(g.getIndex()!.array.slice(0,g.drawRange.count));
  const lit=indices.filter(i=>light.getZ(i)!==0);
  expect(lit.length).toBeGreaterThan(3);
  expect(lit.length).toBeLessThan(indices.length);
  expect(light.getW(lit[0])).toBe(1);
  const lv=light.version;
  layer.update(shop,true,weekMinute(21.5));
  expect(light.version).toBe(lv);
  layer.update(shop,true,weekMinute(21)+59,.5);
  expect(light.getW(lit[0])).toBeCloseTo(.53);
  layer.update(shop,true,weekMinute(22));
  expect(spotPowers()).toEqual(new Set([Math.fround(.06)]));
  expect(light.version).toBe(lv+2);
  expect(position.version).toBe(v);
  layer.update(shop,true,weekMinute(12));
  expect(spotPowers()).toEqual(new Set([1]));
  function spotPowers(){return new Set(lit.map(i=>light.getW(i)));}
  layer.update({x:8000,z:-8000},true,weekMinute(22));
  expect(g.drawRange.count).toBe(0);
  layer.update(shop,false,weekMinute(22));
  expect(light.getW(Array.from(g.getIndex()!.array.slice(0,g.drawRange.count)).find(i=>light.getZ(i)!==0)!)).toBeCloseTo(.06);
 }finally{layer.dispose();plain.dispose();}
});
it('binds weather and wet gloss to the existing career paving shader, leaving other modes untouched',()=>{
 for(const enabled of [true,false]){
  const layer=new ShopPavingLayer(undefined,undefined,enabled?{weather:clock,fronts}:undefined);
  try{
   const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
   layer.mesh.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
   expect(shader.uniforms.shopWet).toBe(enabled?clock.wetness:undefined);
   expect(shader.uniforms.shopSky).toBe(enabled?clock:undefined);
   expect(shader.vertexShader.includes('vShopLamp=shopLamp')).toBe(enabled);
   expect(shader.fragmentShader.includes('roughnessFactor=mix(roughnessFactor,.21,shopFilm)')).toBe(enabled);
   expect(shader.fragmentShader.includes('totalEmissiveRadiance+=warmth')).toBe(enabled);
  }finally{layer.dispose();}
 }
});
it('uses the same power as the real Career sign at Bar Foster and returns from streaming an empty area',()=>{
 const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(obj,key)=>key==='measureText'?()=>({width:80}):Reflect.has(obj,key)?Reflect.get(obj,key):()=>{}})) as unknown as typeof HTMLCanvasElement.prototype.getContext);
 const images=vi.spyOn(T.ImageLoader.prototype,'load').mockImplementation(()=>new Image());
 vi.stubGlobal('Path2D',class {});
 const layer=new StreetLifeLayer(undefined,{careerDetail:true,streetGlassWeather:clock});
 try{
  const mesh=layer.group.getObjectByName('Tirana · Shop thresholds') as T.Mesh;
  const g=mesh.geometry;
  const field=g.getAttribute('shopLamp');
  const sign=layer['labels'].geometry.getAttribute('instanceShopPower');
  for(const [i,hour] of [21,21.99,22,10].entries()){
   layer.setRetailTime(hour);
   layer.update(i,shop,true);
   const first=g.getIndex()!.getX(0);
   expect(field.getZ(first)).not.toBe(0);
   expect(field.getW(first)).toBeCloseTo([1,.66912,.06,1][i],4);
   expect(field.getW(first)).toBeCloseTo(sign.getX(0),4);
  }
  layer.update(5,{x:8000,z:8000},true);
  expect(mesh.visible).toBe(false);
  layer.update(6,shop,false);
  expect(mesh.visible).toBe(true);
 }finally{layer.dispose();canvas.mockRestore();images.mockRestore();vi.unstubAllGlobals();}
},60000);
