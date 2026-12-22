import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GOLF_PREVIEW_PATH,GOLF_PREVIEW_ENABLED,GOLF_ONLINE_UI_ENABLED,golfPreviewCards} from './golfPreviewRelease.mjs';

test('Golf candidate is absent from default catalog and advertises only working local modes when enabled',()=>{
 assert.equal(GOLF_PREVIEW_ENABLED,false);
 assert.equal(GOLF_ONLINE_UI_ENABLED,false);
 assert.deepEqual(golfPreviewCards(),[]);
 const [card]=golfPreviewCards(true);
 assert.equal(card.route,GOLF_PREVIEW_PATH);
 assert.equal(card.multiplayer,false);
 assert.equal(card.offlinePack,false);
 assert.deepEqual(card.modes,['VS AI','Local Career','Practice']);
});
