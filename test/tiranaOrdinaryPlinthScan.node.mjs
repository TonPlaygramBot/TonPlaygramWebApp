import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../webapp/',import.meta.url);
const shader=await readFile(new URL('src/games/tirana-neighbourhood/facadePhotomaterials.ts',root),'utf8');
const asset=(name)=>new URL('public/assets/tirana-streets/environment/'+name,root);
const expected=[
 ['ordinary-plaster-color-v1.webp','0de360516cb7918e4f5e6d8581e7989fafdacecccdcb04c0628a9c4fbd26926a'],
 ['ordinary-plaster-response-v1.webp','53cbdc5637042a11b318bf5804a117322e027edf1e2442da34d80d44c3fe6564'],
 ['ordinary-plaster-plinth-color-v2.webp','739f862f98aa53521cc73b62044df7a1424c3be5bb676d4d72f2a50d65585810'],
 ['ordinary-plaster-plinth-response-v2.webp','63920c98f84a4ddd0e5d714af78ae2d3cecca8d0216e6b3f48858e9488da1fc5']
];
test('versioned licensed atlas bytes are pinned and the v1 fallback is retained',async()=>{
 for(const [name,sha]of expected){const b=await readFile(asset(name));assert.equal(createHash('sha256').update(b).digest('hex'),sha);if(name.endsWith('v2.webp')){assert.equal(b.toString('ascii',12,16),'VP8L');assert.equal(b[20],0x2f);const info=b.readUInt32LE(21);assert.equal((info&0x3fff)+1,1024);assert.equal(((info>>>14)&0x3fff)+1,768)}}
});
test('new grain only uses the already gated ordinary anonymous plaster facade and original plinth paths',()=>{
 assert.match(shader,/bool ordinaryPlinth=cityOrdinaryPlinthReady>\.5 && useOrdinaryPlaster && !paintedPlaster &&/);
 assert.match(shader,/abs\(sourceFinish-4\.\)<\.5\|\|abs\(sourceFinish-6\.\)<\.5/);
 assert.equal((shader.match(/if\(ordinaryPlinth && !roomsOn && !entryFace\)/g)||[]).length,2);
 assert.match(shader,/packedFinish>=256\. && closeDetail>0\. && coverage<1\./);
 assert.match(shader,/streetBase && closeDetail>0\. && coverage<1\./);
 assert.match(shader,/\(1\.-grout\)\*frameClear/g);
});
test('no new facade sampler or geometry shader input; same atlas pair and protected fallback lifecycle',()=>{
 const sampler=shader.match(/uniform sampler2D city\w+;/g)||[];
 assert.deepEqual(sampler,['uniform sampler2D cityFacadeAtlas;','uniform sampler2D cityFacadeResponse;','uniform sampler2D cityOrdinaryPlasterColor;','uniform sampler2D cityOrdinaryPlasterResponse;']);
 assert.match(shader,/plinthWeight>\.001/);
 assert.match(shader,/plasterGate=installPlasterPair\(false\)/);
 assert.match(shader,/if\(ok\|\|dead\)return ok/);
 assert.match(shader,/a\.image\?\.width!==1024\|\|b\.image\?\.width!==1024/);
 assert.match(shader,/plasterGate\?\.cancel\(\)/);
});
