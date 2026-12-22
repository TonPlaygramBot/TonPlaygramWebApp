import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import {
  BALL_RADIUS, HALF_WIDTH, HALF_LENGTH, NET_CONTACT_X,
  NET_HEIGHT, NET_POST_OUTSIDE, TABLE_HEIGHT
} from '../shared/tabletennis/rules.js';

const result = await build({
  stdin: {
    contents: "export { buildCompetitionTable } from './competitionTable'; export { Box3 } from 'three';",
    resolveDir: fileURLToPath(new URL('../webapp/src/games/tabletennis/', import.meta.url))
  },
  bundle: true, write: false, platform: 'node', format: 'esm'
});
const { buildCompetitionTable, Box3 } = await import(
  'data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64')
);
const almost = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`);
const boundsOf = object => new Box3().setFromObject(object, true);

test('table geometry meets ITTF dimensions and matches the simulation in both directions', () => {
  const assembly = buildCompetitionTable();
  const bed = assembly.getObjectByName('Matte playing bed');
  const b = boundsOf(bed);
  almost(b.max.x - b.min.x, 1.525);
  almost(b.max.z - b.min.z, 2.74);
  almost(b.max.y, 0.76);
  almost(b.max.x, HALF_WIDTH);
  almost(b.max.z, HALF_LENGTH);
  almost(b.max.y, TABLE_HEIGHT);
  const markings = assembly.children.filter(o => /line$/.test(o.name));
  assert.equal(markings.length, 5);
  for (const m of markings) {
    const line = boundsOf(m);
    almost(line.max.y - line.min.y, 0);
    assert.ok(line.min.x >= b.min.x - 1e-6 && line.max.x <= b.max.x + 1e-6);
    assert.ok(line.min.z >= b.min.z - 1e-6 && line.max.z <= b.max.z + 1e-6);
    assert.ok(line.max.y - b.max.y < 0.001);
    almost(m.name.includes('end') ? line.max.z - line.min.z : line.max.x - line.min.x,
      m.name.includes('centre') ? 0.003 : 0.02);
  }
  assert.ok(bed.material.roughness > 0.9);
  assert.equal(bed.material.metalness, 0);
});

test('net tape and clamps align with the physical contact envelope', () => {
  const assembly = buildCompetitionTable();
  const top = boundsOf(assembly.getObjectByName('Net top binding'));
  almost(top.max.y, TABLE_HEIGHT + NET_HEIGHT);
  const posts = assembly.children.filter(o => o.name === 'Net post');
  assert.equal(posts.length, 2);
  assert.equal(assembly.children.filter(o => o.name === 'Net clamp arm').length, 2);
  for (const p of posts) {
    const post = boundsOf(p);
    almost(post.max.y, top.max.y);
    const edge = Math.max(Math.abs(post.max.x), Math.abs(post.min.x));
    almost(edge, HALF_WIDTH + NET_POST_OUTSIDE);
    almost(edge + BALL_RADIUS, NET_CONTACT_X);
    almost(p.position.x > 0 ? post.min.x : post.max.x,
      p.position.x > 0 ? top.max.x : top.min.x);
  }
  const bottom = boundsOf(assembly.getObjectByName('Net bottom binding'));
  assert.ok(bottom.min.y - TABLE_HEIGHT < 0.002);
  const weave = assembly.getObjectByName('Competition net weave');
  assert.equal(weave.material.transparent, false);
  assert.ok(weave.geometry.index.count / 3 < 400);
  assert.ok(boundsOf(weave).min.y >= TABLE_HEIGHT);
  assert.ok(boundsOf(weave).max.y < top.max.y);
});

test('all four legs are connected to the structural apron and levelling feet', () => {
  const assembly = buildCompetitionTable();
  const apron = boundsOf(assembly.getObjectByName('Inset structural apron'));
  const legs = assembly.children.filter(o => o.name === 'Powder-coated table leg');
  const feet = assembly.children.filter(o => o.name === 'Rubber levelling foot');
  assert.equal(legs.length, 4);
  assert.equal(feet.length, 4);
  for (const leg of legs) {
    const foot = feet.find(o => o.position.x === leg.position.x && o.position.z === leg.position.z);
    assert.ok(foot);
    const support = boundsOf(leg), base = boundsOf(foot);
    almost(base.min.y, 0);
    almost(support.min.y, base.max.y);
    assert.ok(support.max.y >= apron.min.y);
    assert.ok(support.max.y - apron.min.y < 0.005);
    assert.ok(support.max.y < apron.max.y);
    assert.ok(support.min.x >= apron.min.x && support.max.x <= apron.max.x);
    assert.ok(support.min.z >= apron.min.z && support.max.z <= apron.max.z);
  }
});
