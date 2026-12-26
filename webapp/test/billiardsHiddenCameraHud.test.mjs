import {readFile} from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';

for (const [game, condition] of [
  ['PoolRoyale', 'replayActive || shotBroadcastActive'],
  ['SnookerRoyal', 'replayActive']
]) test(game + ' visual-only camera HUD has matching inert, aria and opacity gates', async () => {
  const source = await readFile(new URL('../src/pages/Games/' + game + '.jsx', import.meta.url), 'utf8');
  const binding = 'ref={leftControlsRef}';
  assert.equal(source.split(binding).length, 2);
  const start = source.indexOf(binding);
  const end = source.indexOf('>', start);
  const tag = source.slice(start, end);
  assert.ok(tag.includes("inert={(" + condition + ") ? '' : undefined}"));
  assert.ok(tag.includes("aria-hidden={(" + condition + ") ? true : undefined}"));
  const opacity = game === 'PoolRoyale' ? '(' + condition + ')' : condition;
  assert.ok(tag.includes("${" + opacity + " ? 'opacity-0' : 'opacity-100'}"));
  const buttons = source.slice(start, source.indexOf('{!isPortrait && !replayActive', start));
  assert.equal((buttons.match(/aria-label="/g) || []).length, 4);
  for (const label of ['Toggle look mode','Switch to 3D view','Switch to 2D view','Switch rail overhead side']) {
    assert.ok(buttons.includes('aria-label="' + label + '"'));
  }
  // Parent stays mounted/measureable; only interaction/accessibility is
  // disabled during the very same already-authored hidden presentation.
  assert.ok(tag.includes('transition-opacity duration-200'));
  assert.ok(tag.includes('pointer-events-none'));
});
