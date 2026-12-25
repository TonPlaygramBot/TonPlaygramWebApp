import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const dir=new URL('../webapp/src/games/tiranastreets-november/battle-royale/',import.meta.url);
const route=readFileSync(new URL('RoyaleCityPreview.tsx',dir),'utf8');
const entry=readFileSync(new URL('RoyaleEntryStatus.tsx',dir),'utf8');
const css=readFileSync(new URL('royale-entry.css',dir),'utf8');

test('entry loading and error are mutually exclusive and preserve existing exit and restart',()=>{
 assert.match(route,/const entryError=graphicsError\|\|error;/);
 assert.match(route,/const entryLoading=!view\?\.ready&&!entryError;/);
 assert.match(route,/\{!entryLoading&&!entryError&&<header className="tsc-header royale-neutral-header">/);
 assert.match(route,/\{entryLoading&&<RoyaleEntryStatus message=\{message\} mode=\{matchMode\} onExit=\{onExit\}\/>\}/);
 assert.match(route,/\{entryError&&<RoyaleEntryStatus failed message=\{String\(entryError\)\} mode=\{matchMode\} onRetry=\{\(\)=>restart\(\)\} onExit=\{onExit\}\/>\}/);
});
test('entry uses honest indeterminate status, retry and exit actions, error announcement and optional detail',()=>{
 assert.match(entry,/role="status" aria-live="polite" aria-atomic="true"/);
 assert.match(entry,/role="alert"/);
 assert.match(entry,/heading\.current\?\.focus\(\{preventScroll:true\}\)/);
 assert.match(entry,/<details className="royale-entry-details"><summary>View error details<\/summary>/);
 assert.match(entry,/onClick=\{onRetry\}>Return to loadout/);
 assert.match(entry,/onClick=\{onExit\}>Leave match/);
 assert.doesNotMatch(entry,/role="progressbar"|aria-valuenow|setInterval\(|fetch\(/);
});
test('mobile and accessibility styles remain scoped, touch exit and reduced motion',()=>{
 assert.match(css,/\.tsc-royale > \.royale-entry\s*\{/);
 assert.match(css,/env\(safe-area-inset-bottom\)/);
 assert.match(css,/orientation:landscape/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/\.tsc-royale > \.royale-neutral-header > \.royale-neutral-exit \{\s*pointer-events:auto; min-height:44px/);
 assert.match(css,/\.tsc\.tsc-royale > \.royale-neutral-header \{\s*display:flex; flex-wrap:nowrap/);
 assert.doesNotMatch(css,/\.tsc-royale > \.royale-neutral-header > button\s*\{[^}]*pointer-events/);
});
