import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../webapp/src/pages/Games/CheckersBattleRoyal.jsx',import.meta.url),'utf8');
test('Checkers settings uses a bounded safe-area scroll panel with an accessible close button',()=>{
 const start=source.indexOf('<div id="checkers-settings"');
 assert.ok(start>0);
 const panel=source.slice(start,source.indexOf('}>',start)+2);
 assert.match(panel,/\bfixed\b/);
 assert.match(panel,/\boverflow-y-auto\b/);
 assert.match(panel,/\btouch-pan-y\b/);
 assert.match(panel,/\boverscroll-contain\b/);
 assert.match(panel,/safe-area-inset-top/);
 assert.match(panel,/safe-area-inset-bottom/);
 assert.doesNotMatch(panel,/max-h-\[60dvh\]/);
 assert.match(source,/onClick=\{\(\) => setConfigOpen\(false\)\}\s+aria-label="Close Checkers settings"\s+className="flex h-11 w-11/);
 assert.match(source,/aria-controls="checkers-settings"/);
 assert.match(source,/onClick=\{restartGame\}/);
});