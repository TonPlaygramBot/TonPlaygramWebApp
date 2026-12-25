import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../webapp/src/games/tirana-neighbourhood/',import.meta.url);
const shader=await readFile(new URL('facadePhotomaterials.ts',root),'utf8');
const shell=await readFile(new URL('buildingShell.ts',root),'utf8');
test('office material bit only follows existing strict ordinary office owner gate and not other class5 buildings',()=>{
 assert.match(shell,/const officeUpper=reviewedStreetPanels&&!!batch&&!!facades&&!!windows&&wallFacade===5&&character\?\.id==='city-retail'&&\s*!CIVIC_EXTERIORS\.has\(String\(b\.id\)\)&&plainOfficeUpperWall\(b,rows\)/);
 assert.match(shell,/const officeScanBit=officeUpper\?64:0/);
 assert.match(shell,/wallFacade\+weatherBits\+officeScanBit/);
 assert.match(shell,/const roofFacade=facades \? sourceSurfaceClass\(b,true\):0/);
 assert.match(shader,/step\(63.5,cityFacadeClass\)\*\(mod\(cityFacadeClass,16\.\)==5\. \? 0\. : 1\.\)/);
});
test('office scan uses strict existing finish branch, protects windows/trim, and reuses paired v4 concrete scan',()=>{
 assert.match(shader,/abs\(sourceFinish-5\.\)<\.5 && vCityFacade.w>3\.5 && finish>=160\. && finish<192\./);
 assert.match(shader,/if\(cityOrdinaryPanelReady>\.5 && abs\(vCityPlasterMode-1\.\)<\.5 && !roomsOn && !entryFace\)/);
 assert.match(shader,/panelWeight=closeDetail\*max\(spandrel,pier\*\.62\)\*frameClear/);
 assert.match(shader,/\(1\.-protect\)\*\(1\.-smoothstep\(\.001,\.06,coverage\)\)/);
 assert.match(shader,/panelSlot=1\.;\s*vec2 cycle=mod\(concreteUv,2\.\)/);
 assert.deepEqual(shader.match(/uniform sampler2D city\w+;/g),['uniform sampler2D cityFacadeAtlas;','uniform sampler2D cityFacadeResponse;','uniform sampler2D cityOrdinaryPlasterColor;','uniform sampler2D cityOrdinaryPlasterResponse;']);
});

test('actual strict office owner gate accepts a generic neutral shell, rejects named and protected variants',async()=>{
 const {plainOfficeUpperWall}=await import(new URL('plainCivilianWall.mjs',root));
 const b={id:'generic-neutral-office-qa',neighbourhood:true,p:[[0,0],[0,8],[8,8],[8,0]],h:9,tags:{building:'office','building:levels':'3'}},rows=[{y:1.5,height:1.2},{y:4.5,height:1.2},{y:7.5,height:1.2}];
 assert.equal(plainOfficeUpperWall(b,rows),true);
 for(const marker of [{name:'Example'},{reviewedWall:0},{special:true},{sourceBuildingId:1},{tags:{...b.tags,office:'government'}},{tags:{...b.tags,amenity:'school'}},{tags:{...b.tags,security:'yes'}},{tags:{...b.tags,'addr:street':'example'}},{tags:{...b.tags,'building:material':'concrete'}},{tags:{...b.tags,operator:'example'}}])assert.equal(plainOfficeUpperWall({...b,...marker},rows),false);
});
