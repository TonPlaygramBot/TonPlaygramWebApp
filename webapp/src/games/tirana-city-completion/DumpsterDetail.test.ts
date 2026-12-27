// @vitest-environment node
import {readFile} from 'node:fs/promises';
import {expect,test,vi} from 'vitest';
import {Box3,InstancedMesh,Matrix4,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DUMPSTER_BIN_URL,DUMPSTER_DETAIL,LitterBinDetail} from './LitterBinDetail';
import {CITY_COMPLETION} from './data.mjs';
test('actual licensed bin loads without extra decoders, fits legacy clearance, and stays capped',async()=>{
 vi.stubGlobal('self',globalThis);vi.stubGlobal('createImageBitmap',async()=>({width:256,height:256,close(){}}));
 const bytes=await readFile(new URL('../../../public'+DUMPSTER_BIN_URL,import.meta.url));
 const spy=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(async function(this:GLTFLoader,url){
  expect(url).toBe(DUMPSTER_BIN_URL);return this.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length) as ArrayBuffer,'');
 });
 const layer=new LitterBinDetail(DUMPSTER_DETAIL),viewer={x:0,z:0};
 const points=Array.from({length:21},(_,i)=>({x:0,z:i===20?48:i+1,y:3,yaw:0}));
 try{
  expect(layer.update(points,viewer,false).size).toBe(0);
  await spy.mock.results[0].value;
  const chosen=layer.update(points,viewer,false);
  expect(chosen.size).toBe(16);expect(chosen.has(points[20])).toBe(false);
  expect(layer.group.children).toHaveLength(1); // all three primitives share the same material
  const box=new Box3(), m=new Matrix4();
  for(const o of layer.group.children as InstancedMesh[]){
   o.getMatrixAt(0,m);o.geometry.computeBoundingBox();
   box.union(o.geometry.boundingBox!.clone().applyMatrix4(m));
   expect(o.count).toBe(16);
  }
  const size=box.getSize(new Vector3());
  expect(size.x).toBeCloseTo(1.56,2);expect(size.y).toBeCloseTo(1.285,2);expect(size.z).toBeCloseTo(.99,2);
  expect(box.min.y).toBeCloseTo(3.015,2);
  layer.update(points,viewer,false,new Map([[points[0],.23]]));
  box.makeEmpty();
  for(const mesh of layer.group.children as InstancedMesh[]){
   mesh.getMatrixAt(0,m);
   box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(m));
  }
  expect(box.min.y).toBeCloseTo(.23,3);
  expect(layer.update(points,viewer,true).size).toBe(0);
  expect(CITY_COMPLETION.fixtures.filter(p=>p.kind==='waste_container')).toHaveLength(600);
 }finally{layer.dispose();spy.mockRestore();vi.unstubAllGlobals();}
});

test('blue paint variant leaves all other embedded GLB buffer views unchanged',async()=>{
 const original=await readFile(new URL('../../../public/assets/tirana-streets/city-realism/dumpster-detail.glb',import.meta.url));
 const changed=await readFile(new URL('../../../public'+DUMPSTER_BIN_URL,import.meta.url));
 function parse(b:Buffer){const n=b.readUInt32LE(12);return {json:JSON.parse(b.toString('utf8',20,20+n)),bin:b.subarray(28+n)};}
 const a=parse(original),b=parse(changed);
 const av=a.json.bufferViews,bv=b.json.bufferViews;
 expect(av.length).toBe(bv.length);
 const view=(x:typeof a,i:number)=>x.bin.subarray(x.json.bufferViews[i].byteOffset,x.json.bufferViews[i].byteOffset+x.json.bufferViews[i].byteLength);
 for(let i=0;i<av.length;i++)if(i!==1)expect(view(b,i).equals(view(a,i))).toBe(true);
 expect(view(b,1).equals(view(a,1))).toBe(false);
 expect(b.json.accessors).toEqual(a.json.accessors);expect(b.json.meshes).toEqual(a.json.meshes);expect(b.json.materials).toEqual(a.json.materials);expect(b.json.nodes).toEqual(a.json.nodes);
});
