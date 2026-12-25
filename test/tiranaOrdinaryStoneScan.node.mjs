import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../webapp/src/games/tirana-neighbourhood/',import.meta.url);
const shader=await readFile(new URL('facadePhotomaterials.ts',root),'utf8');
const shell=await readFile(new URL('buildingShell.ts',root),'utf8');
const owner=await readFile(new URL('plainCivilianWall.mjs',root),'utf8');
test('stone material bit only for anonymous explicitly bare-stone owner, no roof or other layout change',()=>{
 assert.match(shell,/const stoneScanBit=reviewedStreetPanels&&wallFacade===12&&ordinaryBareStoneScanEligible\(b\)&&plainRecordedStoneWall\(b\)\?64:0/);
 assert.match(shell,/wallFacade\+weatherBits\+officeScanBit\+stoneScanBit/);
 assert.match(shell,/const roofFacade=facades \? sourceSurfaceClass\(b,true\):0/);
 assert.match(owner,/t\?\.\['building:material'\]==='stone'&&plainWallOwner\(b,true\)/);
 assert.match(owner,/HERO_IDS\.has\(id\).*COMPLETED_BUILDING_IDS\.has\(id\).*DEDICATED_ACCESS_BUILDING_IDS\.has\(id\)/);
 assert.match(shader,/t\['building:material'\]==='stone'&&t\.building!=='dormitory'/);
 assert.match(shader,/t\['building:colour'\]==null&&t\['building:color'\]==null/);
 assert.match(shader,/\*\(mod\(cityFacadeClass,16\.\)==12\. \|\| mod\(cityFacadeClass,16\.\)==3\. \? 0\. : 1\.\)/);
});
test('stone uses only existing v2 scan and retains authored tint/window mask/source roughness fallback',()=>{
 assert.match(shader,/abs\(sourceFinish-12\.\)<\.5 && abs\(vCityPlasterMode-1\.\)<\.5/);
 assert.match(shader,/cityOrdinaryPlinthReady>\.5 && taggedExterior && !plasterDoor/);
 assert.match(shader,/stoneMicroWeight=frameClear\*\(1\.-smoothstep\(\.001,\.06,plasterPane\)\)/);
 assert.match(shader,/vec2 scanUv=\(vec2\(16\.5,528\.5\)\+interior\*223\.\)\/atlasSize/);
 assert.match(shader,/clamp\(grain\/\.111313,\.48,1\.60\)/);
 assert.match(shader,/stoneMicroResponse=textureGrad\(cityOrdinaryPlasterResponse,scanUv,dx,dy\)\.rgb/);
 assert.deepEqual(shader.match(/uniform sampler2D city\w+;/g),['uniform sampler2D cityFacadeAtlas;','uniform sampler2D cityFacadeResponse;','uniform sampler2D cityOrdinaryPlasterColor;','uniform sampler2D cityOrdinaryPlasterResponse;']);
});
test('actual owner gate accepts generic bare stone and rejects named/protected/material variants',async()=>{
 const {plainRecordedStoneWall,plainCivilianWall}=await import(new URL('plainCivilianWall.mjs',root));
 const b={id:'generic-stone-qa',neighbourhood:true,p:[[0,0],[0,8],[8,8],[8,0]],h:9,tags:{building:'apartments','building:material':'stone'}};
 assert.equal(plainRecordedStoneWall(b),true);
 assert.equal(plainCivilianWall(b),false);
 for(const marker of [{name:'Example'},{part:true},{sourceBuildingId:1},{special:true},{minHeight:2},{tags:{...b.tags,building:'government'}},{tags:{...b.tags,amenity:'school'}},{tags:{...b.tags,'building:colour':'red'}},{tags:{...b.tags,shop:'yes'}},{tags:{...b.tags,'building:material':'metal'}}])assert.equal(plainRecordedStoneWall({...b,...marker}),false);
});
