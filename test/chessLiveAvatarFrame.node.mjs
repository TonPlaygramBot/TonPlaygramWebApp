import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const src = readFileSync(new URL('../webapp/src/components/GameLiveAvatarOverlay.jsx', import.meta.url), 'utf8');
const frame = src.match(/style=\{\{?\s*compactChessFrame\s*\n\s*\? (\{ width: overlayRect\.width, height: overlayRect\.height, \.\.\.AVATAR_FRAME_STYLES \})\n\s*: (\{ minWidth: overlayRect\.width, minHeight: overlayRect\.height \})\s*\}/);
const inset = src.match(/compactChessFrame \? \{ right: '(max\(12px, env\(safe-area-inset-right, 0px\)\))' \} : \{\}/);
const scoped = src.match(/const compactChessFrame = (gameSlug === 'chessbattleroyale');/);
const layout = (gameSlug, avatar) => {
  const chosen = Function('gameSlug', 'return '+scoped[1])(gameSlug);
  return Function('overlayRect','AVATAR_FRAME_STYLES','return '+frame[chosen?1:2])(avatar, {boxSizing:'border-box',padding:0,border:0});
};

test('Chess remote visual square takes measured avatar values in both orientations', ()=>{
  for (const avatar of [{width:52,height:52},{width:46.4,height:46.4},{width:34,height:34}]) {
    const rendered = layout('chessbattleroyale',avatar);
    assert.deepEqual(rendered,{...avatar,boxSizing:'border-box',padding:0,border:0});
  }
  assert.match(src, /const avatarDiameter = Math\.min\(rect\.width, rect\.height\);\s*const frameDiameter = avatarDiameter;\s*const width = frameDiameter;\s*const height = frameDiameter;/);
  assert.match(src, /compactChessFrame \? 'ml-auto shrink-0 overflow-hidden rounded-full' : 'h-36 w-28'/);
  assert.equal(inset[1], 'max(12px, env(safe-area-inset-right, 0px))');
  assert.match(src, /top: 'max\(4\.75rem, env\(safe-area-inset-top\)\)'/);
});
test('other game cards retain original minimum dimensions and compact seats logic', ()=>{
  for (const slug of ['poolroyale','snookerroyale','checkersbattleroyale','domino-royal','murlanroyale','ludobattleroyal','fourinrowroyale']) {
    assert.deepEqual(layout(slug,{width:52,height:52}),{minWidth:52,minHeight:52});
  }
  assert.match(src, /usesOpponentAvatar \? 'w-auto' : 'w-28'/);
  assert.match(src, /avatarOnly=\{compactChessFrame\}/);
  assert.match(src, /compactChessFrame \? \(\s*<>\s*<span aria-hidden="true">…<\/span>\s*<span className="sr-only">/);
});
