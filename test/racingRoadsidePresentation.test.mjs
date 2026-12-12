import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=path=>readFileSync(new URL('../webapp/src/games/'+path,import.meta.url),'utf8');

test('Racing uses mapped city railings, not tyre props or flag-bearing spectators',()=>{
 const renderer=source('kartroyale/renderer.ts');
 assert.doesNotMatch(renderer,/createTyreBarrierLayer|Supporters|prepareHuman|athlete-(?:male|female)\.glb|kart-royale\/albania\.svg/);
 assert.match(renderer,/this\.world\.add\(createKerbLayer\(track\),createCornerWarningLayer\(track,this\.nightBoulevard\)\)/);
 assert.match(renderer,/new TiranaScenery\(track,!!this\.freeDriving,this\.nightBoulevard\)/);
 assert.match(source('kartroyale/tiranaScenery.ts'),/new TiranaCityScene\(true, freeRoam\?undefined:track, true,nightBoulevard\)/);
 assert.match(source('tiranastreets/TiranaCityScene.ts'),/new FpsCity\(loadAssets, track \? ribbonExclusion\(track\) : undefined\)/);
 assert.match(source('tiranastreets/FpsCity.ts'),/new LandscapeVisuals\(loadAssets, this\.raceClearance\)/);
 assert.match(source('tiranastreets/landscapeVisuals.ts'),/new InfrastructureLayer\(loadTextures,blocked\)/);
 const infrastructure=source('tirana-environment/InfrastructureLayer.ts');
 assert.match(infrastructure,/\.\.\.MAPPED_ROADSIDE_GUARD_RAILS/);
 assert.match(infrastructure,/bridgeRailSections\(r,clearRoadSegment\)/);
});
