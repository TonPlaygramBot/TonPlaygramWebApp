import {afterEach,expect,test,vi} from 'vitest';
import * as T from 'three';
import {installTonPlayGramArena} from './tonPlayGramArena.js';

afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

function point(camera,eye,target) {
  camera.position.set(...eye);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  return camera;
}

function portrait(eye,target) {
  return point(new T.PerspectiveCamera(48,390/844,.01,45),eye,target);
}

// Compare with Three's normal whole-mesh test. For each omitted triangle,
// independently verify that one plane excludes all three vertices. Testing
// only vertex inclusion would miss triangles crossing the viewport.
function check(scene,room,camera) {
  scene.updateMatrixWorld(true);
  scene.onBeforeRender(null,scene,camera);
  const projection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const world=new T.Frustum().setFromProjectionMatrix(projection);
  const local=new T.Frustum().setFromProjectionMatrix(projection.multiply(room.group.matrixWorld));
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  let before=0,after=0;
  for(const mesh of room.group.children) {
    if(!mesh.visible || !mesh.isMesh || mesh.name==='Competition floor')continue;
    const {index,attributes:{position},drawRange:{start,count}}=mesh.geometry;
    if(world.intersectsObject(mesh)) {
      before+=index.count/3;
      after+=Math.min(count,index.count)/3;
    }
    for(let i=0;i<index.count;i+=3) {
      if(i>=start && i<start+count)continue;
      a.fromBufferAttribute(position,index.getX(i));
      b.fromBufferAttribute(position,index.getX(i+1));
      c.fromBufferAttribute(position,index.getX(i+2));
      if(!local.planes.some(p=>p.distanceToPoint(a)<0 && p.distanceToPoint(b)<0 && p.distanceToPoint(c)<0))
        throw Error(mesh.name+' skipped a potentially visible triangle at '+i/3);
    }
  }
  return {before,after};
}

test('portrait, overhead and returning views preserve every potentially visible triangle and skip repeated work',()=>{
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
  const scene=new T.Scene(),room=installTonPlayGramArena(scene,null);
  try {
    const mesh=room.group.getObjectByName('Terrace 1');
    const spy=vi.spyOn(mesh.geometry,'setDrawRange');
    const orbit=portrait([2.35,1.96,2.74],[0,.99,0]);
    const visible=check(scene,room,orbit);
    expect(visible.after).toBeGreaterThan(0);
    expect(visible.after).toBeLessThan(visible.before/3);
    scene.onBeforeRender(null,scene,orbit);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(check(scene,room,portrait([0,4,0],[0,0,0])).after).toBe(0);
    expect(check(scene,room,point(new T.OrthographicCamera(-1.5,1.5,2.5,-2.5,.01,45),
      [0,5,0],[0,0,0])).after).toBe(0);
    expect(check(scene,room,orbit)).toEqual(visible);
    room.group.rotation.y=.63;
    room.group.position.set(2.5,.22,-1.7);
    room.group.scale.setScalar(1.3);
    check(scene,room,orbit);
    expect(spy).toHaveBeenCalledTimes(5);
    check(scene,room,portrait([0,1.2,0],[0,4,-5]));
    scene.onBeforeRender(null,scene,new T.ArrayCamera());
    for(const child of room.group.children.filter(m=>m.isMesh)) {
      expect(child.geometry.drawRange).toEqual({start:0,count:Infinity});
      expect(child.geometry.index.version).toBe(0);
    }
  } finally {room.dispose();}
});

test('packed colours and UVs keep dark gradients, the unprinted texel and the ribbon gutter',()=>{
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null);
  const scene=new T.Scene(),room=installTonPlayGramArena(scene,null);
  try {
    const {position,color,uv}=scene.getObjectByName('Terrace 1').geometry.attributes;
    expect(position.array).toBeInstanceOf(Float32Array);
    for(const field of [color,uv]) {
      expect(field.array).toBeInstanceOf(Uint16Array);
      expect(field.normalized).toBe(true);
    }
    const shade=new T.Color(0x081729);
    for(const [i,value] of shade.toArray().entries())expect(Math.abs(color.getComponent(0,i)-value)).toBeLessThan(.000008);
    expect(Math.abs(uv.getX(0)*1024-5)).toBeLessThan(.008);
    expect(Math.abs(uv.getY(0)*512-507)).toBeLessThan(.008);
    const start=uv.array.findIndex((v,i)=>i%2===0 && v/65535>.01);
    expect(start).toBeGreaterThan(0);
    expect(Math.abs(uv.getX(start/2)-.016)*1024).toBeLessThan(.008);
  } finally {room.dispose();}
});

test('the four ribbon backgrounds share one lamp tile and redraw the latest score on re-entry',()=>{
  const gradient=()=>({addColorStop(){}});
  const lamps=[],strips=[],images=[];
  vi.stubGlobal('Image',class extends EventTarget {
    constructor(){super();images.push(this);}
  });
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(function(){
    const canvas=this;
    return this.ctx??=new Proxy({
      canvas,createLinearGradient:gradient,createRadialGradient:gradient,
      createPattern(tile,repeat){return {tile,repeat};},
      fillRect(x,y,w,h){
        if(w===2 && h===2)lamps.push([canvas.width,canvas.height,x,y]);
        if(w===1024 && h===128 && this.fillStyle.tile)strips.push(this.fillStyle);
      }
    },{get:(target,key)=>target[key]??(()=>{})});
  });
  const scene=new T.Scene();
  let score=1;
  const readout=vi.fn(show=>show('YOU',score,'RIVAL',1));
  const room=installTonPlayGramArena(scene,null,{readout});
  try {
    expect(lamps).toEqual([[8,8,0,0]]);
    expect(strips).toHaveLength(4);
    expect(strips.every(pattern=>pattern===strips[0] && pattern.repeat==='repeat')).toBe(true);
    scene.updateMatrixWorld(true);
    const art=scene.getObjectByName('Terrace 1').material.map;
    const version=art.version;
    const orbit=portrait([0,1.5,0],[0,1.5,-6]);
    const overhead=portrait([0,4,0],[0,0,0]);
    scene.onBeforeRender(null,scene,orbit);
    expect(art.version).toBe(version+1);
    for(score=2;score<9;score++)scene.onBeforeRender(null,scene,overhead);
    expect(readout).toHaveBeenCalledTimes(1);
    expect(art.version).toBe(version+1);
    scene.onBeforeRender(null,scene,orbit);
    expect(art.version).toBe(version+2);
    expect(readout).toHaveBeenCalledTimes(2);
    expect(images).toHaveLength(1);
  } finally {room.dispose();}
  // The old request has never loaded. A new venue must be able to retry
  // and a belated response from the old one must not stamp its artwork.
  const reopened=installTonPlayGramArena(scene,null);
  try {
    expect(images).toHaveLength(2);
    const art=scene.getObjectByName('Terrace 1').material.map;
    const version=art.version;
    images[0].dispatchEvent(new Event('load'));
    expect(art.version).toBe(version);
    images[1].dispatchEvent(new Event('load'));
    expect(art.version).toBe(version+1);
  } finally {reopened.dispose();}
});
