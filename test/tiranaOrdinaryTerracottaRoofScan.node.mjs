import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../webapp/',import.meta.url);
const slope=await readFile(new URL('src/games/tirana-environment/yardRoofs.ts',root),'utf8');
const shader=await readFile(new URL('src/games/tirana-environment/terracottaRoofPhoto.ts',root),'utf8');
const expected=[
 ['ordinary-terracotta-roof-color-v1.webp','f878c12b7fb411674b2b44d2e693df53952500ad37e682bbc58d0436c12f27cd'],
 ['ordinary-terracotta-roof-response-v1.webp','ebb4e279b15c23f098d5ba3a7daf143ee799f8d74f82242f9f542c56e9a939a3']
];
test('official matched runtime map receipts are pinned lossless 512-square',async()=>{
 for(const [name,sha]of expected){
  const b=await readFile(new URL('public/assets/tirana-streets/environment/'+name,root));
  assert.equal(createHash('sha256').update(b).digest('hex'),sha);
  assert.equal(b.toString('ascii',12,16),'VP8L');assert.equal(b[20],0x2f);
  const info=b.readUInt32LE(21);assert.equal((info&0x3fff)+1,512);assert.equal(((info>>>14)&0x3fff)+1,512);
 }
});
test('scan restricted to existing pitched slope vertices, old texture and bump fallback retained',()=>{
 assert.match(slope,/uv\.push\(u\/1\.84,Math\.hypot\(h,p\[1\]-a\[1\]\)\/2\.48\);\s*slopeVertices\.push\(points\.length\/3-1\)/);
 assert.equal((slope.match(/slopeVertices\.push/g)||[]).length,1);
 assert.match(slope,/new Uint8Array\(points\.length\/3\)/);
 assert.match(slope,/geo\.setAttribute\('terracottaSlope',new T\.Uint8BufferAttribute\(slopeMask,1\)\)/);
 assert.match(slope,/map,bumpMap:map,bumpScale:\.012,roughness:\.91,vertexColors:true/);
 assert.match(shader,/roofPhotoWeight=step\(\.5,vTerracottaSlope\)\*terracottaPhotoReady/);
 assert.match(shader,/roofPhotoUv=vMapUv\*vec2\(1\.84\/4\.,2\.48\/4\.\)/);
 assert.match(shader,/roofSlopeNormal=normal;\s*#include <normal_fragment_maps>/);
});
test('pair loads on supported render only, validates both maps and disposes every resource',()=>{
 assert.match(shader,/caps\?\.isWebGL2!==true\|\|caps\.precision!=='highp'\|\|!Number\.isFinite\(caps\.maxTextures\)\|\|caps\.maxTextures<16/);
 assert.match(shader,/startOptionalStartupPair\(\[\s*\(\)=>load\(TERRACOTTA_ROOF_COLOR\),\(\)=>load\(TERRACOTTA_ROOF_RESPONSE\)/);
 assert.match(shader,/ai\?\.width!==TERRACOTTA_ROOF_SIZE\|\|ai\?\.height!==TERRACOTTA_ROOF_SIZE/);
 assert.match(shader,/color\.value=a;response\.value=b;ready\.value=1/);
 assert.match(shader,/gate\?\.cancel\(\)/);
 assert.match(shader,/color\.value\?\.dispose\(\);response\.value\?\.dispose\(\)/);
 assert.deepEqual(shader.match(/uniform sampler2D terracotta\w+;/g),['uniform sampler2D terracottaPhotoColor;','uniform sampler2D terracottaPhotoResponse;']);
});
