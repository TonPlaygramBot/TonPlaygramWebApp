import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {importedFleet as legacy} from '../webapp/src/games/blackwater/shared/importedPlacements.mjs';
import {importedFleet as november} from '../webapp/src/games/blackwater-november/shared/importedPlacements.mjs';
import {tiranaImportedScenery} from '../webapp/src/games/tirana-landmarks/tiranaImportedScenery.mjs';

const excluded = new Set(['helicopter', 'f15', 'support-truck']);
for (const [edition, fleet] of [['legacy', legacy], ['November', november]]) {
  test(edition + ': remove only the three unique authorized placements, preserve input and all other rows', () => {
    const original = JSON.stringify(fleet);
    const installed = tiranaImportedScenery(fleet);
    assert.deepEqual(fleet.filter(row => !installed.includes(row)).map(row => row.assetId).sort(), [...excluded].sort());
    const expected = fleet.filter(({assetId}) => !excluded.has(assetId));
    assert.equal(installed.length, expected.length);
    installed.forEach((row, i) => assert.equal(row, expected[i]));
    assert.equal(JSON.stringify(fleet), original);
  });
}
test('ambiguous future duplicates are retained', () => {
  const one = {assetId:'helicopter'}, two = {...one}, stay = {assetId:'other'};
  assert.deepEqual(tiranaImportedScenery([one, stay, two]), [one, stay, two]);
});
test('the actual visual selector and both collision maps share the Tirana-only list', () => {
  const files = [
    ['tiranastreets-november/renderer.ts', /const props=tiranaImportedScenery\(importedFleet\)\.filter/],
    ['tiranastreets-november/shared/engine.mjs', /const importedSolids=tiranaImportedScenery\(importedFleet\)\.filter[^\n]+\.map/],
    ['tiranastreets/shared/engine.mjs', /const importedSolids=tiranaImportedScenery\(importedFleet\)\.filter[^\n]+\.map/]
  ];
  for (const [file, selector] of files) {
    const source = readFileSync(new URL('../webapp/src/games/' + file, import.meta.url), 'utf8');
    assert.match(source, selector);
  }
});
