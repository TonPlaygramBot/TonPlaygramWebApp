import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../webapp/',import.meta.url);
const shader=await readFile(new URL('src/games/tirana-neighbourhood/facadePhotomaterials.ts',root),'utf8');
const asset=name=>new URL('public/assets/tirana-streets/environment/'+name,root);
const expected=[
 ['ordinary-plaster-plinth-color-v2.webp','739f862f98aa53521cc73b62044df7a1424c3be5bb676d4d72f2a50d65585810'],
 ['ordinary-plaster-plinth-response-v2.webp','63920c98f84a4ddd0e5d714af78ae2d3cecca8d0216e6b3f48858e9488da1fc5'],
 ['ordinary-facade-finish-color-v3.webp','111e8dad7d3ef83bb3d5e14a559862cc92e58e82cc2659518d0e4fab207e2acb'],
 ['ordinary-facade-finish-response-v3.webp','fb57b0164c9cd375acf8361294becde8237b437773ccbe5c98346748bb056e4b']
];
test('v3 and v2 paired atlases pinned, identical physical dimensions and valid lossless WebP',async()=>{
 for(const [name,sha]of expected){const b=await readFile(asset(name));assert.equal(createHash('sha256').update(b).digest('hex'),sha);assert.equal(b.toString('ascii',12,16),'VP8L');assert.equal(b[20],0x2f);const h=b.readUInt32LE(21);assert.equal((h&0x3fff)+1,1024);assert.equal(((h>>>14)&0x3fff)+1,768);}
});
test('only already eligible ordinary anonymous upper red and ochre clay faces, no new sampler',()=>{
 assert.match(shader,/bool ordinaryFired=cityOrdinaryFiredReady>\.5 && useOrdinaryPlaster && !paintedPlaster/);
 assert.match(shader,/if\(ordinaryFired && !roomsOn && !entryFace\)/);
 assert.match(shader,/if\(style<\.5\|\|\(style>1\.5&&style<2\.5\)\)/);
 assert.match(shader,/frameClear\*\(1\.-joint\)\*\(1\.-protect\)\*\(1\.-smoothstep\(18\.,42\.,length\(vViewPosition\)\)\)/);
 assert.match(shader,/float repeatsY=style<\.5\?5\.1:8\.5/);
 assert.deepEqual(shader.match(/uniform sampler2D city\w+;/g),['uniform sampler2D cityFacadeAtlas;','uniform sampler2D cityFacadeResponse;','uniform sampler2D cityOrdinaryPlasterColor;','uniform sampler2D cityOrdinaryPlasterResponse;']);
});
test('new pair must be ready together; fall back to prior granite and then prior plaster, honour cancellation',()=>{
 assert.match(shader,/installPlasterPair\(true,true\)/);
 assert.match(shader,/plasterGate=installPlasterPair\(true\);\s*const granite=await plasterGate\.ready;\s*if\(granite\|\|dead\)return granite;\s*plasterGate=installPlasterPair\(false\)/);
 assert.match(shader,/plasterGate\?\.cancel\(\)/);
 assert.match(shader,/firedReady\.value=fired\?1:0/);
});
