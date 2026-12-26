import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../webapp/src/components/airHockey/airHockey.css',import.meta.url),'utf8');
test('Air Hockey compact landscape adds only bounded short-wide layout',()=>{
 const wide='(orientation: landscape) and (min-width: 640px) and (max-height: 540px)';
 const compact='(orientation: landscape) and (min-width: 500px) and (max-width: 639px) and (min-height: 300px) and (min-aspect-ratio: 3/2) and (max-height: 540px)';
 assert.ok(css.includes('@media '+wide+','));
 assert.ok(css.includes(compact+' {'));
 const override=css.slice(css.lastIndexOf('@media '+compact));
 assert.match(override,/width: 100px;/);
 assert.match(override,/top: calc\(12px \+ env\(safe-area-inset-top, 0px\)\);/);
 assert.match(override,/top: calc\(128px \+ env\(safe-area-inset-top, 0px\)\);/);
 assert.equal((override.match(/bottom: auto;/g)||[]).length,2);
 assert.doesNotMatch(override,/min-height:\s*\d+px;|touch-action/);
 assert.match(css,/\.ah-controls button \{ min-height: 48px;/);
 assert.match(css,/\.ah-camera-lift button \{[^}]*width: 44px; height: 44px;/);
});