import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {makeTrack} from '../webapp/src/games/kartroyale/simulation.mjs';
import {isNightBoulevard,NIGHT_BOULEVARD_LIGHT,NIGHT_BOULEVARD_ID} from '../webapp/src/games/kartroyale/nightBoulevard.mjs';
const read=(p)=>readFileSync(new URL('../webapp/src/games/kartroyale/'+p,import.meta.url),'utf8');
test('night practice is opt in, always on the existing Lana geometry, and excludes other local modes',()=>{
 assert.equal(isNightBoulevard(NIGHT_BOULEVARD_ID,true),true);
 assert.equal(isNightBoulevard(NIGHT_BOULEVARD_ID,false),false);
 assert.equal(isNightBoulevard('blloku',true),false);
 assert.equal(isNightBoulevard(NIGHT_BOULEVARD_ID,true,true),false);
 const track=makeTrack(NIGHT_BOULEVARD_ID);
 assert.equal(track.id,NIGHT_BOULEVARD_ID);assert.ok(track.points.length>=360);
 assert.ok(NIGHT_BOULEVARD_LIGHT.direct>0&&NIGHT_BOULEVARD_LIGHT.fillIntensity>=1);
 assert.match(read('renderer.ts'),/startNightBoulevard\(difficulty:string\)\{\s*this\.startLocal\(NIGHT_BOULEVARD_ID,difficulty,false,false,undefined,false,undefined,true\)/);
});
test('night results return before writing records; garage and online clear the local appearance',()=>{
 const app=read('BaseKartRoyale.tsx'), renderer=read('renderer.ts');
 assert.ok(app.indexOf('if((r.captainDuel||r.nightBoulevard)&&!r.online)')<app.indexOf('n = recordRace('));
 assert.match(app,/mode==='ai'&&selectedFormat==='race'&&<button[^]+?LANA · NIGHT RACE/);
 assert.match(renderer,/private resetActionModes\(\)\{\s*this\.nightBoulevard=false/);
 assert.match(renderer,/if \(fresh\) this\.resetActionModes\(\)/);
 assert.match(renderer,/this\.nightBoulevard&&!this\.network\?\{nightBoulevard:true\}/);
});
