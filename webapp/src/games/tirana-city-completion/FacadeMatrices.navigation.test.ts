// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {expect,it} from 'vitest';
import * as T from 'three';
import {WebGLAttributes} from 'three/src/renderers/webgl/WebGLAttributes.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {FacadeMatrices} from './FacadeMatrices';
import type {FacadeBay} from './facadeCore.mjs';

const bays:FacadeBay[]=Array.from({length:320},(_,i)=>({
  x:i*2.6-110,y:6.4+3.2*(i%5),z:13+i%7,yaw:i*.023,model:'window_bay',buildingId:String(i)
}));
const transform=(bay:FacadeBay)=>new T.Matrix4().makeRotationY(bay.yaw).setPosition(bay.x,bay.y,bay.z);
function apply(batch:FacadeMatrices,ordered:FacadeBay[]){
  for(const bay of ordered)batch.add(bay,transform(bay));
  batch.flush();
}
function range(mesh:T.InstancedMesh){
  return mesh.instanceMatrix.updateRanges.reduce((sum,span)=>sum+span.count*4,0);
}

it('updates only changed slots, retaining any writes pending from a skipped draw',()=>{
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),900);
  const batch=new FacadeMatrices([mesh]);
  const active=bays.slice(0,10);
  apply(batch,active);
  expect(range(mesh)).toBe(10*64);
  mesh.instanceMatrix.clearUpdateRanges();
  const version=mesh.instanceMatrix.version;
  apply(batch,active);
  expect(mesh.instanceMatrix.version).toBe(version);
  expect(range(mesh)).toBe(0);
  active[2]=bays[12];
  apply(batch,active);
  expect(mesh.instanceMatrix.updateRanges).toEqual([{start:32,count:16}]);
  active[4]=bays[14];
  apply(batch,active); // renderer has not consumed slot 2 yet
  expect(mesh.instanceMatrix.updateRanges).toEqual([{start:32,count:48}]);
  apply(batch,active.slice(0,4));
  expect(mesh.count).toBe(4);
  apply(batch,[]);
  expect(mesh.visible).toBe(false);
  apply(batch,active);
  expect(mesh.visible).toBe(true);
  expect(range(mesh)).toBe(10*64);
  const matrix=new T.Matrix4();
  for(let i=0;i<active.length;i++){
    mesh.getMatrixAt(i,matrix);
    expect(matrix.elements).toEqual(transform(active[i]).elements.map(Math.fround));
  }
});

it('populates replacement Blender parts and preserves their local transforms after reordering',async()=>{
  const bytes=await readFile(new URL('../../../public/assets/tirana-streets/completion/city-completion-kit.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  scene.updateMatrixWorld(true);
  const parts:T.Mesh[]=[];
  scene.traverse(node=>{if(node instanceof T.Mesh && node.name.startsWith('window_bay__'))parts.push(node);});
  expect(parts.length).toBeGreaterThan(1);
  const batch=new FacadeMatrices(parts.map(m=>new T.InstancedMesh(m.geometry,m.material,900)),parts.map(m=>m.matrixWorld.clone()));
  // Use Three's own buffer writer with a recording GL sink. Include the
  // initial bufferData path, which handles update ranges differently.
  let bytesWritten=0;
  const gl={
    createBuffer(){return {};},bindBuffer(){},
    bufferData(_target:number,data:Float32Array){bytesWritten+=data.byteLength;},
    bufferSubData(_target:number,_offset:number,data:Float32Array,_start?:number,count=data.length){
      bytesWritten+=count*data.BYTES_PER_ELEMENT;
    }
  };
  const gpu=new WebGLAttributes(gl as unknown as WebGL2RenderingContext);
  const write=()=>{
    bytesWritten=0;
    for(const m of batch.parts)gpu.update(m.instanceMatrix,34962);
    return bytesWritten;
  };
  const order=bays.slice();
  apply(batch,order);
  const full=write();
  expect(full).toBe(parts.length*900*64);
  for(const m of batch.parts)expect(m.count).toBe(320);
  apply(batch,order);
  expect(write()).toBe(0);
  [order[20],order[21]]=[order[21],order[20]];
  apply(batch,order);
  expect(write()).toBe(parts.length*2*64);
  // Former behaviour requested a full update every time.
  for(const m of batch.parts)m.instanceMatrix.needsUpdate=true;
  expect(write()).toBe(full);
  const actual=new T.Matrix4();
  for(const [k,m] of batch.parts.entries()){
    for(let i=0;i<order.length;i++){
      m.getMatrixAt(i,actual);
      const reference=transform(order[i]).multiply(parts[k].matrixWorld);
      expect(actual.elements).toEqual(reference.elements.map(Math.fround));
    }
  }
});
