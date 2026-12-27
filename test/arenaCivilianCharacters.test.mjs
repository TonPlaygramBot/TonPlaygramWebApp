import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import gamesCatalog from '../webapp/src/config/gamesCatalog.js';
import { TURI_CHARACTER } from '../webapp/src/config/playerCharacter.js';
import { GAME_PACK_DEFINITIONS } from '../webapp/src/pwa/gamePackDefinitions.js';
import { NEUTRAL_DETAIL_PROFILES } from '../webapp/src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';
import { ARENA_CIVILIAN_CHARACTERS as characters, ARENA_CIVILIAN_LIMITS as limits, listArenaCharacters, resolveArenaCharacter, createArenaCivilianReservation } from '../webapp/src/config/arenaCivilianCharacters.mjs';

test('single shared neutral roster, existing assets and no accidental preload',()=>{
  assert.equal(characters.length,15);
  for(const k of ['id','name','modelUrl','sha256'])assert.equal(new Set(characters.map(c=>c[k])).size,15);
  const pack=GAME_PACK_DEFINITIONS.find(p=>p.id==='shared-tirana-city');
  for(const [i,c] of characters.entries()){
    assert.equal(c.id,NEUTRAL_DETAIL_PROFILES[i].asset.id);
    assert.equal(c.modelUrl,NEUTRAL_DETAIL_PROFILES[i].asset.url);
    assert.equal(c.sha256,NEUTRAL_DETAIL_PROFILES[i].receipt.sha256);
    assert.ok(pack.excludeFiles.includes(c.modelUrl.slice(1)));
    assert.ok(c.bytes<=limits.bytes && c.triangles<=limits.triangles && c.draws<=limits.draws && c.decodedMipMiB<=limits.decodedMipMiB);
    assert.equal(c.preserveMaterials,true);
  }
});
test('neutral city and opt-in racket sports roles are admitted; saved defaults and invalid IDs fall back',()=>{
  assert.equal(listArenaCharacters('tiranastreets','neutral-city-npc').length,15);
  for(const {slug} of gamesCatalog)for(const role of ['player','seated','sport','cue','spectator','unknown']){
    assert.deepEqual(listArenaCharacters(slug,role),[]);
    for(const c of characters)assert.equal(resolveArenaCharacter(slug,role,c.id),TURI_CHARACTER);
  }
  for (const {slug} of gamesCatalog) {
    const expected = slug === 'tiranastreets' ? 'neutral-city-npc'
      : ['tennisroyal','tabletennisroyal'].includes(slug) ? 'sport-local-player'
      : ['poolroyale','snookerroyale','kartroyale'].includes(slug) ? 'sport-local-opponent'
      : 'board-local-opponent';
    if (slug === 'airhockey') continue;
    for (const role of ['neutral-city-npc','sport-local-player','sport-local-opponent','board-local-opponent']) {
      assert.deepEqual(listArenaCharacters(slug, role), expected === role ? characters : [], slug + ' ' + role);
    }
  }
  const legacy={id:'legacy'};
  assert.equal(resolveArenaCharacter('tiranastreets','neutral-city-npc','invalid',legacy),legacy);
  assert.equal(resolveArenaCharacter('tiranastreets','neutral-city-npc','turi'),TURI_CHARACTER);
});
test('optional source budget and pinned bytes, fail closed after corrupt asset or disposal',async()=>{
  const high={manualHigh:true,batterySaver:false,solo:true};
  for(const c of characters){
    const r=createArenaCivilianReservation('tiranastreets','neutral-city-npc');
    assert.equal(r.request(c.id),null);
    assert.equal(r.request(c.id,{...high,manualHigh:false}),null);
    assert.equal(r.request(c.id,{...high,batterySaver:true}),null);
    assert.equal(r.request(c.id,{...high,solo:false}),null);
    assert.equal(r.request(c.id,high),c);
    const bytes=await fs.readFile(new URL('../webapp/public'+c.modelUrl,import.meta.url));
    assert.equal(await r.verifyBytes(bytes),true);
    assert.equal(await r.verifyBytes(bytes),false);
    const invalid=Buffer.from(bytes);invalid[99]^=1;
    const bad=createArenaCivilianReservation('tiranastreets','neutral-city-npc');
    assert.equal(bad.request(c.id,high),c);
    assert.equal(await bad.verifyBytes(invalid),false);
    assert.equal(bad.request(c.id,high),null);
    assert.equal(r.request(characters.find(other=>other.id!==c.id).id,high),null);
    r.close();
    assert.equal(r.current(),null);
    assert.equal(r.request(c.id,high),null);
  }
});

test('classic Air Hockey has no additional profiles, every other rig has an exact matching bind manifest', async () => {
  const { loadArenaRigProfile } = await import('../webapp/src/games/shared/arenaRigProfiles.mjs');
  assert.deepEqual(listArenaCharacters('airhockey','sport-local-opponent').map(c=>c.id),
    ['neutral-detail-athletic-v1','neutral-detail-female-v1']);
  assert.equal(resolveArenaCharacter('airhockey','sport-local-opponent','neutral-detail-male-v1'),TURI_CHARACTER);
  for (const profile of characters) {
    const manifest = await loadArenaRigProfile(profile);
    assert.equal(manifest.jointCount,profile.joints);
    assert.equal(manifest.file,profile.url.split('/').at(-1));
    await assert.rejects(loadArenaRigProfile({...profile,sha256:'wrong'}),/Mismatched/);
  }
  await assert.rejects(loadArenaRigProfile({id:'unknown'}),/No calibrated/);
});
