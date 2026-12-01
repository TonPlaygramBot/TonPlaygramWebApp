import { createReadStream } from 'node:fs';
import { open, readdir } from 'node:fs/promises';
import { resolve, relative, join, sep, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const MAGIC = 0x46546c67, JSON_CHUNK = 0x4e4f534a;
const TRIANGLES = 4, STRIP = 5, FAN = 6;
function triangleCount(doc, p) {
  const mode=p.mode??TRIANGLES;
  if (![TRIANGLES,STRIP,FAN].includes(mode)) return 0;
  const count=doc.accessors?.[p.indices??p.attributes?.POSITION]?.count;
  if (!Number.isSafeInteger(count)||count<0) throw new Error('Invalid geometry accessor');
  return mode===TRIANGLES ? Math.floor(count/3) : Math.max(0,count-2);
}
async function readExactly(file, bytes, position=0) {
  const data=Buffer.alloc(bytes);
  for(let offset=0;offset<bytes;){
    const {bytesRead}=await file.read(data,offset,bytes-offset,position+offset);
    if(!bytesRead)throw new Error('Incomplete GLB chunk');
    offset+=bytesRead;
  }
  return data;
}
export async function readAssetMetrics(path) {
  const file=await open(path,'r');
  let bytes,doc;
  try {
    bytes=(await file.stat()).size;
    if(extname(path).toLowerCase()==='.gltf'){
      if(bytes>8*1024*1024)throw new Error('glTF metadata exceeds 8 MiB');
      doc=JSON.parse((await readExactly(file,bytes)).toString('utf8'));
    }else{
      const header=await readExactly(file,20);
      const jsonBytes=header.readUInt32LE(12);
      if(header.readUInt32LE(0)!==MAGIC||header.readUInt32LE(4)!==2||header.readUInt32LE(8)!==bytes||
         header.readUInt32LE(16)!==JSON_CHUNK||jsonBytes%4||jsonBytes>Math.min(8*1024*1024,bytes-20))
        throw new Error('Invalid glTF 2.0 binary header');
      doc=JSON.parse((await readExactly(file,jsonBytes,20)).toString('utf8'));
    }
    if(doc.asset?.version!=='2.0') throw new Error('Missing glTF 2.0 asset metadata');
  } finally { await file.close(); }
  let triangles=0,primitives=0;
  for(const m of doc.meshes??[]) for(const p of m.primitives??[]){
    triangles+=triangleCount(doc,p);primitives++;
  }
  const externals=[...(doc.buffers??[]),...(doc.images??[])]
    .filter(entry=>entry.uri&&!entry.uri.startsWith('data:')).map(e=>e.uri);
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(path)) hash.update(chunk);
  return {bytes,triangles,primitives,meshes:doc.meshes?.length??0,materials:doc.materials?.length??0,
    textures:doc.textures?.length??0,externals,extensions:[...(doc.extensionsUsed??[])].sort(),sha256:hash.digest('hex')};
}
const GROUPS=['facade-modules','city-realism','detail-kit','environment','neighbourhood','completion','city-mobility'];
async function collect(dir) {
  const out=[];
  for(const sub of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,sub.name);
    if(sub.isDirectory())out.push(...await collect(path));
    if(sub.isFile()&&['.glb','.gltf'].includes(extname(sub.name).toLowerCase()))out.push(path);
  }
  return out;
}
/** Counts refer to asset geometry, not instances, GPU memory, or a live render. */
export async function auditCityAssets(root, {groups=GROUPS,maxBytes=2_000_000,maxTriangles=22_000}={}){
  if(!Number.isSafeInteger(maxBytes)||maxBytes<1||!Number.isSafeInteger(maxTriangles)||maxTriangles<1)throw new Error('Invalid audit budget');
  const rows=[];
  for(const group of groups){
    if(group.includes('/')||group.includes('\\')||!/^[-a-z0-9]+$/i.test(group))throw new Error('Invalid group');
    try {
      for(const path of (await collect(join(root,group))).sort()){
        const name=relative(root,path).split(sep).join('/');
        try {
          const m=await readAssetMetrics(path),flags=[];
          if(m.bytes>maxBytes)flags.push('size');
          if(m.triangles>maxTriangles)flags.push('geometry');
          if(m.externals.length)flags.push('external-dependencies');
          if(!m.triangles)flags.push('no-triangle-geometry');
          rows.push({group,path:name,...m,flags});
        } catch(error){rows.push({group,path:name,flags:['invalid'],error:error.code??error.message});}
      }
    } catch(error){if(error.code!=='ENOENT')throw error;rows.push({group,path:group,flags:['missing-group']});}
  }
  return {schema:1,maxBytes,maxTriangles,groups:[...groups],assets:rows};
}
const invoked=process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href;
if(invoked){
  const args=process.argv.slice(2);
  const strict=args.includes('--strict');
  const root=resolve(args.find(v=>!v.startsWith('--'))??'webapp/public/assets/tirana-streets');
  const report=await auditCityAssets(root);
  console.log(JSON.stringify(report,null,2));
  if(!report.assets.length||report.assets.some(r=>r.flags.includes('invalid'))||
      (strict&&report.assets.some(r=>r.flags.length)))process.exitCode=1;
}
