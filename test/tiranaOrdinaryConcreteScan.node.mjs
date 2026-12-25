import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../webapp/src/games/tirana-neighbourhood/',import.meta.url);
const shader=await readFile(new URL('facadePhotomaterials.ts',root),'utf8');
const shell=await readFile(new URL('buildingShell.ts',root),'utf8');
const owner=await readFile(new URL('plainCivilianWall.mjs',root),'utf8');
test('concrete scan flag only in existing anonymous explicit concrete shell, no roof flag',()=>{
 assert.match(shell,/const concreteScanBit=reviewedStreetPanels&&wallFacade===3&&ordinaryBareConcreteScanEligible\(b\)&&plainRecordedConcreteWall\(b\)\?64:0/);
 assert.match(shell,/wallFacade\+weatherBits\+officeScanBit\+stoneScanBit\+concreteScanBit/);
 assert.match(shell,/const roofFacade=facades \? sourceSurfaceClass\(b,true\):0/);
 assert.match(owner,/t\?\.\['building:material'\]==='concrete'&&plainWallOwner\(b,true\)/);
 assert.match(owner,/HERO_IDS\.has\(id\).*COMPLETED_BUILDING_IDS\.has\(id\).*DEDICATED_ACCESS_BUILDING_IDS\.has\(id\)/);
 assert.match(shader,/t\['building:material'\]==='concrete'&&t\.building!=='dormitory'/);
 assert.match(shader,/t\['building:colour'\]==null&&t\['building:color'\]==null/);
 assert.match(shader,/mod\(cityFacadeClass,16\.\)==12\. \|\| mod\(cityFacadeClass,16\.\)==3\. \? 0\. : 1\./);
});
test('paired CC0 cement only if original color and response plus v4 scan ready; no additional texture sampler',()=>{
 assert.match(shader,/abs\(sourceFinish-3\.\)<\.5 && abs\(vCityPlasterMode-1\.\)<\.5/);
 assert.match(shader,/cityOrdinaryPanelReady>\.5 && cityFacadeAtlasReady>\.5 && cityFacadeResponseReady>\.5/);
 assert.match(shader,/!taggedExterior && !plasterDoor && totalEmissiveRadiance\.r<=0\./);
 assert.match(shader,/cementMicroWeight=wallDetail\*clearance\*\(1\.-smoothstep\(\.001,\.06,plasterPane\)\)/);
 assert.match(shader,/vec2 scanUv=\(vec2\(784\.5,544\.5\)\+interior\*vec2\(223\.,191\.\)\)\/atlasSize/);
 assert.match(shader,/cementMicroResponse=textureGrad\(cityOrdinaryPlasterResponse,scanUv,dx,dy\)\.rgb/);
 assert.match(shader,/responseWeight\*=1\.-cementMicroWeight;\s*\} else cementMicroWeight=0\./);
 assert.deepEqual(shader.match(/uniform sampler2D city\w+;/g),['uniform sampler2D cityFacadeAtlas;','uniform sampler2D cityFacadeResponse;','uniform sampler2D cityOrdinaryPlasterColor;','uniform sampler2D cityOrdinaryPlasterResponse;']);
});
test('owner guard accepts explicit ordinary bare concrete and rejects named/colored or otherwise reserved properties',async()=>{
 const {plainRecordedConcreteWall,plainCivilianWall}=await import(new URL('plainCivilianWall.mjs',root));
 const b={id:'generic-concrete-qa',neighbourhood:true,p:[[0,0],[0,8],[8,8],[8,0]],h:9,tags:{building:'apartments','building:material':'concrete'}};
 assert.equal(plainRecordedConcreteWall(b),true);
 assert.equal(plainCivilianWall(b),false);
 for(const marker of [{name:'Example'},{part:true},{sourceBuildingId:1},{special:true},{minHeight:2},{tags:{...b.tags,building:'government'}},{tags:{...b.tags,amenity:'school'}},{tags:{...b.tags,'building:colour':'red'}},{tags:{...b.tags,shop:'yes'}},{tags:{...b.tags,'building:material':'metal'}}])assert.equal(plainRecordedConcreteWall({...b,...marker}),false);
});
