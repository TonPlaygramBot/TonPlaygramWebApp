import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { poolRoyalHudLayout, poolRoyalSpinHudBottom, poolRoyalUiScale } from '../webapp/src/pages/Games/poolRoyalHudLayout.js';
import { billiardsPhysicalGuide } from '../webapp/src/pages/Games/billiardsPhysicalGuide.js';
import { spinFromScreenPoint } from '../webapp/src/pages/Games/poolRoyaleSpinUtils.js';

const source = (name) => readFileSync(new URL(`../webapp/src/pages/Games/${name}.jsx`, import.meta.url), 'utf8');
const snooker = source('SnookerRoyal');
const pool = source('PoolRoyale');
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
test('Both visible guides use real contact motion with legal applied spin, rather than inventing initial swerve', () => {
  for (const src of [pool,snooker]) {
    assert.match(src,/billiardsPhysicalGuide\(/);
    assert.match(src,/physicalCueLine\(physicalGuide, guideAimDir2D, powerStrength\)/);
    assert.match(src,/physicalGuide\.object\.direction\.x/);
    assert.match(src,/if \(!cueStick\.visible\)/);
  }
  const base={incoming:{x:0,y:1}, speed:1.8, distance:18, targetNormal:{x:.3,y:Math.sqrt(1-.09)},
    radius:1.3,restitution:.96,ballFriction:.105,cushionRestitution:.96,railFriction:.16};
  const angles=[-.75,0,.75].map(x=>{
    const response=billiardsPhysicalGuide({...base,spin:{x,y:0}});
    assert.ok(response);
    return Math.atan2(response.object.direction.x,response.object.direction.y);
  });
  assert.ok(angles[0]<angles[1] && angles[1]<angles[2]);
  assert.equal(billiardsPhysicalGuide({...base,speed:0,spin:{x:0,y:0}}),null);
  assert.equal(billiardsPhysicalGuide({...base,targetNormal:null,spin:{x:0,y:0}}),null);
});
