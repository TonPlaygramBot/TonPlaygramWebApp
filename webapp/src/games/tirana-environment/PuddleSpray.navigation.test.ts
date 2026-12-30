// @vitest-environment node
import * as T from 'three';
import {expect,test,vi} from 'vitest';
import {CityRelief} from '../tirana-east/CityRelief';
import {PuddleSpray,puddleImpactGLSL} from './PuddleSpray';

function street(){
  const pools=new T.InstancedMesh(new T.CircleGeometry(1,16).rotateX(-Math.PI/2),new T.MeshStandardMaterial(),180);
  const fill=new T.InstancedBufferAttribute(new Float32Array(180).fill(.6),1);
  const time={value:12},rain={value:1};
  pools.geometry.setAttribute('poolFill',fill);
  pools.setMatrixAt(0,new T.Matrix4().makeTranslation(20,.094,34).scale(new T.Vector3(.41,1,.71)));
  const layer=new PuddleSpray(pools,fill,time,rain);
  const group=new T.Group();
  group.add(pools,layer.mesh);
  return {group,pools,layer,fill,time,rain};
}

test('spray reads the live water buffer, shared impact clock and rain intensity without advancing any of them',()=>{
  const {layer,pools,fill,time,rain}=street();
  const {geometry,material}=layer.mesh;
  const old=pools.instanceMatrix.array.slice();
  const versions=[pools.instanceMatrix.version,fill.version];
  expect(layer.mesh.isPoints).toBe(true);
  expect(geometry.isInstancedBufferGeometry).toBe(true);
  expect(geometry.getAttribute('poolTransform')).toBe(pools.instanceMatrix);
  expect(geometry.getAttribute('sprayFill')).toBe(fill);
  expect(geometry.getAttribute('position').count).toBe(9);
  expect(material.vertexShader).toContain(puddleImpactGLSL);
  expect(material.uniforms.puddleTime).toBe(time);
  expect(material.uniforms.puddleRain).toBe(rain);
  expect(material.depthWrite).toBe(false);
  expect(material.depthTest).toBe(true);
  for(const battery of [false,true,false]){
    for(let frame=0;frame<120;frame++)layer.update(battery);
    expect(geometry.instanceCount).toBe(battery?16:48);
    expect(pools.count).toBe(180);
    expect(layer.mesh.visible).toBe(true);
  }
  expect(time.value).toBe(12);
  expect([pools.instanceMatrix.version,fill.version]).toEqual(versions);
  expect(pools.instanceMatrix.array).toEqual(old);
  layer.dispose();
});

test('water left after rain, unloaded pools and hidden city layers submit no spray; disposal preserves the source buffers',()=>{
  const {layer,group,pools,fill,rain}=street();
  pools.count=3;
  for(const x of [0,.01,.08,.8,0]){
    rain.value=x;
    layer.update();
    expect(layer.mesh.visible).toBe(x>.015);
    expect(layer.mesh.geometry.instanceCount).toBe(3);
  }
  rain.value=1;
  pools.visible=false;
  layer.update();
  expect(layer.mesh.visible).toBe(false);
  pools.visible=true;
  pools.count=0;
  layer.update();
  expect(layer.mesh.visible).toBe(false);
  const gone=vi.fn();
  layer.mesh.geometry.addEventListener('dispose',gone);
  layer.mesh.material.addEventListener('dispose',gone);
  layer.dispose();
  expect(gone).toHaveBeenCalledTimes(2);
  expect(group.children).toEqual([pools]);
  expect(pools.geometry.getAttribute('poolFill')).toBe(fill);
  expect(pools.instanceMatrix.count).toBe(180);
});

test('droplets use the same height field as the road and only apply it once',()=>{
  const {layer}=street();
  const relief=new CityRelief(),camera=new T.PerspectiveCamera(),scene=new T.Scene();
  const {geometry,material}=layer.mesh;
  const renderer={
    renderBufferDirect(){
      const shader={vertexShader:material.vertexShader,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0];
      material.onBeforeCompile(shader,renderer);
      expect(shader.vertexShader.match(/tiranaOffset = tiranaLift/g)).toHaveLength(1);
      expect(shader.uniforms.tiranaMetres.value).toBeInstanceOf(T.DataTexture);
    },
    render(){renderer.renderBufferDirect(camera,scene,geometry,material,layer.mesh,null as never);}
  } as unknown as T.WebGLRenderer;
  try { relief.draw(renderer,scene,camera); }
  finally { layer.dispose();relief.dispose(); }
});
