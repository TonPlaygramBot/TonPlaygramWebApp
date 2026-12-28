// Reproducible, offline trials. No output path is accepted. The legacy
// optimizer overwrites its input, so it can only receive a disposable copy.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {MeshoptEncoder} from 'meshoptimizer';
import {PerspectiveCamera, Vector3} from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {buildArenaChair} from '../../src/games/shared/arenaFurniture.js';
import {duelTableFit} from '../../src/games/chess/duelTableFit.js';
import {ARENA_CAMERA_DEFAULTS} from '../../src/utils/arenaCameraConfig.js';

const legacy = fileURLToPath(new URL('../optimize-tirana-glb.mjs', import.meta.url));
const city = new URL('../../public/assets/tirana-streets/neighbourhood/completion-449517261.glb', import.meta.url);
const width=720, height=1280;
// CheckersBattleRoyal.jsx, default octagon and the opponent's club chair.
const scale=.48*.68, unit=.75*scale;
const floor=-.44-.012*unit, table=(.98-.4+.05)*unit+.15*.09*unit*1.02*scale;
const fit=duelTableFit(table,floor);
async function chairGLB() {
  const {chairTemplate:seat}=buildArenaChair({style:'club',...fit.chair(.9,.9*.93)});
  // GLB comparisons use the original float normals. Report the actual live
  // chair buffer footprint separately from this diagnostic export.
  let baseline=0, live=0;
  for (const {geometry:g} of seat.children) {
    const size=()=>g.index.array.byteLength+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0);
    live+=size();
    g.deleteAttribute('normal');
    g.computeVertexNormals();
    baseline+=size();
  }
  console.log('chair geometry bytes', {baseline,live});
  seat.scale.set(.9,.9*.93,.9);
  seat.position.set(0,floor,-fit.distance(.62/2,false));
  // GLTFExporter converts a Blob to an ArrayBuffer through this browser API.
  globalThis.FileReader ??= class {
    async readAsArrayBuffer(blob) {
      this.result=await blob.arrayBuffer();
      this.onloadend();
    }
  };
  const bytes=await new GLTFExporter().parseAsync(seat,{binary:true});
  return Buffer.from(bytes);
}
function cameraFor(id,far) {
  if (id==='city') {
    const camera=new PerspectiveCamera(74,width/height,.15,3600);
    camera.position.set(0,1.65,far?175:62);
    camera.lookAt(0,8,0);
    return camera;
  }
  const {fov,near,far:limit}=ARENA_CAMERA_DEFAULTS;
  const portrait=2*Math.atan(Math.tan(fov*Math.PI/360)*Math.max(1,(9/14)/(width/height)))*180/Math.PI;
  const camera=new PerspectiveCamera(portrait,width/height,near,limit);
  if(far) {
    camera.position.set(0,table+9.2*scale*1.06,.001);
    camera.lookAt(0,table,0);
  } else {
    camera.position.set(0,table+2.05*scale,2.6*unit*.98*1.06);
    camera.lookAt(0,table+.8*scale,0);
  }
  return camera;
}

// Rasterize coverage at pixel centres. This compares the isolated silhouette,
// including holes, without claiming to measure lighting or GPU frame times.
function coverage(scene,camera) {
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const mask=new Uint8Array(width*height);
  scene.traverse(node=>{
    if(!node.isMesh)return;
    const {index, attributes:{position}}=node.geometry;
    const points=Array.from({length:position.count},(_,i)=>{
      const p=new Vector3().fromBufferAttribute(position,i).applyMatrix4(node.matrixWorld).project(camera);
      assert.ok(p.z>=-1 && p.z<=1);
      return {x:(p.x+1)*width/2-.5, y:(p.y+1)*height/2-.5};
    });
    for(let i=0;i<index.count;i+=3) {
      const a=points[index.getX(i)],b=points[index.getX(i+1)],c=points[index.getX(i+2)];
      const maxX=Math.min(width-1,Math.max(a.x,b.x,c.x));
      const minX=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x)));
      const maxY=Math.min(height-1,Math.max(a.y,b.y,c.y));
      const minY=Math.max(0,Math.ceil(Math.min(a.y,b.y,c.y)));
      const abX=b.x-a.x,abY=b.y-a.y,acX=c.x-a.x,acY=c.y-a.y;
      const det=abX*acY-abY*acX;
      if(!det)continue;
      for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++) {
        const s=((x-a.x)*acY-(y-a.y)*acX)/det;
        const t=((y-a.y)*abX-(x-a.x)*abY)/det;
        if(s>=0 && t>=0 && s+t<=1)mask[x+y*width]=1;
      }
    }
  });
  return mask;
}

