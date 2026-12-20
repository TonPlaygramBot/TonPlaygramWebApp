import {expect,test,vi} from 'vitest';
import * as T from 'three';
import {createArenaSpectators} from './arenaSpectators.js';
import {installTonPlayGramArena} from './tonPlayGramArena.js';

const seats=Array.from({length:48},(_,i)=>{
  const yaw=i*Math.PI/24;
  return {x:-6*Math.sin(yaw),y:.72,z:-6*Math.cos(yaw),yaw};
});
const world=new T.Matrix4();

function cameraAt(eye,target){
  const camera=new T.PerspectiveCamera(48,390/844,.01,45);
  camera.position.set(...eye);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  return camera;
}

function copySeat(mesh,slot){
  const {attributes}=mesh.geometry;
  const start=slot*16;
  return {
    matrix:Array.from(mesh.instanceMatrix.array.slice(start,start+16)),
    static:['kit','detail','complexion','haircut'].map(name=>
      Array.from(attributes[name].array.slice(slot*4,slot*4+4))),
    pose:Array.from(attributes.gesture.data.array.slice(start,start+16))
  };
}

test('a portrait orbit compacts visible fans, retaining all outfit, placement and joint data on re-entry',()=>{
  const fast=createArenaSpectators(T,seats), all=createArenaSpectators(T,seats);
  const [mesh]=fast.group.children;
  const [benchmark]=all.group.children;
  const motion=mesh.geometry.attributes.gesture.data;
  const first=cameraAt([0,1.5,0],[0,1.5,-6]);
  const side=cameraAt([0,1.5,0],[6,1.5,0]);
  try{
    const slots=new Set();
    for(const [camera,seconds,reduced] of [[first,2,false],[side,2,false],[side,7,true],[first,7,true],[first,9,false]]){
      all.update(seconds,1,reduced);
      fast.update(seconds,1,reduced,camera,world);
      expect(mesh.count).toBeGreaterThan(1);
      expect(mesh.count).toBeLessThan(seats.length/4);
      expect(motion.updateRanges).toEqual([{start:0,count:mesh.count*16}]);
      const ids=new Set();
      for(let i=0;i<mesh.count;i++){
        const current=copySeat(mesh,i);
        const source=seats.findIndex(({x,z})=>Math.hypot(x-current.matrix[12],z-current.matrix[14])<.00001);
        expect(source).toBeGreaterThanOrEqual(0);
        expect(current).toEqual(copySeat(benchmark,source));
        ids.add(source);
        slots.add(source);
      }
      expect(ids.size).toBe(mesh.count);
    }
    expect(slots.size).toBeGreaterThan(mesh.count);
    const versions=[motion.version,mesh.instanceMatrix.version];
    fast.update(9,1,false,first,world);
    expect([motion.version,mesh.instanceMatrix.version]).toEqual(versions);
    fast.update(9,1);
    expect(mesh.count).toBe(seats.length);
    for(let i=0;i<mesh.count;i++)expect(copySeat(mesh,i)).toEqual(copySeat(benchmark,i));
  } finally {fast.dispose();all.dispose();}
});

test('orthographic views keep raised hands even if the cushion is outside the viewport',()=>{
  const crowd=createArenaSpectators(T,[seats[0]]);
  const camera=new T.OrthographicCamera(-1,1,.3,-.3,.01,35);
  try{
    const [mesh]=crowd.group.children;
    const motion=mesh.geometry.attributes.gesture.data;
    camera.position.set(0,1.74,0);
    camera.updateMatrixWorld();
    crowd.update(1,1,false,camera,world);
    expect(mesh.count).toBe(1);
    const version=motion.version;
    camera.position.y=4;
    camera.updateMatrixWorld();
    crowd.update(8,1,false,camera,world);
    expect(mesh.count).toBe(0);
    expect(motion.version).toBe(version);
    // Parent movement can make a seat visible in the same animation tick.
    crowd.update(8,1,false,camera,new T.Matrix4().makeTranslation(0,2.2,0));
    expect(mesh.count).toBe(1);
    expect(motion.version).toBe(version+1);
    crowd.update(8,1,false,camera,world);
    expect(mesh.count).toBe(0);
    crowd.update(8,1,false,new T.ArrayCamera(),world);
    expect(mesh.count).toBe(1);
  } finally {crowd.dispose();}
});

