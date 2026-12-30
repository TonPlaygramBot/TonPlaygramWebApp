// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {STREET_LIFE} from './registry.mjs';
import {StreetLifeLayer} from './StreetLifeLayer';
import {EnvironmentMaterialRegistry} from '../tirana-environment/EnvironmentMaterialRegistry';
import {urbanLightLevel} from '../tirana-environment/urbanLightingCore.mjs';

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

it('lights the sign and its own trim on the existing draws and clears the same slots for a bus stop',()=>{
 const ctx=new Proxy({},{get:(_,key)=>key==='measureText'?()=>({width:90}):()=>{}});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
 vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation(()=>new T.Texture());
 const shop=STREET_LIFE.storefronts.find(s=>s.id==='node/4406511693')!;
 const stop=STREET_LIFE.stops.find(s=>s.shelter&&Math.hypot(shop.x-s.x,shop.z-s.z)>250)!;
 const data={storefronts:[shop],stops:[stop],advertising:[],fuel:[]};
 const layer=new StreetLifeLayer(data,{careerDetail:true});
 const racing=new StreetLifeLayer(data,{profile:'racing'});
 const scene=new T.Scene();
 scene.add(layer.group);
 const registry=new EnvironmentMaterialRegistry(scene,()=>{});
 try{
  registry.update(0);
  const boxes=layer['meshes'].get('box')!, labels=layer['labels'];
  const spill=boxes.geometry.getAttribute('signSpill'),power=labels.geometry.getAttribute('instanceShopPower');
  expect(registry.lights.size).toBe(0);
  expect(registry.materials.has(boxes.material as T.MeshStandardMaterial)).toBe(true);
  expect(registry.materials.has(labels.material as T.MeshStandardMaterial)).toBe(true);
  expect(layer.group.children.length).toBe(racing.group.children.length);
  expect(racing['meshes'].get('box')!.geometry.hasAttribute('signSpill')).toBe(false);
  expect(racing['labels'].geometry.getAttribute('instanceShopPower').itemSize).toBe(1);
  expect(racing['labels'].geometry.hasAttribute('instanceNearRow')).toBe(false);
  const shader={...T.ShaderLib.standard,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
  (boxes.material as T.MeshStandardMaterial).onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain('vExtent=vec3(length(instanceMatrix');
  expect(shader.fragmentShader).toContain('vSignSpill.y>0. && vUnit.z>.499 && vFinish<.5');
  expect(shader.fragmentShader).toContain('roughnessFactor=mix(roughnessFactor,.34,trim*bevel)');
  const row=labels.geometry.getAttribute('instanceNearRow');
  const peak=()=>Math.max(...Array.from({length:boxes.count},(_,i)=>spill.getY(i)));
  for(const [i,[hour,night,expected]] of [[12,0,1],[21,1,1],[21.99,1,.66912],[22,1,.06],[10,0,1]].entries()){
   for(const m of registry.materials){
    m.emissiveIntensity=urbanLightLevel({hour,night},m.userData.environmentLight)*m.userData.nightIntensity;
   }
   layer.setRetailTime(hour);
   layer.update(i,shop,i%2===0);
   expect(row.getX(0)>0).toBe(i%2!==0);
   expect(power.getY(0)).toBe(1);
   expect(power.getX(0)).toBeCloseTo(expected,4);
   expect(peak()).toBeCloseTo(expected,4);
   expect(layer.signBacklight(shop.id)).toBeCloseTo(night*1.4*expected,4);
  }
  layer.update(5,stop);
  expect(peak()).toBe(0);
  for(let i=0;i<labels.count;i++)expect(power.getY(i)).toBe(0);
 }finally{registry.dispose();layer.dispose();racing.dispose();}
},60000);
