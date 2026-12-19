import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(
  new URL('../webapp/src/pages/Games/SnookerRoyal.jsx', import.meta.url), 'utf8'
);

test('Snooker selects its closer portrait opening only after a legal local placement', () => {
  assert.match(source, /const tryUpdatePlacement = \(raw, commit = false\) => \{[\s\S]*?currentHud\.turn !== 0[\s\S]*?resolveNearestFreeInHandSpot\(raw\)/);
  const handler = source.slice(
    source.indexOf('let openingPlacement = true;'),
    source.indexOf("dom.addEventListener('pointerdown', handleInHandDown);")
  );
  assert.match(handler, /const committed = Boolean\(finalPos && tryUpdatePlacement\(finalPos, true\)\)/);
  assert.match(handler, /if \(committed\) \{[\s\S]*?if \(openingPlacement && camera\.aspect < 0\.85 &&\s*!topViewRef\.current && !lookModeRef\.current && !cueGalleryStateRef\.current\?\.active &&\s*\(cameraBlendRef\.current \?\? 1\) >= 0\.98 &&\s*Math\.cos\(sph\.theta - Math\.PI\) > 0\.999\) \{\s*applyCameraBlend\(0\.64\);\s*\}\s*openingPlacement = false;/);
  assert.equal(handler.match(/applyCameraBlend\(/g)?.length, 1);
});
