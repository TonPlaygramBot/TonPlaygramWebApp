import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../webapp/src/games/tirana-neighbourhood/',import.meta.url);
const shader=await readFile(new URL('facadePhotomaterials.ts',root),'utf8');
const shell=await readFile(new URL('buildingShell.ts',root),'utf8');
const owner=await readFile(new URL('plainCivilianWall.mjs',root),'utf8');
test('bare brick scan bit only on existing anonymous reviewed-enabled wall branch, no roof or collision change',()=>{
 assert.match(shell,/reviewedStreetPanels&&wallFacade===1&&ordinaryBareBrickScanEligible\(b\)&&plainRecordedBrickWall\(b\)\?64:0/);
 assert.match(shell,/const roofFacade=facades \? sourceSurfaceClass\(b,true\):0/);
 assert.match(owner,/plainWallOwner\(b, recordedBrick=false\)/);
 assert.match(owner,/HERO_IDS\.has\(id\).*COMPLETED_BUILDING_IDS\.has\(id\).*DEDICATED_ACCESS_BUILDING_IDS\.has\(id\)/);
 assert.match(owner,/t\?\.\['building:material'\]==='brick'&&plainWallOwner\(b,true\)/);
 assert.match(shader,/return !!b\.neighbourhood&&recordedOrdinaryMasonryEligible\(b\)/);
 assert.match(shader,/t\['building:material'\]==='brick'&&t\.building!=='dormitory'/);
 assert.match(shader,/t\['building:colour'\]==null&&t\['building:color'\]==null/);
 assert.match(shader,/!CIVIC_EXTERIORS\.has\(String\(b\.id\)\)/);
 assert.match(shader,/vCityWallWeather = mod\(cityFacadeClass,16\.\)==9\. \|\| mod\(cityFacadeClass,16\.\)==1\. \? 0\./);
});
test('only old photographed brick face pixels, window margins protected, reuse exact scanned v3/v4 maps',()=>{
 assert.match(shader,/abs\(sourceFinish-1\.\)<\.5 && abs\(vCityPlasterMode-1\.\)<\.5 && cityOrdinaryFiredReady>\.5/);
 assert.match(shader,/float face=smoothstep\(\.19,\.29,photo\.r-photo\.g\)\*smoothstep\(\.13,\.24,photoLuma\)/);
 assert.match(shader,/frameClear\*\(1\.-smoothstep\(\.001,\.06,plasterPane\)\)/);
 assert.match(shader,/vec3 scanned=textureGrad\(cityOrdinaryPlasterColor,grainUv,dx,dy\)\.rgb/);
 assert.match(shader,/brickMicroResponse=textureGrad\(cityOrdinaryPlasterResponse,grainUv,dx,dy\)\.rgb/);
 assert.deepEqual(shader.match(/uniform sampler2D city\w+;/g),['uniform sampler2D cityFacadeAtlas;','uniform sampler2D cityFacadeResponse;','uniform sampler2D cityOrdinaryPlasterColor;','uniform sampler2D cityOrdinaryPlasterResponse;']);
});

test('actual owner exclusions retain bare-brick eligibility without enabling ordinary untagged styling',async()=>{
 const {plainRecordedBrickWall,plainCivilianWall}=await import(new URL('plainCivilianWall.mjs',root));
 const b={id:'generic-neutral-qa',neighbourhood:true,p:[[0,0],[0,8],[8,8],[8,0]],h:9,tags:{building:'apartments','building:material':'brick'}};
 assert.equal(plainRecordedBrickWall(b),true);
 assert.equal(plainCivilianWall(b),false);
 for(const marker of [{name:'Example'},{part:true},{sourceBuildingId:1},{special:true},{minHeight:2},{tags:{...b.tags,building:'government'}},{tags:{...b.tags,amenity:'school'}},{tags:{...b.tags,'building:colour':'red'}},{tags:{...b.tags,shop:'yes'}}])assert.equal(plainRecordedBrickWall({...b,...marker}),false);
});
