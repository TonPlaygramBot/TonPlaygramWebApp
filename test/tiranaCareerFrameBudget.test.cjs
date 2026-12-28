const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const web = require('node:module').createRequire(path.resolve(__dirname, '../webapp/package.json'));
const ts = web('typescript');

function load(file) {
  const source = fs.readFileSync(path.resolve(__dirname, '../webapp/src/games', file), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {exports});
  return exports;
}

const {CareerFrameBudget, AutomaticGraphics, DynamicResolution, GRAPHICS_PROFILES} =
  load('tiranastreets-november/graphicsQuality.ts');
const {renderPixelRatio} = load('tiranastreets/renderSettings.ts');

function fixture(ceiling = 'balanced', deviceRatio = 1, width = 390, height = 844) {
  const budget = new CareerFrameBudget();
  const resolution = new DynamicResolution();
  const graphics = new AutomaticGraphics(ceiling);
  const native = () => renderPixelRatio(width, height, deviceRatio, GRAPHICS_PROFILES[graphics.preset].pixelRatio);
  const dpr = () => native() * resolution.scale;
  let stamp = 0;
  budget.record(stamp, 60, resolution, graphics);
  return {
    resolution, graphics, dpr,
    suspend: () => budget.suspend(resolution, graphics),
    draw(ms, target = 60) {
      const previous = dpr();
      stamp += ms;
      const sample = budget.record(stamp, target, resolution, graphics);
      if (sample?.changed) resolution.rebase(previous, native());
      return sample;
    }
  };
}

test('very slow active frames still reduce Career resolution without discarding nearby detail first', () => {
  const game = fixture();
  for (let i = 0; i < 5; i++) game.draw(600);
  assert.equal(game.resolution.scale, 1);
  const sample = game.draw(600);
  assert.ok(Math.abs(sample.fps - 1000/600) < 1e-6);
  assert.equal(game.resolution.scale, .9);
  assert.equal(game.graphics.preset, 'balanced');
});

test('one upload per window counts in raw FPS but cannot cause a downgrade or promote a constrained renderer', () => {
  for (const initial of [1, .8]) {
    const game = fixture();
    game.resolution.rebase(initial, 1);
    for (let i = 0; i < 7; i++) {
      for (let f = 0; f < 60; f++) game.draw(16);
      const sample = game.draw(1040);
      assert.equal(sample.fps, 30.5);
      assert.equal(game.resolution.scale, initial);
    }
  }
});

test('pause without frames and a change of cap each start a fresh streak', () => {
  const game = fixture();
  const slow = (cap) => { for (let i = 0; i < 20; i++) game.draw(50, cap); };
  slow(60);
  game.suspend();
  assert.equal(game.draw(60000), undefined);
  slow(60);
  assert.equal(game.resolution.scale, 1);
  assert.equal(game.draw(50, 50), undefined);
  slow(50);
  assert.equal(game.resolution.scale, 1);
  slow(50);
  assert.equal(game.resolution.scale, .9);
});

test('a profile downgrade never increases shaded pixels, including 1x and pixel-capped displays', () => {
  for (const dimensions of [[1, 390, 844], [3, 360, 800], [2, 1920, 1080]]) {
    const game = fixture('high', ...dimensions);
    const changes = [];
    for (let i = 0; i < 1000; i++) {
      const previous = game.dpr();
      if (game.draw(50)?.changed) changes.push(game.graphics.preset);
      assert.ok(game.dpr() <= previous + 1e-9);
    }
    assert.deepEqual(changes, ['balanced', 'battery']);
    assert.equal(game.resolution.scale, .72);
    for (let i = 0; i < 20000; i++) game.draw(16);
    assert.equal(game.graphics.preset, 'high');
    assert.equal(game.resolution.scale, 1);
  }
});

test('preset recovery requires consecutive healthy full-resolution windows, including on 120 Hz settings', () => {
  const game = fixture();
  game.graphics.preset = 'battery';
  game.draw(1, 120);
  const window = (ms) => { for (let t = 0; t < 2000; t += ms) game.draw(ms, 120); };
  for (let i = 0; i < 5; i++) window(16);
  window(20);
  for (let i = 0; i < 5; i++) window(16);
  assert.equal(game.graphics.preset, 'battery');
  window(16);
  assert.equal(game.graphics.preset, 'balanced');
});