test('the actual venue hides the overhead audience and restores it without disturbing a transformed parent',()=>{
  const context=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
  const scene=new T.Scene();
  const venue=installTonPlayGramArena(scene,null);
  const parent=new T.Group();
  try{
    scene.add(parent);
    parent.add(venue.group);
    const [mesh]=venue.group.getObjectByName('TonPlayGram · spectators').children;
    const draw=camera=>{
      scene.updateMatrixWorld(true);
      scene.onBeforeRender(null,scene,camera);
      return mesh.count;
    };
    const eye=[2.35,1.96,2.74], target=[0,.99,0];
    const portrait=draw(cameraAt(eye,target));
    expect(portrait).toBeGreaterThan(15);
    expect(portrait).toBeLessThan(60);
    expect(draw(cameraAt([0,4,0],[0,0,0]))).toBe(0);
    parent.scale.setScalar(2);
    parent.position.set(7,3,-9);
    const toWorld=coords=>new T.Vector3(...coords).multiplyScalar(2).add(parent.position).toArray();
    expect(draw(cameraAt(toWorld(eye),toWorld(target)))).toBe(portrait);
    expect(venue.group.userData.spectators).toBe(240);
  } finally {venue.dispose();context.mockRestore();}
});

test('a wide gallery preserves the metre scale and selects the facing bank on either side',()=>{
  const context=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
  const scene=new T.Scene();
  const venue=installTonPlayGramArena(scene,null,{layout:'gallery',radius:9,unitsPerMetre:1});
  try{
    scene.updateMatrixWorld(true);
    const [mesh]=venue.group.getObjectByName('TonPlayGram · spectators').children;
    const counts=[];
    for(const side of [-1,1]){
      const camera=cameraAt([0,3,-15],[side*13,3,-15]);
      scene.onBeforeRender(null,scene,camera);
      expect(mesh.count).toBeGreaterThan(0);
      expect(mesh.count).toBeLessThan(90);
      counts.push(mesh.count);
      const placement=new T.Matrix4();
      for(let slot=0;slot<mesh.count;slot++){
        mesh.getMatrixAt(slot,placement);
        placement.premultiply(mesh.matrixWorld);
        expect(side*placement.elements[12]).toBeGreaterThan(12);
        expect(new T.Vector3().setFromMatrixColumn(placement,2).length()).toBeCloseTo(1);
      }
    }
    expect(counts[1]).toBe(counts[0]);
  } finally {venue.dispose();context.mockRestore();}
});

test('approaching either glazed gallery keeps spectators visible up to the pane',()=>{
  const context=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
  const scene=new T.Scene();
  const venue=installTonPlayGramArena(scene,null,{layout:'gallery',radius:9,unitsPerMetre:1});
  try{
    scene.updateMatrixWorld(true);
    const mesh=venue.group.getObjectByName('Audience · seated fans');
    const {eyeLimit,arenaEye}=mesh.material.uniforms;
    for(const side of [-1,1]){
      const camera=cameraAt([side*8.25,3,-1.5],[side*13,3,-1.5]);
      scene.onBeforeRender(null,scene,camera);
      expect(mesh.count).toBeGreaterThan(0);
      expect(side*arenaEye.value.x).toBeCloseTo(5.5);
      const glass=venue.group.children.find(m=>m.material?.transparent && m.position.x*side>0);
      expect(eyeLimit.value).toBeCloseTo(side*glass.position.x);
      expect(eyeLimit.value).toBeGreaterThan(side*arenaEye.value.x);
    }
  }finally{venue.dispose();context.mockRestore();}
});
