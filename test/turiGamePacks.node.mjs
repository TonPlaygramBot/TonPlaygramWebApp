import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import gamesCatalog from '../webapp/src/config/gamesCatalog.js';
import { GAME_PACK_DEFINITIONS, generateGamePackManifests } from '../webapp/scripts/generate-game-pack-manifests.mjs';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { CAREER_TURI } from '../webapp/src/games/tiranastreets-november/street-career/careerAppearanceGate.mjs';
import { selectedPlayerUrl } from '../webapp/src/games/tiranastreets-november/playerCatalog.mjs';

test('only character games download Turi and only Racing depends on the shared Tirana city', () => {
  const withoutPlayer = new Set([
    'poolroyale', 'snookerroyale', 'airhockey', 'murlanroyale', 'domino-royal', 'texasholdem'
  ]);
  const definitions = new Map(GAME_PACK_DEFINITIONS.map(pack => [pack.id, pack]));
  function dependencies(id, visited = new Set()) {
    assert.ok(definitions.has(id), `Unknown pack ${id}`);
    if (visited.has(id)) return visited;
    visited.add(id);
    for (const dependency of definitions.get(id).dependencies || []) dependencies(dependency, visited);
    return visited;
  }
  for (const game of gamesCatalog) {
    const pack = GAME_PACK_DEFINITIONS.find(pack => pack.gameSlugs.includes(game.slug));
    if (game.slug === 'tiranastreets') {
      assert.equal(game.offlinePack, false);
      assert.equal(pack, undefined, 'Tirana 27 runs locally without a pack');
      continue;
    }
    assert.ok(pack, game.name);
    const included = dependencies(pack.id);
    assert.equal(included.has('shared-player-character'), !withoutPlayer.has(game.slug), game.name);
    assert.equal(included.has('shared-tirana-city'), game.slug === 'kartroyale', game.name);
    assert.ok(!included.has('tirana-streets'), 'The retired city pack must not be restored');
  }
});

test('shared character manifest contains the real model and retains it in native builds', async t => {
  const outputDir = await mkdtemp(join(tmpdir(), 'turi-packs-'));
  t.after(() => rm(outputDir, { recursive: true, force: true }));
  const definition = GAME_PACK_DEFINITIONS.find(pack => pack.id === 'shared-player-character');
  await generateGamePackManifests({ outputDir, definitions: [definition], cdnBaseUrl: 'https://cdn.example.com' });
  const manifest = JSON.parse(await readFile(join(outputDir, `${definition.id}.json`), 'utf8'));
  const model = manifest.assets.find(asset => asset.url === TURI_MODEL_URL);
  assert.ok(model, 'actual model was packaged');
  assert.equal(model.url, CAREER_TURI.url);
  assert.equal(selectedPlayerUrl(), CAREER_TURI.url);
  assert.equal(model.size, CAREER_TURI.size);
  assert.equal(model.sha256, CAREER_TURI.sha256);
  assert.equal(model.sourceUrl, TURI_MODEL_URL);
  assert.equal(model.nativeRemovable, false);
});
