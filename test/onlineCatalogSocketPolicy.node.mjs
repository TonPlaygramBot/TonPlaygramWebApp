import assert from 'node:assert/strict';
import test from 'node:test';
import gamesCatalog from '../webapp/src/config/gamesCatalog.js';
import {
  GAME_ONLINE_POLICY, normalizeOnlineGameType, validateSeatTableRequest
} from '../bot/config/onlineGamePolicy.js';

const online = gamesCatalog.filter((game) => game.multiplayer !== false);
const matchMetaByGame = {
  'domino-royal': { variant: 'points', targetPoints: 101 },
  kartroyale: { trackId: 'skanderbeg' },
  poolroyale: { variant: '8ball', tableSize: '9ft' },
  snookerroyale: { playType: 'regular', tableSize: '12ft' },
  tabletennisroyal: { format: 'quick', arena: 'dancingHall' },
  tennisroyal: { format: 'quick', surface: 'grass' }
};

for (const { slug, inviteFlow } of online) {
  test(slug + ' has a seat contract for its public online lobby', () => {
    const gameType = normalizeOnlineGameType(slug);
    const policy = GAME_ONLINE_POLICY[gameType];
    if (inviteFlow === 'room-code') {
      assert.equal(policy, undefined, 'Free rooms must stay outside the stake lobby');
      const result = validateSeatTableRequest({
        gameType: slug, maxPlayers: 2, stake: 100, matchMeta: { mode: 'online', token: 'TPG' }
      });
      assert.equal(result.error, 'unsupported_game_type');
      return;
    }
    assert.ok(policy, 'Online catalog game missing from the socket policy');
    for (const maxPlayers of policy.maxPlayers) {
      const result = validateSeatTableRequest({
        gameType: slug,
        maxPlayers,
        stake: 100,
        matchMeta: { mode: 'online', token: 'TPG', ...matchMetaByGame[gameType] }
      });
      assert.equal(result.ok, true, result.error);
      assert.equal(result.normalizedMaxPlayers, maxPlayers);
      assert.equal(result.normalizedGameType, gameType);
    }
  });
}

test('restored Tirana Streets remains outside public multiplayer coverage', () => {
  assert.equal(gamesCatalog.find((game) => game.slug === 'tiranastreets')?.multiplayer, false);
  assert.equal(GAME_ONLINE_POLICY.tiranastreets, undefined);
});
