import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {TabakeveQuarterLayer} from './TabakeveQuarterLayer';

it('only replaces the authored arch rim finish in opt-in Tirana 27, leaving every surface position and index intact',()=>{
 const context=()=>new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
  get:(target,key)=>Reflect.has(target,key)?Reflect.get(target,key):()=>{},
 });
 const restore=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  context as unknown as typeof HTMLCanvasElement.prototype.getContext);
 const stock=new TabakeveQuarterLayer({profile:'street'});
 const candidate=new TabakeveQuarterLayer({profile:'street',tabakeveArchFinish:true});
 const racing=new TabakeveQuarterLayer({profile:'racing',tabakeveArchFinish:true,track:{points:[{x:0,z:0},{x:10,z:10}],width:8}});
 try{
  type Mesh=T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  const meshes=(layer:TabakeveQuarterLayer)=>layer.bridge.children as Mesh[];
  expect(meshes(candidate)).toHaveLength(5);
  expect(candidate.bridge.position.toArray()).toEqual(stock.bridge.position.toArray());
  expect(candidate.bridge.rotation.toArray()).toEqual(stock.bridge.rotation.toArray());
  for(const [i,mesh] of meshes(stock).entries()){
   const a=meshes(candidate)[i],b=meshes(racing)[i];
   expect(a.position.toArray()).toEqual(mesh.position.toArray());
   expect(a.rotation.toArray()).toEqual(mesh.rotation.toArray());
   for(const key of ['position','normal','uv']){
    expect(a.geometry.getAttribute(key).array).toEqual(mesh.geometry.getAttribute(key).array);
    expect(b.geometry.getAttribute(key).array).toEqual(mesh.geometry.getAttribute(key).array);
   }
   expect(a.geometry.index?.array).toEqual(mesh.geometry.index?.array);
   expect(a.material.roughness).toEqual(mesh.material.roughness);
   if(i!==4){
    expect(a.material.color.getHex()).toEqual(mesh.material.color.getHex());
    expect(a.material.vertexColors).toBe(false);
   }else{
    expect(mesh.material.map).toBeNull();
    expect(b.material.map).toBeNull();
    expect(b.material.color.getHex()).toEqual(mesh.material.color.getHex());
    expect(a.material.map).toBeInstanceOf(T.DataTexture);
    expect(a.material.map!.image.data).toHaveLength(64*64*4);
    expect(a.material.vertexColors).toBe(true);
    expect(a.geometry.getAttribute('color').count).toBe(3*32*2*24);
    const dispose=vi.spyOn(a.material.map!,'dispose');
    candidate.dispose();candidate.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
   }
  }
 }finally{stock.dispose();candidate.dispose();racing.dispose();restore.mockRestore();}
});
