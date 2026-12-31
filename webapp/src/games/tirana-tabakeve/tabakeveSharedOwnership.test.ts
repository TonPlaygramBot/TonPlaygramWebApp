// @vitest-environment jsdom
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {BRIDGE,quarterFacadeParts} from './quarterCore.mjs';
import {QUARTER} from './quarterData.mjs';
import {TabakeveQuarterLayer} from './TabakeveQuarterLayer';
import {TABAKEVE_MASONRY_URL} from './tabakeveMasonry';

function stubDrawingContext(){
 return vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  () => new Proxy({} as CanvasRenderingContext2D, {
   get: (target, key) => Reflect.has(target, key) ? Reflect.get(target, key) : () => {}
  })
 );
}

it('shares one visible-only masonry mount and keeps the race ribbon exclusion',async()=>{
 const context=stubDrawingContext();
 const load=vi.spyOn(T.TextureLoader.prototype,'loadAsync').mockImplementation(async()=>new T.Texture());
 const clear=new TabakeveQuarterLayer({profile:'fps'});
 const blocked=new TabakeveQuarterLayer({profile:'fps',track:{width:9,points:[
  {x:BRIDGE.x-20,z:BRIDGE.z},{x:BRIDGE.x+20,z:BRIDGE.z}
 ]}});
 try{
  clear.update(0,{x:BRIDGE.x+185,z:BRIDGE.z},true);
  blocked.update(0,BRIDGE,true);
  expect(blocked.bridge.visible).toBe(false);
  expect(load).not.toHaveBeenCalled();
  clear.update(1,BRIDGE,true);clear.update(2,BRIDGE,true);await Promise.resolve();
  expect(clear.bridge.visible).toBe(true);
  expect(load).toHaveBeenCalledExactlyOnceWith(TABAKEVE_MASONRY_URL);
  const photo=clear.bridge.children.filter(x=>(x as T.Mesh).material instanceof T.Material
    && ((x as T.Mesh).material as T.Material).name.includes('photo masonry'));
  expect(photo.length).toBe(2);
 }finally{clear.dispose();blocked.dispose();context.mockRestore();load.mockRestore();}
});

it('shows the same detailed bakery in both render profiles and excludes a crossing race ribbon',()=>{
 const context=stubDrawingContext();
 const street=new TabakeveQuarterLayer({profile:'street'});
 const clear=new TabakeveQuarterLayer({profile:'fps',track:{width:9,points:[{x:850,z:310},{x:1080,z:310}]}});
 // The reviewed opposite-market frontage sits at z=223.87. The
 // retired z=237 fixture misses the shop by more than the ribbon pad.
 const {x,z}=street.group.getObjectByName('BYREKTORE')!.position;
 const covered=new TabakeveQuarterLayer({profile:'fps',track:{width:9,points:[{x:x-25,z},{x:x+25,z}]}});
 try{
  expect(z).toBeCloseTo(223.87,2);
  const bakery=street.group.getObjectByName('BYREKTORE')!;
  for(const layer of [street,clear,covered])layer.update(0,{x:940,z:229});
  expect(bakery.userData.elevation).toBe('basement');
  expect(clear.group.getObjectByName('BYREKTORE')?.position.toArray()).toEqual(bakery.position.toArray());
  expect(clear.group.getObjectByName('BYREKTORE')?.visible).toBe(true);
  expect(covered.group.getObjectByName('BYREKTORE')?.visible).toBe(false);
 }finally{street.dispose();clear.dispose();covered.dispose();context.mockRestore();}
});

it('does not stream the obsolete 3.2 m trim on six already raised map shells in either game profile',()=>{
 const context=stubDrawingContext();
 const street=new TabakeveQuarterLayer({profile:'street'});
 const racing=new TabakeveQuarterLayer({profile:'fps'});
 const matrix=new T.Matrix4(),position=new T.Vector3();
 let time=0;
 try{
  for(const id of ['651919188','726001462','726180756','1210708942','1210708944','1267688573']){
   const legacy=QUARTER.buildings.find((b:any)=>b.id===id)!;
   const cornices=quarterFacadeParts(legacy).filter((p:any)=>Math.abs(p.y-2.97)<1e-8);
   expect(cornices.length).toBeGreaterThan(0);
   for(const layer of [street,racing]){
    // Include the building itself in the closest visible batch.
    layer.update(time+=10,{x:legacy.x,z:legacy.z},false);
    const boxes=layer.group.children.filter((o):o is T.InstancedMesh=>o instanceof T.InstancedMesh&&o.geometry instanceof T.BoxGeometry);
    expect(boxes.some(m=>m.count>0)).toBe(true);
    for(const mesh of boxes)for(let i=0;i<mesh.count;i++){
     mesh.getMatrixAt(i,matrix);position.setFromMatrixPosition(matrix);
     expect(cornices.some((p:any)=>Math.hypot(p.x-position.x,p.y-position.y,p.z-position.z)<.001)).toBe(false);
    }
   }
  }
 }finally{street.dispose();racing.dispose();context.mockRestore();}
});
