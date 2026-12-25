import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { snakeTreadLink } from '../webapp/src/utils/snakeTreadLink.mjs';

test('sloped links clear both tile footprints even at diagonal approaches', () => {
  const cases = [
    [{x:0,y:.1,z:0},{x:.17,y:.11,z:0}],
    [{x:0,y:.1,z:0},{x:0,y:.18,z:.17}],
    [{x:0,y:.1,z:0},{x:.17,y:.22,z:.17}],
    [{x:.2,y:.18,z:.2},{x:.03,y:.08,z:.03}],
  ];
  for (const [a,b] of cases) {
    const width=.016875, thickness=.002294, size=.11912;
    const link=snakeTreadLink(a,b,size,size,width,thickness);
    assert.ok(link);
    for (const [end,tile] of [[link.start,a],[link.end,b]]) {
      assert.ok(Math.abs(end.x-tile.x) > size/2+Math.abs(link.side.x)*width/2+thickness/2 ||
        Math.abs(end.z-tile.z) > size/2+Math.abs(link.side.z)*width/2+thickness/2);
    }
    const dy=b.y-a.y;
    assert.ok(Math.abs(dy)<1e-10 || Math.sign(link.end.y-link.start.y)===Math.sign(dy));
  }
});

test('projected overlap at the final tier steps does not draw a link over either tile', () => {
  assert.equal(snakeTreadLink({x:-.1720588,y:.237794,z:0},{x:-.0929118,y:.274632,z:0},
    1.04*1.125/10.2,1.03*1.125/10.2,.016875,.002294), null);
  assert.equal(snakeTreadLink({x:0,y:0,z:0},{x:0,y:.1,z:0},.1,.1,.02,.002),null);
});

test('production links preserve board positions and route data and both local players reuse existing landing cue once', () => {
  const board=readFileSync(new URL('../webapp/src/components/SnakeBoard3D.jsx',import.meta.url),'utf8');
  assert.ok(board.includes('snakeTreadLink(from, to, preciseTiles[tileId - 1].size, preciseTiles[tileId].size, width, thickness)'));
  assert.ok(board.includes('indexToPosition.set(tileSpec.id, topPosition)'));
  assert.ok(board.includes('if (!link) continue'));
  const page=readFileSync(new URL('../webapp/src/pages/Games/SnakeAndLadder.jsx',import.meta.url),'utf8');
  const contexts=[...page.matchAll(/const ctx = \{[\s\S]*?stepDurationMs: 260,/g)].map(m=>m[0]).filter(s=>s.includes('currentPosition: current'));
  assert.equal(contexts.length,2);
  for(const ctx of contexts){
    assert.ok(ctx.includes('onStepSfx:'));
    assert.ok(ctx.includes('muted: isGameMuted()'));
    assert.ok(!ctx.includes('moveSoundRef,'));
  }
});
