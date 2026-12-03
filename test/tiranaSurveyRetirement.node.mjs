import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const career = '../webapp/src/games/tiranastreets-november/street-career/';

test('the active Tirana Streets HUD preserves the regular camera, map, menu and movement controls without a survey action', async () => {
  const view = await read(career + 'StreetCareerGame.tsx');
  for (const label of ['Camera controls', 'Change walking camera view', 'Open city map', 'MENU', 'Movement joystick']) {
    assert.ok(view.includes(label), label);
  }
  assert.doesNotMatch(view, /showCivicDrone|surveyStatus|survey-preview|Survey drone/);
});

test('the active Tirana renderer cannot import, tick or lazily load the retired survey asset', async () => {
  const renderer = await read(career + 'StreetRenderer.ts');
  assert.doesNotMatch(renderer, /civicDrone|civil-survey-drone/i);
  assert.match(renderer, /protected override beforeDraw\(/);
  assert.match(renderer, /super\.destroy\(\)/);
  await assert.rejects(access(new URL(career + 'civicDroneVisual.mjs', import.meta.url)), { code: 'ENOENT' });
  await assert.rejects(access(new URL('../webapp/public/assets/tirana-streets/civil-survey-drone.glb', import.meta.url)), { code: 'ENOENT' });
});
