import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../webapp/src/pages/Games/ChessBattleRoyal.jsx', import.meta.url), 'utf8');
test('Chess settings is viewport bounded rather than an 80vh panel below HUD buttons', () => {
  const start = source.indexOf('<div id="chess-game-settings"');
  assert.ok(start > 0);
  const panel = source.slice(start, source.indexOf('}>', start) + 2);
  assert.match(panel, /\bfixed\b/);
  assert.match(panel, /\boverflow-y-auto\b/);
  assert.match(panel, /\boverscroll-contain\b/);
  assert.match(panel, /\btouch-pan-y\b/);
  assert.doesNotMatch(panel, /max-h-\[80vh\]/);
  assert.match(panel, /top: 'max\(calc\(env\(safe-area-inset-top, 0px\) \+ 12px\), min\(244px, 26dvh\)\)'/);
  assert.match(panel, /bottom: 'max\(12px, calc\(env\(safe-area-inset-bottom, 0px\) \+ 8px\)\)'/);
  assert.match(panel, /right: 'max\(16px, env\(safe-area-inset-right, 0px\)\)'/);
  assert.match(source, /aria-expanded=\{configOpen\}\s+aria-label=\{configOpen \? 'Close game menu' : 'Open game menu'\}\s+aria-controls=\{configOpen \? 'chess-game-settings'/);
  assert.match(source, /className="flex h-11 w-11 shrink-0[^"]+"\s+aria-label="Close settings"/);
});