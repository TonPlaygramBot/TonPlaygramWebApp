import {describe,it,expect} from 'vitest';
import * as T from 'three';
import {illustrateVehicleMaterials,copyIllustratedVehicleMaterial,vehicleFinish} from './illustratedVehicleMaterials';

const compile=(m:T.MeshStandardMaterial)=>{
  const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}};
  m.onBeforeCompile(shader as Parameters<T.Material['onBeforeCompile']>[0],{} as T.WebGLRenderer);
  return shader;
};
describe('Tirana 27 illustrated car finishes',()=>{
  it('replaces the opaque paint sample without replacing meshes or mutating paint colours',()=>{
    const geometry=new T.BoxGeometry();
    const map=new T.Texture(),material=new T.MeshStandardMaterial({color:0xcc791e,map,normalMap:map});
    material.name='Car_Paint';
    const model=new T.Mesh(geometry,material),color=material.color.getHex();
    expect(illustrateVehicleMaterials(model)).toBe(1);
    expect(illustrateVehicleMaterials(model)).toBe(0);
    expect(model.geometry).toBe(geometry);
    expect(model.material).toBe(material);
    expect(material.color.getHex()).toBe(color);
    expect(material.map).toBe(map); // Retain the resource handle for the shared asset lifecycle.
    const shader=compile(material);
    expect(shader.vertexShader).toContain('tpgCarSurface = position');
    expect(shader.fragmentShader).not.toContain('#include <map_fragment>');
    expect(shader.fragmentShader).not.toContain('#include <normal_fragment_maps>');
    const copy=material.clone();copyIllustratedVehicleMaterial(material,copy);
    expect(copy.customProgramCacheKey()).toBe(material.customProgramCacheKey());
  });
  it('leaves plates, logos and lamp decals alone, retaining alpha and atlas sampling elsewhere',()=>{
    const group=new T.Group(),geometry=new T.BoxGeometry();
    const plate=new T.MeshStandardMaterial({map:new T.Texture()});plate.name='gt_license';
    const glass=new T.MeshStandardMaterial({map:new T.Texture(),transparent:true,opacity:.35,depthWrite:false});glass.name='gt_windows';
    const atlas=new T.MeshStandardMaterial({map:new T.Texture()});atlas.name='Road tyre and machined alloy.001';
    const custom=new T.MeshStandardMaterial();custom.onBeforeCompile=()=>{};
    const hook=custom.onBeforeCompile;
    for(const material of [plate,glass,atlas,custom])group.add(new T.Mesh(geometry,material));
    expect(illustrateVehicleMaterials(group)).toBe(2);
    expect(plate.onBeforeCompile).toBe(T.Material.prototype.onBeforeCompile);
    expect(custom.onBeforeCompile).toBe(hook);
    expect(glass.transparent).toBe(true);expect(glass.opacity).toBe(.35);expect(glass.depthWrite).toBe(false);
    expect(compile(glass).fragmentShader).toContain('#include <map_fragment>');
    expect(compile(atlas).fragmentShader).toContain('#include <map_fragment>');
    expect(vehicleFinish('Bugatti_LaVoitureNoire_2019Paint_Material')).toBe('paint');
    expect(vehicleFinish('Tireside')).toBe('rubber');
    expect(vehicleFinish('Poly Haven leather upholstery')).toBe('upholstery');
  });
});
