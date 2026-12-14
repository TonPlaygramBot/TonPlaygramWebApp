import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ATM_ATLAS_SIZE, ATM_HEADER_ROWS, ATM_SCREEN_ROWS, ATM_SOLID_UV, paintAtmArtwork
} from '../webapp/src/games/tirana-city-source/atmArtwork.mjs';
import {ATM_MOUNTS} from '../webapp/src/games/tirana-city-source/bankServiceData.mjs';

test('the vertex-colour casing samples neutral white, not the header or screen', () => {
  const capacity = ATM_ATLAS_SIZE ** 2;
  const raster = new Array(capacity);
  const ctx = {
    fillStyle: '',
    fillRect(x, y, w, h) {
      for (let row=y; row<y+h; row++) {
        raster.fill(this.fillStyle, row * ATM_ATLAS_SIZE + x, row * ATM_ATLAS_SIZE + x + w);
      }
    },
    fillText() {}
  };
  paintAtmArtwork(ctx);
  const sample = (x,y)=>raster[Math.floor(y)*ATM_ATLAS_SIZE+Math.floor(x)];
  const [u,v] = ATM_SOLID_UV;
  assert.equal(sample(u*ATM_ATLAS_SIZE,(1-v)*ATM_ATLAS_SIZE),'#ffffff');
  const middle = rows=>(rows[0]+rows[1])/2;
  assert.equal(sample(8,middle(ATM_HEADER_ROWS)),'#183744');
  assert.equal(sample(8,middle(ATM_SCREEN_ROWS)),'#102736');
  assert.ok(ATM_SCREEN_ROWS[1]+24 < (1-v)*ATM_ATLAS_SIZE);
});

test('the appearance pass retains the 35 existing wall mounts and their width', () => {
  assert.equal(ATM_MOUNTS.length,35);
  assert.equal(new Set(ATM_MOUNTS.map(site=>site.id)).size,35);
  assert.ok(ATM_MOUNTS.every(site=>site.width===.82&&Number.isFinite(site.yaw)));
});
