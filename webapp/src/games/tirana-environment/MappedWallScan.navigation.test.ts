import {afterEach, expect, it, vi} from 'vitest';
import * as T from 'three';
import {EnvironmentMaterials} from './EnvironmentMaterials';
import {MappedPerimeterWalls} from './MappedPerimeterWalls';
import {updateWallScan, wallFinish} from './perimeterFinishes';

afterEach(()=>vi.restoreAllMocks());

it('shares the roof scan on mapped masonry without changing the bay, battery or distant batches',()=>{
  const requests=new Map<string,()=>void>();
  const loader=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation((url,done)=>{
    const texture=new T.Texture<HTMLImageElement>();
    requests.set(url,()=>{texture.image=new Image(2,2);done?.(texture);});
    return texture;
  });
  const roofs=new EnvironmentMaterials(true,true);
  const layer=new MappedPerimeterWalls({roads:[],buildings:[],water:[]});
  layer.enableStoneScan(new EnvironmentMaterials(true,true));
  try{
    const viewer={x:690,z:694}; // OSM way 218346568
    layer.update(viewer,true);
    expect(loader).not.toHaveBeenCalled();
    const root=layer.group.getObjectByName('9:9')!;
    const batches=root.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    const near=batches.find(mesh=>mesh.material.bumpMap?.name==='Tirana · masonry relief')!;
    const far=batches.find(mesh=>!mesh.visible&&mesh.geometry.type==='BoxGeometry')!;
    const geometry=near.geometry, poses=near.instanceMatrix.array.slice(), count=batches.length;
    const wall=near.material, relief=wall.bumpMap!;
    const releaseRelief=vi.fn();
    relief.addEventListener('dispose',releaseRelief);
    const roof=roofs.create('rough_concrete');
    layer.update(viewer);
    expect(loader).toHaveBeenCalledTimes(3);
    expect(wall.map).toBe(relief);
    for(const done of requests.values())done();
    layer.update(viewer);
    expect(wall.map!.source).toBe(roof.map!.source);
    expect(wall.roughnessMap!.source).toBe(roof.roughnessMap!.source);
    expect(wall.bumpMap).toBe(relief);
    expect(far.material.map).toBeNull();
    expect(root.children).toHaveLength(count);
    expect(near.geometry).toBe(geometry);
    expect(near.instanceMatrix.array).toEqual(poses);
    const shader={...T.ShaderLib.standard} as Parameters<typeof wall.onBeforeCompile>[0];
    wall.onBeforeCompile(shader,{} as T.WebGLRenderer);
    expect(shader.vertexShader).toContain('modelMatrix*instanceMatrix');
    expect(shader.vertexShader).toContain('vRoughnessMapUv=vMapUv');
    expect(shader.fragmentShader).toContain('texture2D(bumpMap,vBumpMapUv)');
    expect(shader.fragmentShader).toContain('roughnessFactor=mix(roughness,roughnessFactor');
    const releaseScan=vi.fn();
    wall.map!.addEventListener('dispose',releaseScan);
    layer.update(viewer,true);
    expect(wall.map).toBe(relief);
    expect(wall.roughnessMap).toBeNull();
    layer.update(viewer);
    expect(loader).toHaveBeenCalledTimes(3);
    layer.dispose();layer.dispose();
    expect(releaseRelief).toHaveBeenCalledOnce();
    expect(releaseScan).toHaveBeenCalledOnce();
  }finally{layer.dispose();roofs.dispose();}
},60000);

it('keeps both colour and relief intact if either scan channel is missing',()=>{
  const scan=new T.MeshStandardMaterial();
  const texture=new T.Texture();
  try{
    for(const style of ['masonry','concrete','stone'] as const){
      const wall=wallFinish(style);
      try{
        scan.map=texture;
        updateWallScan(wall,scan);
        expect(wall.map).toBe(wall.bumpMap);
        scan.map=null;
        scan.roughnessMap=texture;
        updateWallScan(wall,scan);
        expect(wall.map).toBe(wall.bumpMap);
        expect(wall.roughnessMap).toBeNull();
        scan.roughnessMap=null;
      }finally{wall.bumpMap!.dispose();wall.dispose();}
    }
  }finally{texture.dispose();scan.dispose();}
},60000);
