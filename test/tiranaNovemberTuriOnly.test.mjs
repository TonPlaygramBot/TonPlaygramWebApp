import { CAREER_TURI } from '../webapp/src/config/playerCharacter.js';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {access,readFile} from 'node:fs/promises';
import {PLAYER_CATALOG,normalizePlayerSelection,playerAssetFor,
 selectPlayerAsset,selectedPlayerAsset,selectedPlayerUrl} from '../webapp/src/games/tiranastreets-november/playerCatalog.mjs';
const manifest=JSON.parse(await readFile(new URL('../webapp/public/assets/tirana-streets/players/manifest-tirana27-c99d2b79.json',import.meta.url),'utf8'));
const turi={id:'turi',url:CAREER_TURI.url};
test('the retired rig is absent from public game assets',async()=>{
 const living=new URL('../webapp/public/assets/tirana-streets/living/',import.meta.url);
 await access(new URL('city-civilian.glb',living));
 await assert.rejects(access(new URL('operator.glb',living)),{code:'ENOENT'});
});
test('Turi is the only playable catalog and the runtime starts with Turi before a picker selection',()=>{
 assert.deepEqual(PLAYER_CATALOG.map(row=>row.id),['turi']);
 assert.deepEqual(selectedPlayerAsset(),turi);
 assert.equal(selectedPlayerUrl(),turi.url);
 assert.deepEqual(playerAssetFor('turi',manifest),turi);
});
test('old character ids resolve to validated Turi, never to their former model URL',()=>{
 for(const id of ['tactical','polish','agent-47']){
  assert.equal(normalizePlayerSelection(id),'turi');
  assert.deepEqual(playerAssetFor(id,manifest),turi);
  assert.throws(()=>selectPlayerAsset({id,url:manifest.players[id].url}),/only playable/);
 }
 for(const id of ['operator','royale-operator','quaternius-operator']){
  assert.equal(normalizePlayerSelection(id),'turi');
  assert.deepEqual(playerAssetFor(id,manifest),turi);
  assert.equal(playerAssetFor(id),null);
 }
 assert.equal(normalizePlayerSelection({id:'turi'}),null);
 assert.equal(playerAssetFor('unknown',manifest),null);
 assert.deepEqual(selectedPlayerAsset(),turi);
});
test('picker readiness still fails closed if the manifest is missing or has a wrong Turi asset',()=>{
 assert.equal(playerAssetFor('tactical',{players:{...manifest.players,turi:{url:'/assets/tirana-streets/players/tactical.glb',rigValidated:true}}}),null);
 assert.equal(playerAssetFor('turi',{players:{turi:{...manifest.players.turi,rigValidated:false}}}),null);
 assert.equal(playerAssetFor('polish'),null);
 assert.throws(()=>selectPlayerAsset({id:'turi',url:'//example.com/turi.glb'}),/only playable/);
 assert.doesNotThrow(()=>selectPlayerAsset(playerAssetFor('turi',manifest)));
});
