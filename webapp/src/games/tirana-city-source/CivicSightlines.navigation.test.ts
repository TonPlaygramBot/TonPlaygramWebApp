// @vitest-environment node
import * as T from 'three';
import { expect, it } from 'vitest';
import { WORLD } from '../tiranastreets/shared/world.mjs';
import { ReferenceFacades } from './ReferenceFacades';
import { CivicSightlines } from './CivicSightlines';
import { cityAltitude } from '../tirana-east/cityTerrain.mjs';

function fixture(){
  const layer=new ReferenceFacades(WORLD,new Set(['460696070']),{
    careerDetail:true, financeFinish:true, civicWeather:{value:new T.Vector2()}
  });
  const camera=new T.PerspectiveCamera(70,390/844,.15,3600);
  camera.position.set(-15.1,1.7,63.5);
  camera.lookAt(-27.08,5.9,81.93);
  const sight=new CivicSightlines();
  const shell=layer.group.children[0].children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
  return {layer,camera,sight,shell};
}

it('hides all three complete vehicle bounds behind the retained Agriculture shell in the square view',()=>{
  const {layer,camera,sight,shell}=fixture();
  try {
    sight.begin(camera,layer.group);
    // Check the active surface itself at every corner of the vehicle boxes
    // using the same vertex displacement as the city pass.
    const raised=shell.clone();
    raised.geometry=shell.geometry.clone();
    const p=raised.geometry.attributes.position;
    const datum=cityAltitude(camera.position.x,camera.position.z);
    for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+cityAltitude(p.getX(i),p.getZ(i))-datum);
    for(const [x,z] of [[-85.09,198.11],[-182.70,218.31],[-118.22,279.95]]){
      expect(sight.hides(new T.Vector3(x,.03,z),3.5)).toBe(true);
      for(const dx of [-3.5,3.5])for(const dz of [-3.5,3.5])for(const h of [0,2]){
        const ray=new T.Vector3(x+dx,h+cityAltitude(x+dx,z+dz)-datum,z+dz).sub(camera.position);
        expect(new T.Raycaster(camera.position,ray.normalize(),.15,100).intersectObject(raised)).not.toHaveLength(0);
      }
    }
    raised.geometry.dispose();
    expect(sight.hides(new T.Vector3(-18,1,68),2)).toBe(false);
    expect(sight.hides(new T.Vector3(-27,1.5,82),3.5)).toBe(false);
    expect(sight.hides(new T.Vector3(-85,115,198),3.5)).toBe(false);
    expect(sight.hides(new T.Vector3(120,1,198),3.5)).toBe(false);
  } finally { layer.dispose(); }
});

it('fails open after visibility changes, access cutouts, material changes and camera switches',()=>{
  const {layer,camera,sight,shell}=fixture();
  const car=new T.Vector3(-85,.03,198);
  function hidden(){
    sight.begin(camera,layer.group);
    return sight.hides(car,3.5);
  }
  try {
    expect(hidden()).toBe(true);
    for(const node of [layer.group,layer.group.children[0],shell]){
      node.visible=false;
      expect(hidden()).toBe(false);
      node.visible=true;
    }
    const key=shell.material.customProgramCacheKey;
    shell.material.customProgramCacheKey=()=>'building-access:cut:'+key();
    expect(hidden()).toBe(false);
    shell.material.customProgramCacheKey=key;
    shell.material.transparent=true;
    expect(hidden()).toBe(false);
    shell.material.transparent=false;
    shell.layers.set(3);
    expect(hidden()).toBe(false);
    shell.layers.set(0);
    expect(hidden()).toBe(true);
    sight.begin(new T.OrthographicCamera(),layer.group);
    expect(sight.hides(car,3.5)).toBe(false);
    camera.position.set(-85,1.7,198);
    expect(hidden()).toBe(false);
  } finally { layer.dispose(); }
});
