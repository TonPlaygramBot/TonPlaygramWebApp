import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { parse } from '@babel/parser';
import { poolRoyalHudLayout, poolRoyalSpinHudBottom, poolRoyalUiScale } from '../webapp/src/pages/Games/poolRoyalHudLayout.js';
import { poolCueGuideResponse } from '../webapp/src/pages/Games/poolRoyaleGuideResponse.js';
import { normalizeSpinInput, spinFromScreenPoint } from '../webapp/src/pages/Games/poolRoyaleSpinUtils.js';

const source = (name) => readFileSync(new URL(`../webapp/src/pages/Games/${name}.jsx`, import.meta.url), 'utf8');
const snooker = source('SnookerRoyal');
const pool = source('PoolRoyale');
function extractFunction(src, name) {
  const node = parse(src, { sourceType: 'module', plugins: ['jsx'] }).program.body
    .find((n) => n.type === 'FunctionDeclaration' && n.id.name === name);
  assert.ok(node, name);
  return new Function('THREE', 'poolCueGuideResponse', 'normalizeSpinInput', 'BALL_R',
    `return (${src.slice(node.start,node.end)})`)(THREE, poolCueGuideResponse, normalizeSpinInput, 1);
}
test('Snooker and Pool use the same spin-only sizing and placement by graphics rate and input', () => {
  for (const src of [pool, snooker]) {
    assert.match(src, /poolRoyalSpinHudBottom\(portraitViewport, chromeUiLiftPx\)/);
    assert.match(src, /className=\{`absolute z-40 \$\{showPlayerControls/);
  }
  assert.match(pool, /poolRoyalUiScale\(detectCoarsePointer\(\), spinUiFps\)/);
  assert.match(snooker, /poolRoyalUiScale\(coarsePointer, activeFrameRateOption\?\.fps\)/);
  for (const [fps, multiplier] of [[30, 1], [60, 1], [90, 1.04], [120, 1.08]]) {
    for (const coarse of [true, false]) for (const portrait of [true, false]) for (const chrome of [0, 10]) {
      const uiScale = poolRoyalUiScale(coarse, fps);
      const bottom = poolRoyalSpinHudBottom(portrait, chrome);
      const { spin } = poolRoyalHudLayout({ uiScale, portrait, bottom });
      assert.equal(uiScale, (coarse ? 0.7 : 1) * multiplier);
      assert.equal(spin.bottom, (portrait ? 46 : 54) + chrome);
      assert.equal(spin.right, portrait ? 2 : 4);
      assert.equal(spin.transform, `scale(${uiScale * 0.88})`);
      const size = 124 * uiScale * 0.88;
      const rect = { left: 20, top: 40, width: size, height: size };
      const at = (x, y) => spinFromScreenPoint(20 + x * size, 40 + y * size, rect);
      assert.ok(at(.8,.5).x > 0 && at(.2,.5).x < 0 && at(.5,.2).y > 0 && at(.5,.8).y < 0);
      assert.ok(Math.hypot(at(.5,.5).x, at(.5,.5).y) < 1e-12);
    }
  }
});
test('Snooker follow/draw/stun and side-spin aim forecasts match actual Pool adapter', () => {
  const snookerGuide = extractFunction(snooker, 'resolveCueFollowGuide');
  const poolGuide = extractFunction(pool, 'resolveCueFollowPreview');
  const aim = new THREE.Vector2(0, 1);
  const tangent = new THREE.Vector2(1, 0);
  const to3 = v => v && new THREE.Vector3(v.x, 0, v.y);
  for (const ballImpact of [false, true]) for (const powerStrength of [0, .2, 1]) {
    for (const spin of [{x:0,y:0},{x:0,y:.68},{x:0,y:-.68},{x:.5,y:0},{x:-.4,y:.5}]) {
      for (const target of [null, new THREE.Vector2(0,1), new THREE.Vector2(.6,.8)]) {
        const cueDir = target?.x === 0 ? null : tangent;
        const alignment = Math.abs(target?.dot(aim) ?? 0);
        const cuePowerStrength = powerStrength * Math.sqrt(1 - alignment ** 2);
        const expected = poolGuide({ cueDir:to3(cueDir), aimDir:to3(aim), spin, powerStrength, cuePowerStrength, ballImpact });
        const actual = snookerGuide(cueDir, aim, target, spin, powerStrength, ballImpact);
        assert.ok(actual.direction.distanceTo(expected.dir) < 1e-12);
        assert.ok(Math.abs(actual.length - expected.length) < 1e-12);
        assert.equal(actual.backwards, expected.backwards);
      }
    }
  }
  assert.match(snooker, /resolveCueFollowGuide\(\s*cueDir, guideAimDir2D, targetDir, physicsSpin/);
  assert.match(snooker, /resolveCueFollowGuide\(\s*cueDir, guideAimDir2D, targetDir, remotePhysicsSpin/);
});
