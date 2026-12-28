// The closed Blender source meshes already have the desired topology.
// Compress without simplification. Never rewrite the editable inputs.
import {MeshoptEncoder} from 'meshoptimizer';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';

const source='assets-source/tirana-urban/';
const review=JSON.parse(readFileSync(source+'square-review.json'));
const glb=readFileSync(source+'hotel-entrance.glb');
const offset=20+glb.readUInt32LE(12);
const doc=JSON.parse(glb.subarray(20,offset));
const data=glb.subarray(offset+8);
if(doc.buffers.length!==1||doc.images||doc.animations||doc.skins||doc.extensionsRequired)
  throw Error('Only the static, untextured Blender model is supported');
await MeshoptEncoder.ready;
const ext='EXT_meshopt_compression';
const chunks=[];
let length=0,triangles=0;
for(const [id,view] of doc.bufferViews.entries()){
  const owners=doc.accessors.filter(a=>a.bufferView===id);
  const a=owners[0];
  if(owners.length!==1 || a.byteOffset || a.sparse || view.byteStride)throw Error('Unexpected packing');
  const mode=view.target===34963?'TRIANGLES':'ATTRIBUTES';
  const byteStride=view.byteLength/a.count;
  if(mode==='TRIANGLES')triangles+=a.count/3;
  const start=view.byteOffset||0;
  const bytes=MeshoptEncoder.encodeGltfBuffer(data.subarray(start,start+view.byteLength),a.count,byteStride,mode,0);
  view.buffer=1;
  view.extensions={[ext]:{buffer:0,byteOffset:length,byteLength:bytes.length,byteStride,count:a.count,mode}};
  const pad=Buffer.alloc((4-bytes.length%4)%4);
  chunks.push(bytes,pad);
  length+=bytes.length+pad.length;
}
doc.extensionsUsed=[ext];doc.extensionsRequired=[ext];
doc.buffers=[{byteLength:length},{byteLength:data.length,extensions:{[ext]:{fallback:true}}}];
const owner=review.landmarks.find(w=>w.way==='236566876');
doc.scenes[doc.scene].extras={owner:owner.way,tileOriginXZ:review.tileOriginXZ,
  sourceMetadata:review.sourceMetadata,referenceDate:owner.date,reference:owner.reference};
const json=Buffer.from(JSON.stringify(doc)),padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
const header=Buffer.from(glb.subarray(0,20));
header.writeUInt32LE(28+padded.length+length,8);header.writeUInt32LE(padded.length,12);
const bin=Buffer.from(glb.subarray(offset,offset+8));bin.writeUInt32LE(length,0);
const packed=Buffer.concat([header,padded,bin,...chunks]);
if(packed.length>=glb.length)throw Error('Compression produced no saving');
const path='webapp/public/assets/tirana-streets/career-square/';
mkdirSync(path,{recursive:true});
writeFileSync(path+'hotel-entrance.glb',packed);
const manifest={triangles,inputBytes:glb.length,bytes:packed.length,
  sha256:createHash('sha256').update(packed).digest('hex'),...doc.scenes[doc.scene].extras};
writeFileSync(source+'hotel-entrance.json',JSON.stringify(manifest,null,2)+'\n');
console.log(manifest);
