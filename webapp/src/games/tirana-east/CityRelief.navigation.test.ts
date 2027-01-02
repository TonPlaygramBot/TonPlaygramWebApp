import {expect,it} from 'vitest';
import * as T from 'three';
import {CityRelief} from './CityRelief';
import {cityAltitude} from './cityTerrain.mjs';
import {TerrainGround} from '../tirana-environment/TerrainGround';
import {HYDROGRAPHY} from '../tirana-environment/hydrography.mjs';

it('keeps both dry land and a continuous recessed Lana across clipped tile seams',()=>{
  const grass=new T.MeshStandardMaterial();
  const terrain=new TerrainGround(grass);
  terrain.updateMatrixWorld();
  const ray=new T.Raycaster();
  function hits(x:number,z:number,recursive=false){
    ray.set(new T.Vector3(x,50,z),new T.Vector3(0,-1,0));
    return ray.intersectObject(terrain,recursive);
  }
  for(const path of HYDROGRAPHY.paths)if(path.lana){
    for(let i=1;i<path.line.length;i++){
      const [x,z]=path.line[i];
      expect(hits(x,z),path.id+' '+i).toHaveLength(0);
    }
  }
  for(const [x,z] of [[1,2],[-3803,2601],[3013,-3018]]){
    const hit=hits(x,z,true);
    expect(hit).toHaveLength(1);
    expect(hit[0].point.y).toBeCloseTo(-.045);
  }
  const geometries=new Set(terrain.children.map(c=>(c as T.Mesh).geometry));
  expect(geometries.size).toBeLessThan(terrain.children.length/2);
  let released=0;
  geometries.forEach(g=>g.addEventListener('dispose',()=>released++));
  terrain.dispose();terrain.dispose();grass.dispose();
  expect(released).toBe(geometries.size);
});

it('composes instanced, depth and sprite programs without altering shared materials or leaking render hooks',()=>{
  const relief=new CityRelief(), camera=new T.PerspectiveCamera(),scene=new T.Scene();
  const surface=new T.MeshStandardMaterial(),sprite=new T.SpriteMaterial(),depth=new T.MeshDepthMaterial();
  const sky=new T.ShaderMaterial();
  const common=T.ShaderChunk.project_vertex;
  const custom:typeof surface.onBeforeCompile=shader=>{shader.uniforms.road={value:27};};
  surface.onBeforeCompile=custom;
  const originalKey=surface.customProgramCacheKey();
  let released=0,texture:T.DataTexture|undefined;
  let fail=false;
  const direct=(_camera:T.Camera,_scene:T.Scene,_geometry:T.BufferGeometry,material:T.Material)=>{
    if(fail)throw new Error('context lost');
    const vertexShader=material===sprite?T.ShaderLib.sprite.vertexShader:material===depth?T.ShaderLib.depth.vertexShader:T.ShaderLib.standard.vertexShader;
    const shader={vertexShader,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0];
    material.onBeforeCompile(shader,renderer);
    if(material===sky){expect(shader.vertexShader).toBe(vertexShader);return;}
    if(material===surface){
      expect(shader.uniforms.road.value).toBe(27);
      expect(material.customProgramCacheKey()).toBe(originalKey+':tirana-relief-v1');
      expect(shader.vertexShader.indexOf('instanceMatrix * mvPosition')).toBeLessThan(shader.vertexShader.indexOf('float tiranaOffset'));
      expect(shader.vertexShader).toContain('worldPosition.y += tiranaOffset');
    }
    expect(shader.uniforms.tiranaDatum.value).toBe(cityAltitude(camera.position.x,camera.position.z));
    expect(shader.vertexShader).toContain('tiranaLift(');
    const current=shader.uniforms.tiranaMetres.value as T.DataTexture;
    if(!texture){texture=current;texture.addEventListener('dispose',()=>released++);}
    expect(current).toBe(texture);
  };
  const renderer={renderBufferDirect:direct,render(){
    for(const material of [surface,depth,sprite,sky])renderer.renderBufferDirect(camera,scene,{} as T.BufferGeometry,material,scene,null as never);
  }} as unknown as T.WebGLRenderer;
  for(const [x,z] of [[0,0],[2800,2406]]){
    camera.position.set(x,1.8,z);
    relief.draw(renderer,scene,camera);
    expect(camera.position.y).toBe(1.8);
  }
  fail=true;
  expect(()=>relief.draw(renderer,scene,camera)).toThrow('context lost');
  expect(renderer.renderBufferDirect).toBe(direct);
  expect(T.ShaderChunk.project_vertex).toBe(common);
  expect(surface.onBeforeCompile).toBe(custom);
  expect(surface.customProgramCacheKey()).toBe(originalKey);
  relief.dispose();relief.dispose();
  expect(released).toBe(1);
});

it('omits hidden cars for the main camera only and restores submissions on the next view',()=>{
  const scene=new T.Scene(),otherScene=new T.Scene();
  const eye=new T.PerspectiveCamera(),sun=new T.OrthographicCamera();
  const car=new T.Mesh(),exposed=new T.Mesh(),relief=new CityRelief();
  const drawn:T.Object3D[]=[];
  const direct:T.WebGLRenderer['renderBufferDirect']=(_eye,_world,_geometry,_material,object)=>{drawn.push(object);};
  const renderer={renderBufferDirect:direct,render(){
    renderer.renderBufferDirect(eye,scene,car.geometry,car.material,car,null as never);
    renderer.renderBufferDirect(eye,scene,exposed.geometry,exposed.material,exposed,null as never);
    renderer.renderBufferDirect(sun,scene,car.geometry,new T.MeshDepthMaterial(),car,null as never);
    renderer.renderBufferDirect(eye,otherScene,car.geometry,car.material,car,null as never);
  }} as unknown as T.WebGLRenderer;
  relief.draw(renderer,scene,eye,undefined,new Set([car]));
  expect(drawn).toEqual([exposed,car,car]);
  expect(renderer.renderBufferDirect).toBe(direct);
  expect(car.visible).toBe(true);
  drawn.length=0;
  relief.draw(renderer,scene,eye);
  expect(drawn).toEqual([car,exposed,car,car]);
  relief.dispose();
});
