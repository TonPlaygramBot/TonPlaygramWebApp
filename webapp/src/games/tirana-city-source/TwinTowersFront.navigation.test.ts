// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {WORLD as street} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as race} from '../tiranastreets/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {podiumId,podiumFace,fibankUvRectangles,fibankSignLight} from './TwinTowersFront';

for(const [mode,world] of [['Tirana 27',street],['Racing',race]] as const) {
  it(mode+' mounts one podium at the shared join, renders two batches and releases both and the atlas',()=>{
    const source=world.buildings.find(b=>b.id===podiumId)!;
    const saved=JSON.stringify(source);
    const edge=podiumFace(source)!;
    expect(edge.length).toBeCloseTo(49.42,1);
    const fillText=vi.fn();
    const ctx=new Proxy({fillText,createLinearGradient:()=>({addColorStop:vi.fn()})},{
      get:(obj,key)=>Reflect.get(obj,key)??(()=>{})
    });
    const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
    const layer=new ReferenceFacades(world,new Set([podiumId]));
    try {
      const podium=layer.group.getObjectByName('Tirana:Kullat Binjake · entrance')!;
      expect(podium.children.length).toBe(0);
      layer.update({x:edge.x+140,z:edge.z},true);
      expect(podium.visible).toBe(false);
      layer.update(edge,false,1);
      expect(podium.visible).toBe(true);
      expect(podium.children).toHaveLength(2);
      const [pane,metal]=podium.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
      expect(fillText.mock.calls.filter(call=>call[0]==='T W I N   T O W E R S')).toHaveLength(1);
      expect(fillText.mock.calls.some(call=>/otp/i.test(call[0]))).toBe(false);
      // Check the same mapped facade's shader wiring and its first-frame night
      // uniform, without changing geometry, atlas, the old emissive intensity or draw count.
      const originalMap=pane.material.map,originalEmission=pane.material.emissiveIntensity;
      const shader={uniforms:{},fragmentShader:'#include <common>\n#include <emissivemap_fragment>'} as unknown as T.WebGLProgramParametersWithUniforms;
      pane.material.onBeforeCompile(shader,{} as T.WebGLRenderer);
      expect(shader.uniforms.tiranaFibankNight.value).toBeCloseTo(.94);
      expect(fillText.mock.calls.filter(call=>call[0]==='Fibank')).toHaveLength(3);
      expect(shader.fragmentShader).toContain('textureGrad(tiranaFibankMask,a');
      expect(shader.fragmentShader).toContain('totalEmissiveRadiance+=');
      const mask=shader.uniforms.tiranaFibankMask.value as T.CanvasTexture;
      expect(mask.image.width).toBe(256);
      expect(mask.image.height).toBe(64);
      expect(mask).not.toBe(originalMap);
      layer.update(edge,false,1);
      expect(shader.uniforms.tiranaFibankNight.value).toBeCloseTo(.94);
      layer.update(edge,false,.5);
      expect(shader.uniforms.tiranaFibankNight.value).toBeCloseTo(.47);
      layer.update(edge,false,0);
      expect(shader.uniforms.tiranaFibankNight.value).toBe(0);
      expect(pane.material.map).toBe(originalMap);
      expect(pane.material.emissiveIntensity).toBe(originalEmission);
      expect(podium.children).toHaveLength(2);
      const targets=[pane.geometry,pane.material,pane.material.map!,mask,metal.geometry,metal.material];
      const retire=targets.map(resource=>vi.spyOn(resource,'dispose'));
      const bounds=new T.Box3().setFromBufferAttribute(metal.geometry.getAttribute('position') as T.BufferAttribute);
      expect(bounds.min.y).toBeGreaterThan(-.001);
      expect(bounds.max.y).toBeLessThanOrEqual(source.h);
      expect(bounds.max.z).toBeLessThan(1.62);
      expect(bounds.max.x-bounds.min.x).toBeCloseTo(edge.length);
      expect(metal.geometry.index!.count/3).toBeLessThan(9500);
      layer.update({x:300,z:800});
      expect(podium.visible).toBe(false);
      layer.update(edge,true);
      expect(podium.children[0]).toBe(pane);
      expect(podium.children[1]).toBe(metal);
      layer.dispose();layer.dispose();layer.update(edge);
      for(const release of retire)expect(release).toHaveBeenCalledTimes(1);
      expect(layer.group.children).toHaveLength(0);
      expect(JSON.stringify(source)).toBe(saved);
    } finally {layer.dispose();canvas.mockRestore();}
  });
}
it('does not decorate changed or unrelated footprints',()=>{
  const b=street.buildings.find(b=>b.id===podiumId)!;
  expect(podiumFace({...b,id:'295492165'})).toBeUndefined();
  expect(podiumFace({...b,h:5})).toBeUndefined();
  expect(podiumFace({...b,p:b.p.map(([x,z])=>[x+2,z])})).toBeUndefined();
});

it('limits Fibank emission to the two existing atlas bays and bounds the night envelope',()=>{
  const width=49.42,rectangles=fibankUvRectangles(width);
  expect(rectangles).toHaveLength(2);
  const contains=(x:number,y:number)=>rectangles.some(([u,v,w,h])=>x>=u&&x<=u+w&&y>=v&&y<=v+h);
  for(let i=-4;i<=4;i++){
    const x=.5+i*5.2/width;
    expect(contains(x,3.07/16)).toBe(i===-4||i===-1);
    expect(contains(x,8/16)).toBe(false);
    expect(contains(x,2.2/16)).toBe(false);
  }
  for(const [u,v,w,h] of rectangles){
    expect(u).toBeGreaterThan(0);expect(u+w).toBeLessThan(1);
    expect(v*16).toBeCloseTo(2.63);expect(h*16).toBeCloseTo(.91);
  }
  expect([0,-1,NaN,Infinity].map(fibankSignLight)).toEqual([0,0,0,0]);
  expect(fibankSignLight(1)).toBeCloseTo(.94);
  expect(fibankSignLight(2)).toBeCloseTo(.94);
});
