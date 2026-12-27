import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatchAiRoster,eligibleArenaAiIdentities} from '../src/games/shared/matchAiRoster.mjs';
import {detailedLocalAppearances} from '../src/games/tabletennis/detailedLocalActor.mjs';
import {NEUTRAL_DETAIL_PROFILES} from '../src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';
import {disposeOwnedDetailedActor} from '../src/games/shared/disposeOwnedDetailedActor.mjs';
test('Table Tennis uses 15 admitted distinct identities, excludes the local player and never substitutes',()=>{
 const eligible=eligibleArenaAiIdentities(detailedLocalAppearances(), NEUTRAL_DETAIL_PROFILES);
 assert.equal(eligible.length,15);assert.equal(new Set(eligible.map(c=>c.identity)).size,15);
 const roster=createMatchAiRoster(()=>0);
 const choice=roster.begin('first',{eligible,excludedIds:[eligible[0].id],count:14});
 assert.equal(choice.status,'assigned');assert.ok(!choice.seats.some(c=>c.identity===eligible[0].identity));
 assert.equal(roster.begin('first',{eligible:[...eligible].reverse(),excludedIds:[eligible[0].id],count:14}),choice);
 assert.equal(roster.begin('new',{eligible,excludedIds:[eligible[0].id],count:15}).status,'insufficient');
});
test('exclusive detail disposer deduplicates shared resources and closes each owned image once',()=>{
 const counts={geometry:0,material:0,texture:0,skeleton:0,image:0,root:0,unrelated:0};
 const image={close(){counts.image++;}},tex={isTexture:true,source:{data:image},dispose(){counts.texture++;}},mat={map:tex,normalMap:tex,dispose(){counts.material++;}},geometry={dispose(){counts.geometry++;}},skeleton={dispose(){counts.skeleton++;}};
 const mesh={isMesh:true,isSkinnedMesh:true,material:mat,geometry,skeleton};
 const root={traverse(fn){fn(mesh);fn({...mesh});},removeFromParent(){counts.root++;}};
 disposeOwnedDetailedActor(root);disposeOwnedDetailedActor(root);
 assert.deepEqual(counts,{geometry:1,material:1,texture:1,skeleton:1,image:1,root:1,unrelated:0});
});
