import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {test} from 'node:test';
import {auditCityAssets,readAssetMetrics} from './audit-tirana-glb.mjs';
function makeGlb(doc){
  const json=Buffer.from(JSON.stringify({asset:{version:'2.0'},...doc}));
  const padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,0x20)]);
  const h=Buffer.alloc(20);h.writeUInt32LE(0x46546c67,0);h.writeUInt32LE(2,4);
  h.writeUInt32LE(h.length+padded.length,8);h.writeUInt32LE(padded.length,12);h.writeUInt32LE(0x4e4f534a,16);
  return Buffer.concat([h,padded]);
}
const fixture={accessors:[{count:12},{count:5}],meshes:[{primitives:[
  {indices:0,attributes:{POSITION:1}},{mode:5,attributes:{POSITION:1}},{mode:1,attributes:{POSITION:1}}
]}],images:[{uri:'colour.png'}],textures:[{source:0}],extensionsUsed:['KHR_mesh_quantization']};
test('counts indexed triangles, triangle strips and ignores line primitives',async()=>{
  const root=await mkdtemp(join(tmpdir(),'tirana-asset-audit-'));
  try {
    const p=join(root,'asset.glb');await writeFile(p,makeGlb(fixture));
    const a=await readAssetMetrics(p);
    assert.equal(a.triangles,7);assert.equal(a.primitives,3);assert.equal(a.textures,1);
    assert.deepEqual(a.externals,['colour.png']);assert.equal(a.sha256.length,64);
  } finally { await rm(root,{recursive:true,force:true}); }
});
test('flags incomplete binaries, missing group and budgets without counting a broken GLB',async()=>{
  const root=await mkdtemp(join(tmpdir(),'tirana-asset-audit-'));
  try {
    const street=join(root,'street');await mkdir(street);
    await writeFile(join(street,'a-invalid.glb'),Buffer.from([1,2,3]));
    await writeFile(join(street,'b-oversize.glb'),makeGlb(fixture));
    await writeFile(join(street,'c-ignore.png'),Buffer.from([0]));
    await writeFile(join(street,'d-embedded.gltf'),JSON.stringify({asset:{version:'2.0'},
      accessors:[{count:9}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{uri:'data:application/octet-stream;base64,AAAA'}]}));
    const report=await auditCityAssets(root,{groups:['street','forest'],maxBytes:100,maxTriangles:5});
    assert.deepEqual(report.assets.map(a=>a.flags),[['invalid'],['size','geometry','external-dependencies'],['size'],['missing-group']]);
    await assert.rejects(auditCityAssets(root,{groups:['../forest']}),/Invalid group/);
  } finally { await rm(root,{recursive:true,force:true}); }
});
