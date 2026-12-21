import assert from 'node:assert/strict';
import test from 'node:test';
import { LANE, PIN_LAYOUT, FULL_RACK, simulateBowlingRoll } from '../webapp/src/games/bowling-royale/bowlingCore.mjs';

// Gameplay envelope, not USBC equipment certification. Dimensions reference:
// https://images.bowl.com/bowl/media/assets/usbc/equipment%20specs/es_manual.pdf#page=31
// Average bowler reference (17 mph): https://bowl.com/equipment-specifications/equipment
const PIN_SPACE = .3048;
const METERS_PER_INCH = .0254;
const MPH_PER_MPS = 2.2369362921;
const idMirror = new Map(PIN_LAYOUT.map((pin) => [
  pin.id,
  PIN_LAYOUT.find((copy) => copy.z === pin.z && copy.x === -pin.x).id
]));

function maskMirror(mask) {
  let result = 0;
  for (const [id, reflected] of idMirror) {
    if (mask & (1 << (id - 1))) result |= 1 << (reflected - 1);
  }
  return result;
}

function interpolateX(points, atZ) {
  const i = points.findIndex((p) => p.z >= atZ);
  assert.ok(i > 0);
  const [a,b] = [points[i-1],points[i]];
  const k = (atZ-a.z)/(b.z-a.z);
  return a.x + (b.x-a.x)*k;
}

function speed(a,b) {
  return Math.hypot(b.x-a.x,b.z-a.z)/(b.t-a.t);
}

test('approach width, lane length and every adjacent pin spot match ten-pin proportions', () => {
  assert.ok(LANE.width >= 41 * METERS_PER_INCH && LANE.width <= 42 * METERS_PER_INCH);
  assert.ok(Math.abs(LANE.pinDeckZ - 60 * .3048) < .001);
  assert.ok(Math.abs(LANE.length - (62*12+10.1875) * METERS_PER_INCH) < .005);
  let adjacentPairs = 0;
  for (let i=0;i<PIN_LAYOUT.length;i++) {
    const a=PIN_LAYOUT[i];
    for (const b of PIN_LAYOUT.slice(i+1)) {
      const distance=Math.hypot(a.x-b.x,a.z-b.z);
      assert.ok(distance >= PIN_SPACE - 1e-12);
      if (Math.abs(distance-PIN_SPACE) < 1e-12) adjacentPairs++;
    }
  }
  assert.equal(adjacentPairs,18);
  const sideMargin=LANE.width/2-Math.abs(PIN_LAYOUT.at(-1).x);
  assert.ok(sideMargin >= 2.5*METERS_PER_INCH && sideMargin <= 3*METERS_PER_INCH);
});

test('neutral release rolls straight, signed hook is late, and spin direction mirrors', () => {
  const straight = simulateBowlingRoll({start:0,aim:0,spin:0,power:.52});
  const left = simulateBowlingRoll({start:0,aim:0,spin:-.82,power:.52});
  const right = simulateBowlingRoll({start:0,aim:0,spin:.82,power:.52});
  const early=LANE.pinDeckZ*.33, middle=LANE.pinDeckZ*.62, late=LANE.pinDeckZ*.94;
  const [a,b,c]=[early,middle,late].map((z)=>interpolateX(right.ballPath,z));
  assert.ok(Math.abs(interpolateX(straight.ballPath,late)) < .00001);
  assert.ok(a > 0 && a < .005);
  assert.ok(b > a && b < .037);
  assert.ok(c > b*3 && c > .11 && c < .18);
  for (const z of [early,middle,late]) {
    assert.ok(Math.abs(interpolateX(left.ballPath,z)+interpolateX(right.ballPath,z)) < 1e-10);
  }
});

test('ball speed changes arrival time, contact causes deflection and transfers rather than creates ball speed', () => {
  const sequence = [.25,.52,.65,.95].map((power) => {
    const outcome=simulateBowlingRoll({start:-.27,aim:.19,spin:.25,power});
    const first=outcome.pinEvents[0];
    const i=outcome.ballPath.findIndex((point)=>point.t>=first.t);
    const pre=speed(outcome.ballPath[i-2],outcome.ballPath[i-1]);
    const post=speed(outcome.ballPath[i],outcome.ballPath[i+1]);
    assert.ok(post>0 && post<pre*.90);
    const slope = (a,b) => (b.x-a.x)/(b.z-a.z);
    const approach = slope(outcome.ballPath[i-2],outcome.ballPath[i-1]);
    const departure = slope(outcome.ballPath[i],outcome.ballPath[i+1]);
    assert.ok(Math.abs(departure-approach) > .018);
    return { power, time:first.t, pre, post };
  });
  assert.ok(sequence.every(({time},i)=>i===0 || time<sequence[i-1].time));
  assert.ok(Math.abs(sequence[1].pre*MPH_PER_MPS-17)<.5);
  assert.ok(sequence.at(0).time>2.9 && sequence.at(-1).time<1.9);
});

test('225 mirrored full-rack shots have identical counts and reflected knocked pins', () => {
  let cases=0;
  for (const start of [-.75,-.37,0,.42,.72])
    for (const aim of [.05,.14,.22,.35,.54])
      for (const spin of [-.65,0,.42])
        for (const power of [.43,.71,.92]) {
          const shot=simulateBowlingRoll({start,aim,spin,power},FULL_RACK);
          const mirror=simulateBowlingRoll({start:-start,aim:-aim,spin:-spin,power},FULL_RACK);
          assert.equal(mirror.knockedCount,shot.knockedCount);
          assert.equal(mirror.standingMask,maskMirror(shot.standingMask));
          assert.equal(mirror.gutter,shot.gutter);
          assert.ok(Math.abs(mirror.duration-shot.duration)<1e-10);
          cases++;
        }
  assert.equal(cases,225);
});

test('split/corner and open-deck deliveries cannot fabricate extra knocked pins', () => {
  const split=(1<<6)|(1<<9);
  for (const side of [-1,1]) {
    const hit=simulateBowlingRoll({start:side*.9,aim:side*.73,power:.70},split);
    assert.deepEqual(hit.knockedIds,[side<0?7:10]);
    assert.equal(hit.gutter,false);
    const missed=simulateBowlingRoll({start:side*.9,aim:side*.91,power:.7},split);
    assert.equal(missed.knockedCount,0);
    assert.equal(missed.standingMask,split);
    assert.equal(missed.gutter,true);
  }
  const noRack=simulateBowlingRoll({aim:0,spin:0,power:.7},0);
  assert.equal(noRack.knockedCount,0);
  assert.deepEqual(noRack.pinEvents,[]);
});
