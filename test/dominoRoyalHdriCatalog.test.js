import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL('../webapp/' + name, import.meta.url), 'utf8');

test('Domino passes the venue to its separately versioned public runtime', () => {
  assert.match(read('src/pages/Games/DominoRoyalArena.jsx'), /startDominoRoyal\(installTonPlayGramArena, createTablePlayers, fitSeatModel, buildArenaChair, arenaChairStyle, createTurnSeatFocus, setGiftTable, mountArenaPedestal, ARENA_BOARD_HUMAN_HEIGHT\)/);
  assert.match(read('public/domino-royal-game.js'), /installTonPlayGramArena\(scene, renderer, \{\s*three: THREE/);
});

const games = [
  'public/domino-royal-game.js', 'src/components/AirHockey3D.jsx', 'src/components/SnakeBoard3D.jsx',
  'src/games/tabletennis/render.ts', 'src/games/tabletennis/LegacyGame.tsx',
  ...['ChessBattleRoyal', 'CheckersBattleRoyal', 'LudoBattleRoyal', 'FourInRowRoyal',
     'PoolRoyale', 'SnookerRoyal', 'SnookerRoyalProvided', 'SnookerChampionProvided',
     'MurlanRoyaleArena', 'TexasHoldemArena'].map(name => 'src/pages/Games/' + name + '.jsx'),
  'src/pages/Games/ShootingRange.tsx'
];
for (const file of games) {
  test(file + ' owns a local arena and releases it without a room download', () => {
    const source = read(file);
    assert.match(source, /installTonPlayGramArena\(/);
    assert.match(source, /(?:venue|arena)\??\.dispose\(/);
    assert.doesNotMatch(source, /RGBELoader|EXRLoader|\/HDRIs\/|[\w.-]+\.(?:hdr|exr)\b|environmentHdri/i);
  });
}

test('Tirana reflections and the compact table tennis preview need no panorama', () => {
  const outdoor = read('src/games/tirana-environment/OutdoorEnvironment.ts');
  assert.match(outdoor, /pmrem\.fromScene\(/);
  assert.doesNotMatch(outdoor, /RGBELoader|EXRLoader|\.hdr\b|\.exr\b/i);
  const packed = read('src/games/tabletennis/preview/packed.ts');
  assert.match(packed, /export const models:/);
  assert.equal(packed.includes('export const environments:'), false);
});
