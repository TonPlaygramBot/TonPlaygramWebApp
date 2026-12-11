import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFormation, chapterRows, unitSizes } from '../webapp/src/games/tiranastreets-november/revolucion/formation.mjs';
import { begin, chapters } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';

test('story progress selects a layout while retries start with the original cast', () => {
  assert.equal(unitSizes.length, chapters.length);
  for (const [stage, chapter] of chapters.entries()) {
    assert.ok(unitSizes[stage] >= 15 && unitSizes[stage] <= 20);
    const s = begin(stage);
    assert.equal(chapterRows(s), 1);
    s.index = 1;
    assert.equal(chapterRows(s), 2);
    s.index = chapter.stops.length - 1;
    assert.equal(chapterRows(s), 3);
    s.progress = .5;
    const closingRows = chapter.stops.at(-1).kind === 'chant' ? 1 : 3;
    assert.equal(chapterRows(s), closingRows);
    s.progress = 0;
    s.outcome = 'win';
    assert.equal(chapterRows(s), closingRows);
    assert.equal(chapterRows(begin(stage)), 1);
  }
});

function checkFrame(members) {
  for (const [i, { x, z, yaw, stride }] of members.entries()) {
    assert.ok(Math.abs(x) <= 8.75 && z >= -3.2 && z <= 0, `outside animation bounds at ${x}, ${z}`);
    assert.ok(Number.isFinite(yaw) && stride >= 0 && stride <= 1);
    for (let j = 0; j < i; j++) {
      const gap = Math.hypot(x - members[j].x, z - members[j].z);
      if (gap < .8 - 1e-8) assert.fail(`members ${i} and ${j} are only ${gap} apart`);
    }
  }
}

function checkRest(members, rows) {
  const depths = new Set(members.map(m => Math.round(m.z * 100)));
  assert.equal(depths.size, rows);
  for (const { yaw, stride } of members) {
    assert.ok(Math.cos(yaw) < -.999, 'the resting pose faces +Z');
    assert.ok(stride < .01, 'the walking cycle stops at rest');
  }
}

function animate(formation, rows, seconds, fps) {
  let walking = false;
  for (let i = 0; i < seconds * fps; i++) {
    formation.update(rows, 1 / fps);
    checkFrame(formation.members);
    walking ||= formation.members.some(m => m.stride > 0);
  }
  return walking;
}

for (let count = 15; count <= 20; count++) {
  test(`${count} animated members keep their spacing through row changes`, () => {
    const formation = createFormation(count);
    const { members } = formation;
    const cast = [...members];
    assert.equal(members.length, count);
    checkFrame(members);
    checkRest(members, 1);
    for (const [rows, fps] of [[2, 60], [3, 24], [1, 30]]) {
      assert.ok(animate(formation, rows, 7, fps), 'a row change shows a walking animation');
      assert.equal(formation.members, members);
      assert.equal(members.length, count);
      assert.ok(members.every((member, i) => member === cast[i]), 'the cast keeps its order');
      checkRest(members, rows);
    }
  });
}

test('pausing freezes the pose and a new row request takes over during motion', () => {
  const formation = createFormation(20);
  assert.ok(animate(formation, 3, .5, 60));
  const frozen = structuredClone(formation.members);
  formation.update(3, 0);
  assert.deepEqual(formation.members, frozen);
  animate(formation, 1, .25, 24);
  animate(formation, 2, 7, 30);
  checkRest(formation.members, 2);
});
