import * as T from 'three';
import {it,expect} from 'vitest';
import {CityRelief} from './CityRelief';
import {cityAltitude} from './cityTerrain.mjs';
import {UrbanLighting} from '../tirana-environment/UrbanLighting';

// The renderer updates matrices, calls the scene hook, then copies point
// lights from matrixWorld into the shader uniforms for this view.
function inspectDraw(inspect:()=>void) {
  return {
    renderBufferDirect(){},
    render(scene:T.Scene,camera:T.Camera){
      scene.updateMatrixWorld();
      Reflect.apply(scene.onBeforeRender,scene,[this,scene,camera,null]);
      inspect();
    }
  } as unknown as T.WebGLRenderer;
}

it('keeps shop and street sources at fixture height on both grades, including camera cuts and battery mode',()=>{
  const layer=new UrbanLighting(),relief=new CityRelief();
  const camera=new T.PerspectiveCamera(),scene=new T.Scene();
  const {localLights}=layer;
  scene.add(layer.group);
  const night={night:1,daylight:0,hour:21};
  let calls=0,street=0,shop=0,high=0,low=0;
  expect(localLights).toHaveLength(10);
  const previous=scene.onBeforeRender=function(){expect(this).toBe(scene);calls++;};
  const renderer=inspectDraw(()=>{
    const datum=cityAltitude(camera.position.x,camera.position.z);
    for (const light of localLights){
      const {x,y,z}=light.position;
      const offset=cityAltitude(x,z)-datum;
      const worldY=light.matrixWorld.elements[13];
      expect(worldY).toBeCloseTo(y+(light.intensity>0?offset:0),6);
      if(light.intensity===0)continue;
      if(light.userData.environmentLight==='business')shop++;
      else street++;
      if(offset>1)high++;
      if(offset< -1)low++;
    }
  });
  try {
    // Rruga e Elbasanit, Todi Shkurti, Rruga e Kavajës and Rruga e Zallit.
    const sites=[[1388.64,1694.47],[2017.27,421.65],[-1224.22,164.67],[-1736.68,2342.49],[1185,226]];
    let time=0;
    for(const battery of [false,true])for(const [x,z] of sites){
      camera.position.set(x,1.65,z);
      layer.update({x,z},time++,battery,night);
      const baseline=localLights.map(light=>light.position.clone());
      relief.draw(renderer,scene,camera,localLights);
      expect(scene.onBeforeRender).toBe(previous);
      for(const [i,light] of localLights.entries()){
        expect(light.position).toEqual(baseline[i]);
        expect(light.matrixWorld.elements[13]).toBe(baseline[i].y);
      }
    }
    expect(calls).toBe(sites.length*2);
    expect(Math.min(high,low,street,shop)).toBeGreaterThan(0);
  } finally {layer.dispose();relief.dispose();}
},20000);

it('uses world coordinates and restores the light pool and hooks on a failed draw',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),mount=new T.Group();
  const lamp=new T.PointLight(),other=new T.PointLight(),relief=new CityRelief();
  mount.position.set(1390,2,1712);
  mount.add(lamp,other);
  lamp.position.set(1.27,5,1.46);
  scene.add(mount);
  camera.position.set(1388.64,1.7,1694.47);
  const hook=scene.onBeforeRender;
  const renderer=inspectDraw(()=>{
    expect(lamp.matrixWorld.elements[13]).toBeCloseTo(7+cityAltitude(1391.27,1713.46)-cityAltitude(1388.64,1694.47),6);
    expect(other.matrixWorld.elements[13]).toBe(2);
    throw new Error('context lost');
  });
  const direct=renderer.renderBufferDirect;
  try {
    expect(()=>relief.draw(renderer,scene,camera,[lamp])).toThrow('context lost');
    expect(renderer.renderBufferDirect).toBe(direct);
    expect(scene.onBeforeRender).toBe(hook);
    expect(lamp.matrixWorld.elements[13]).toBe(7);
    expect(lamp.position.y).toBe(5);
    lamp.intensity=0;
    relief.draw(inspectDraw(()=>expect(lamp.matrixWorld.elements[13]).toBe(7)),scene,camera,[lamp]);
  } finally {relief.dispose();lamp.dispose();other.dispose();}
});
