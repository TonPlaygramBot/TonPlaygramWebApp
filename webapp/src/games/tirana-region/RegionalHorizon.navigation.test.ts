// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {RegionalHorizon} from './RegionalHorizon';

it('keeps the skyline visual-only at all three city clipping distances and releases both quality ranges',()=>{
  const layer=new RegionalHorizon();
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,1,.1,40);
  scene.fog=new T.FogExp2('#b7cae1',.00038);
  const weather=new T.Group();
  weather.name='Tirana:cinematic-weather-and-time';
  weather.userData.environment={hour:15,sunHeight:.5};
  scene.add(weather,layer.group);
  const eye=new T.Vector3(0,1.72,0);
  layer.update(eye,camera);
  expect(layer.group.visible).toBe(false);
  expect(layer.group.children).toHaveLength(0);
  expect(layer.group.userData.attribution).toContain('Mapzen');

  camera.far=260;
  camera.updateProjectionMatrix();
  const projection=camera.projectionMatrix.clone();
  layer.update(eye,camera);
  expect(layer.group.visible).toBe(true);
  expect(layer.group.children).toHaveLength(1);
  expect(camera.projectionMatrix.equals(projection)).toBe(true);
  expect(camera.far).toBe(260);
  const mesh=layer.group.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  const {geometry,material}=mesh;
  expect(material.depthWrite).toBe(false);
  expect(material.userData.tiranaAbsolute).toBe(true);
  expect(mesh.renderOrder).toBeGreaterThan(-1000);
  expect(mesh.renderOrder).toBeLessThan(0);
  expect(new T.Raycaster(eye,new T.Vector3(1,0,0)).intersectObject(mesh)).toHaveLength(0);
  const full=geometry.drawRange.count;
  const draw=()=>mesh.onBeforeRender({} as T.WebGLRenderer,scene,camera,geometry,material,layer.group);
  camera.position.set(12,2,7);
  draw();
  expect(material.uniforms.observer.value.y).toBeCloseTo(2+cityAltitude(12,7));
  expect(material.uniforms.haze.value.equals(scene.fog.color)).toBe(true);
  const clear=material.uniforms.visibilityLoss.value;

  camera.far=2800;
  eye.set(2076,9.4,-1050);
  layer.update(eye,camera,true);
  expect(material.uniforms.observer.value.y).toBeCloseTo(cityAltitude(eye.x,eye.z)+eye.y);
  expect(material.uniforms.detailed.value).toBe(false);
  expect(geometry.drawRange.count).toBeLessThan(full*.3);
  expect(geometry.drawRange.start).toBe(full);
  expect(geometry.drawRange.count+full).toBe(geometry.index!.count);
  scene.fog.density=.0015;
  scene.fog.color.set('#223347');
  draw();
  expect(material.uniforms.haze.value.equals(scene.fog.color)).toBe(true);
  expect(material.uniforms.visibilityLoss.value).toBeGreaterThan(clear);

  camera.far=3600;
  layer.update(eye,camera,false);
  expect(mesh.geometry).toBe(geometry);
  expect(geometry.drawRange.count).toBe(full);
  expect(geometry.drawRange.start).toBe(0);
  expect(material.uniforms.detailed.value).toBe(true);
  layer.update(eye.set(20000,1,0),camera);
  expect(layer.group.visible).toBe(false);
  const disposeGeometry=vi.spyOn(geometry,'dispose'),disposeMaterial=vi.spyOn(material,'dispose');
  layer.dispose();
  layer.dispose();
  layer.update(eye.set(0,1.7,0),camera);
  expect(disposeGeometry).toHaveBeenCalledOnce();
  expect(disposeMaterial).toHaveBeenCalledOnce();
  expect(layer.group.children).toHaveLength(0);
  expect(layer.group.parent).toBeNull();
});

it('Career retains every potentially visible hill in painter order across pans and quality changes',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(58,390/844,.1,260);
  const source=new RegionalHorizon(),layer=new RegionalHorizon(true);
  scene.add(source.group,layer.group);
  const point=new T.Vector3(),ray=new T.Vector4(),modelView=new T.Matrix4();
  const sky=(group:T.Group)=>group.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  let firstIndex:T.BufferAttribute|undefined;
  for(const [x,y,z,yaw,pitch,aspect,battery] of [
    [0,1.7,0,0,0,390/844,0], [0,1.7,0,Math.PI,0,390/844,0],
    [0,1.7,0,Math.PI,0,390/844,1], [0,1.7,0,Math.PI,0,390/844,0],
    [-2774,118,2412,-1.8,-.18,844/390,1], [3720,12,-1826,2.3,.36,360/800,0],
    [-4830,1600,-4230,1.4,-1.1,360/800,0]
  ]){
    const eye=point.set(x,y,z);
    camera.aspect=aspect;
    camera.updateProjectionMatrix();
    camera.rotation.set(pitch,yaw,.09,'YXZ');
    // Exercise local origin and the real camera, not just the previous street tick.
    layer.group.position.set(135,0,-42);
    camera.position.copy(eye).add(layer.group.position);
    camera.updateMatrixWorld();
    source.update(eye,camera,!!battery);
    layer.update(eye,camera,!!battery);
    scene.updateMatrixWorld();
    const mesh=sky(layer.group),{geometry,material}=mesh;
    const draw=()=>mesh.onBeforeRender({} as T.WebGLRenderer,scene,camera,geometry,material,layer.group);
    draw();
    const index=geometry.index!,used=geometry.drawRange.count;
    firstIndex??=index;
    expect(index).toBe(firstIndex);
    const revision=index.version;
    draw();
    expect(index.version).toBe(revision);
    expect(geometry.drawRange.count).toBe(used);
    const original=sky(source.group).geometry,all=original.index!.array;
    const {start,count}=original.drawRange;
    expect(used).toBeGreaterThan(0);
    if(!x)expect(used).toBeLessThan(count/2);
    // Independent clip-space outcodes. A missing triangle must be wholly
    // outside one of the four lateral planes. The shader ignores street depth.
    const pos=original.getAttribute('position'),relief=original.getAttribute('relief');
    const codes=new Uint8Array(pos.count);
    modelView.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).setPosition(0,0,0);
    for(let i=0;i<pos.count;i++){
      if(relief.getW(i)<-.95)continue; // Never omit a displaced skirt triangle.
      point.fromBufferAttribute(pos,i).sub(material.uniforms.observer.value);
      ray.set(point.x,point.y,point.z,1).applyMatrix4(modelView).applyMatrix4(camera.projectionMatrix);
      codes[i]=(ray.x < -ray.w?1:0)|(ray.x > ray.w?2:0)|(ray.y < -ray.w?4:0)|(ray.y > ray.w?8:0);
    }
    let cursor=0;
    for(let i=start;i<start+count;i+=3){
      const a=all[i],b=all[i+1],c=all[i+2];
      if(cursor<used && index.array[cursor]===a && index.array[cursor+1]===b && index.array[cursor+2]===c){
        cursor+=3;
      }else if(!(codes[a]&codes[b]&codes[c])){
        throw new Error('Removed a possibly visible triangle at '+i);
      }
    }
    expect(cursor).toBe(used);
  }
  source.dispose();
  layer.dispose();
});
