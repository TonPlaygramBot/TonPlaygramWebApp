import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../webapp/',import.meta.url);
const shader=await readFile(new URL('src/games/tirana-neighbourhood/facadePhotomaterials.ts',root),'utf8');
const asset=name=>new URL('public/assets/tirana-streets/environment/'+name,root);
const expected=[
 ['ordinary-facade-finish-color-v4.webp','448828727a063619f490275ead45a859099420d34686c8fdb4b4b6efce40c9a1'],
 ['ordinary-facade-finish-response-v4.webp','dabf2d8ea2f1960f8c10d1980195b750a5624b75815e60fdc9546b96fe98b5af']
];
test('v4 atlas pair exact pinned bytes, same 1024x768 lossless dimensions as v3',async()=>{
 for(const [name,sha]of expected){const b=await readFile(asset(name));assert.equal(createHash('sha256').update(b).digest('hex'),sha);assert.equal(b.toString('ascii',12,16),'VP8L');assert.equal(b[20],0x2f);const h=b.readUInt32LE(21);assert.equal((h&0x3fff)+1,1024);assert.equal(((h>>>14)&0x3fff)+1,768);}
});
test('only ordinary previously eligible exposed blue and sage upper face interiors receive the scans',()=>{
 assert.match(shader,/if\(cityOrdinaryPanelReady>\.5 && ordinaryFired && !roomsOn && !entryFace\)/);
 assert.match(shader,/if\(abs\(style-1\.\)<\.5\|\|abs\(style-3\.\)<\.5\)/);
 assert.match(shader,/frameClear\*\(1\.-joint\)\*\(1\.-protect\)\*\(1\.-smoothstep\(18\.,42\.,length\(vViewPosition\)\)\)/);
 assert.deepEqual(shader.match(/uniform sampler2D city\w+;/g),['uniform sampler2D cityFacadeAtlas;','uniform sampler2D cityFacadeResponse;','uniform sampler2D cityOrdinaryPlasterColor;','uniform sampler2D cityOrdinaryPlasterResponse;']);
});
test('v4 pair is atomic with v3, v2, and v1 independent fallbacks; canceled loads cannot bind',()=>{
 assert.match(shader,/installPlasterPair\(true,true,true\)/);
 assert.match(shader,/plasterGate=installPlasterPair\(true,true\);\s*const fired=await plasterGate\.ready;\s*if\(fired\|\|dead\)return fired;/);
 assert.match(shader,/plasterGate=installPlasterPair\(true\);\s*const granite=await plasterGate\.ready;\s*if\(granite\|\|dead\)return granite;\s*plasterGate=installPlasterPair\(false\)/);
 assert.match(shader,/panelScanReady\.value=panels\?1:0/);
 assert.match(shader,/plasterGate\?\.cancel\(\)/);
});