const jsonOf = bytes=>JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
// This trial targets just these two static fixtures. Require a tightly packed,
// standalone view per accessor. INDICES keeps even triangle corner order.
function pack(bytes) {
  const doc=jsonOf(bytes), bin=bytes.subarray(28+bytes.readUInt32LE(12));
  const ext='EXT_meshopt_compression';
  const chunks=[];
  let offset=0;
  assert.equal(doc.buffers.length,1);
  assert.equal(doc.bufferViews.length,doc.accessors.length);
  for(const a of doc.accessors) {
    const v=doc.bufferViews[a.bufferView], start=v.byteOffset||0;
    const mode=a.type==='SCALAR'?'INDICES':'ATTRIBUTES';
    const byteStride=v.byteLength/a.count;
    assert.ok(!v.extensions && (!v.byteStride || v.byteStride===byteStride) && !a.byteOffset && !a.sparse && Number.isInteger(byteStride));
    const out=MeshoptEncoder.encodeGltfBuffer(bin.subarray(start,start+v.byteLength),a.count,byteStride,mode,0);
    v.buffer=1;
    v.extensions={[ext]:{buffer:0,byteOffset:offset,byteLength:out.length,byteStride,count:a.count,mode}};
    const pad=Buffer.alloc((4-out.length%4)%4);
    chunks.push(out,pad);
    offset+=out.length+pad.length;
  }
  doc.buffers[0].extensions={[ext]:{fallback:true}};
  doc.buffers.unshift({byteLength:offset});
  (doc.extensionsUsed??=[]).push(ext);
  (doc.extensionsRequired??=[]).push(ext);
  const raw=Buffer.from(JSON.stringify(doc));
  const json=Buffer.concat([raw,Buffer.alloc((4-raw.length%4)%4,32)]);
  const header=Buffer.from(bytes.subarray(0,20));
  header.writeUInt32LE(28+json.length+offset,8);
  header.writeUInt32LE(json.length,12);
  const chunk=Buffer.alloc(8);
  chunk.writeUInt32LE(offset);
  chunk.write('BIN',4);
  return Buffer.concat([header,json,chunk,...chunks]);
}

async function measure(bytes) {
  const buffer=Uint8Array.from(bytes).buffer;
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const times=[];
  let model;
  for(let n=0;n<11;n++) {
    const start=performance.now();
    model=await loader.parseAsync(buffer,'');
    if(n>=2)times.push(performance.now()-start);
  }
  const triangles=model.parser.json.meshes.flatMap(m=>m.primitives)
    .reduce((sum,p)=>sum+model.parser.json.accessors[p.indices].count/3,0);
  return {scene:model.scene, bytes:bytes.length, triangles, medianMs:+times.sort((a,b)=>a-b)[4].toFixed(3)};
}

function verify(original,output) {
  const before=jsonOf(original), after=jsonOf(output);
  for(const key of ['nodes','scenes','materials'])assert.deepEqual(after[key],before[key]);
  assert.equal(after.meshes.length,before.meshes.length);
  for(const [i,{name,primitives}] of before.meshes.entries()) {
    const match=after.meshes[i];
    assert.equal(match.name,name);
    assert.deepEqual(match.primitives.map(p=>p.material),primitives.map(p=>p.material));
    assert.deepEqual(match.primitives.map(p=>Object.keys(p.attributes)),primitives.map(p=>Object.keys(p.attributes)));
  }
}

await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready]);
const temp=await mkdtemp(join(tmpdir(),'static-models-'));
try {
  for (const [id,original] of [['city',await readFile(city)],['chair',await chairGLB()]]) {
    if(process.argv[2] && process.argv[2]!==id)continue;
    const doc=jsonOf(original);
    assert.ok(!doc.skins && !doc.animations && !doc.images);
    assert.ok(doc.meshes.every(m=>m.primitives.every(p=>!p.targets && (p.mode??4)===4)));
    const base=await measure(original);
    const path=join(temp,id+'.glb');
    await writeFile(path,original);
    execFileSync(process.execPath,[legacy,path,String(Math.floor(base.triangles/2))]);
    const cameras=[false,true].map(far=>cameraFor(id,far));
    const masks=cameras.map(camera=>coverage(base.scene,camera));
    console.log(id,'original',base.bytes,base.triangles,base.medianMs,'pixels',masks.map(m=>m.reduce((a,b)=>a+b)));
    for(const [label,bytes] of [['lod',await readFile(path)],['packed',pack(original)]]) {
      verify(original,bytes);
      const {scene,...metrics}=await measure(bytes);
      if(label==='packed') {
        base.scene.traverse(node=>{
          if(!node.isMesh)return;
          const g=scene.getObjectByName(node.name).geometry;
          assert.deepEqual(g.index.array,node.geometry.index.array);
          for(const [name,attr] of Object.entries(node.geometry.attributes))assert.deepEqual(g.attributes[name].array,attr.array);
        });
      }
      const changedPixels=cameras.map((camera,i)=>coverage(scene,camera).reduce((n,p,j)=>n+(p!==masks[i][j]),0));
      console.log(id,label,{...metrics,changedPixels});
    }
  }
} finally {
  await rm(temp,{recursive:true,force:true});
}
