// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {WORLD as street} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as race} from '../tiranastreets/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {podiumId,podiumFace} from './TwinTowersFront';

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
      layer.update(edge);
      expect(podium.visible).toBe(true);
      expect(podium.children).toHaveLength(2);
      const [pane,metal]=podium.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
      expect(fillText.mock.calls.filter(call=>call[0]==='T W I N   T O W E R S')).toHaveLength(1);
      expect(fillText.mock.calls.some(call=>/otp/i.test(call[0]))).toBe(false);
      const targets=[pane.geometry,pane.material,pane.material.map!,metal.geometry,metal.material];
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
