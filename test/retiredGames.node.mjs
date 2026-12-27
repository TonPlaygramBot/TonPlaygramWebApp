import test from 'node:test';
import assert from 'node:assert/strict';
import games from '../webapp/src/config/gamesCatalog.js';
import { validateSeatTableRequest } from '../bot/config/onlineGamePolicy.js';

test('retired games cannot be discovered or start new stake reservations', () => {
  for (const slug of ['royallanes','tavullbattleroyal','bowling-royale','bowlingroyale','bowlingroyal','bowling']) {
    assert.equal(games.some(game=>game.slug===slug),false);
    const result=validateSeatTableRequest({gameType:slug,maxPlayers:2,stake:100,matchMeta:{mode:'online',token:'TPG',format:'tenpin'}});
    assert.equal(result.ok,false,slug);
    assert.equal(result.error,'unsupported_game_type');
  }
});

test('Backgammon is discoverable again with free rooms only', () => {
  assert.equal(games.find(game => game.slug === 'backgammon')?.inviteFlow, 'room-code');
  assert.equal(validateSeatTableRequest({
    gameType: 'backgammon', maxPlayers: 2, stake: 100, matchMeta: { mode: 'online', token: 'TPG' }
  }).error, 'unsupported_game_type');
});

test('Oligarchs room codes cannot reserve generic TPG stake tables', () => {
  assert.equal(games.find(game => game.slug === 'oligarchs')?.inviteFlow, 'room-code');
  const result = validateSeatTableRequest({
    gameType: 'oligarchs',
    maxPlayers: 4,
    stake: 100,
    matchMeta: { mode: 'online', token: 'TPG' }
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'unsupported_game_type');
});
