// Offline conversion of Tevy Dumpster v1 LOD2 to a self-contained plain GLB.
import {readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {dirname} from 'node:path';
import {deflateSync,crc32} from 'node:zlib';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error('Usage: node prepare-dumpster.mjs source.glb output.glb');
const require=createRequire(import.meta.url);
const bjs=require.resolve('three/examples/jsm/libs/basis/basis_transcoder.js');
const wrap={exports:{}};
new Function('require','module','exports','__dirname',await readFile(bjs,'utf8'))(require,wrap,wrap.exports,dirname(bjs));
const wasmBinary=await readFile(bjs.replace(/\.js$/,'.wasm'));
const basis=await wrap.exports({wasmBinary});
basis.initializeBasis();
await MeshoptDecoder.ready;

const raw=await readFile(input), jsonSize=raw.readUInt32LE(12);
if(raw.toString('ascii',0,4)!=='glTF'||raw.readUInt32LE(4)!==2)throw Error('Expected GLB v2');
const g=JSON.parse(raw.subarray(20,20+jsonSize)), bin=raw.subarray(28+jsonSize);
const chunks=[];
function pngChunk(type,data){
 const name=Buffer.from(type,'ascii'),r=Buffer.alloc(12+data.length);
 r.writeUInt32BE(data.length);name.copy(r,4);data.copy(r,8);r.writeUInt32BE(crc32(Buffer.concat([name,data])),8+data.length);return r;
}
function textureToPng(bytes){
 const k=new basis.KTX2File(bytes);
 try{
  if(!k.isValid()||!k.startTranscoding()||k.getFaces()!==1||k.getLayers()>1)throw Error('Invalid 2D Basis texture');
  const w=k.getWidth(),h=k.getHeight(),pixels=new Uint8Array(k.getImageTranscodedSizeInBytes(0,0,0,13));
  if(pixels.length!==w*h*4||!k.transcodeImage(pixels,0,0,0,13,0,-1,-1))throw Error('Basis transcode failed');
  const header=Buffer.alloc(13);header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;
  const scan=Buffer.alloc(h*(1+4*w));
  for(let y=0;y<h;y++)scan.set(pixels.subarray(y*w*4,(y+1)*w*4),y*(1+4*w)+1);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),pngChunk('IHDR',header),pngChunk('IDAT',deflateSync(scan,{level:9})),pngChunk('IEND',Buffer.alloc(0))]);
 }finally{k.close();k.delete();}
}
const images=new Map(g.images.map(i=>[i.bufferView,i]));
let offset=0;
for(const [i,v] of g.bufferViews.entries()){
 let data;
 const ext=v.extensions?.EXT_meshopt_compression;
 if(ext){
  if(ext.buffer!==0||ext.count*ext.byteStride!==v.byteLength)throw Error('Unexpected compressed view');
  data=Buffer.alloc(v.byteLength);
  MeshoptDecoder.decodeGltfBuffer(data,ext.count,ext.byteStride,bin.subarray(ext.byteOffset||0,(ext.byteOffset||0)+ext.byteLength),ext.mode,ext.filter);
  delete v.extensions.EXT_meshopt_compression;if(!Object.keys(v.extensions).length)delete v.extensions;
 }else{
  if(v.buffer!==0)throw Error('Unexpected external buffer');
  data=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);
 }
 const image=images.get(i);
 if(image){data=textureToPng(data);image.mimeType='image/png';}
 v.buffer=0;v.byteOffset=offset;v.byteLength=data.length;
 const pad=Buffer.alloc((4-data.length%4)%4);chunks.push(data,pad);offset+=data.length+pad.length;
}
for(const t of g.textures){t.source=t.extensions.KHR_texture_basisu.source;delete t.extensions.KHR_texture_basisu;if(!Object.keys(t.extensions).length)delete t.extensions;}
for(const k of ['extensionsRequired','extensionsUsed'])g[k]=g[k].filter(e=>e!=='KHR_texture_basisu'&&e!=='EXT_meshopt_compression');
g.buffers=[{byteLength:offset}];
const j=Buffer.from(JSON.stringify(g)),pad=Buffer.alloc((4-j.length%4)%4,32);
const h=Buffer.alloc(20),bh=Buffer.alloc(8);
h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+pad.length+offset,8);h.writeUInt32LE(j.length+pad.length,12);h.write('JSON',16);
bh.writeUInt32LE(offset);bh.write('BIN\0',4);
await writeFile(output,Buffer.concat([h,j,pad,bh,...chunks]));
