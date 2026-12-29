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
const {FramePacer, renderPixelRatio} = load('tiranastreets/renderSettings.ts');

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

test('rounded 60 Hz callbacks retain full resolution while sustained 30 Hz still scales down', () => {
  for (const hz of [60, 30]) {
    const game = fixture(), pacer = new FramePacer();
    let previous = 0;
    for (let i = 0; i <= hz * 5; i++) {
      const stamp = Math.round(i * 1000 / hz);
      if (!pacer.shouldRender(stamp, 60, 'raf')) continue;
      game.draw(stamp - previous);
      previous = stamp;
    }
    assert.equal(game.resolution.scale, hz === 60 ? 1 : .9);
  }
});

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

const {CareerGpuTimer} = load('tiranastreets-november/street-career/CareerGpuTimer.ts');

function timerContext() {
  const ext = {TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2};
  return {
    CURRENT_QUERY: 3, QUERY_RESULT_AVAILABLE: 4, QUERY_RESULT: 5,
    next: 0, deletes: 0, current: null, ready: false, disjoint: false, lost: false,
    reads: 0, polls: 0, ends: 0, begins: 0, ns: 8_250_000,
    isContextLost() { return this.lost; },
    getExtension(name) { return name === 'EXT_disjoint_timer_query_webgl2' ? ext : null; },
    createQuery() { return {id: ++this.next}; },
    getQuery(target, selector) { return target === 1 && selector === this.CURRENT_QUERY ? this.current : undefined; },
    getParameter() { const disjoint = this.disjoint; this.disjoint = false; return disjoint; },
    getQueryParameter(query, selector) {
      if (selector === this.QUERY_RESULT_AVAILABLE) { this.polls++; return this.ready; }
      this.reads++;
      return this.ns;
    },
    beginQuery(target, query) { this.begins++; this.current = query; this.ready = false; },
    endQuery() { this.ends++; this.current = null; },
    deleteQuery() { this.deletes++; }
  };
}

test('GPU diagnostics never read pending results or allocate a query per draw', () => {
  const gl = timerContext(), timer = new CareerGpuTimer(gl);
  for (let time = 0; time < 1000; time++) { timer.begin(time); timer.end(); }
  assert.equal(gl.next, 1);
  assert.equal(gl.begins, 1);
  assert.equal(gl.ends, 1);
  assert.equal(gl.polls, 3);
  assert.equal(gl.reads, 0);
  assert.equal(timer.ms, undefined);
  gl.ready = true;
  timer.begin(1000); timer.end();
  assert.equal(timer.ms, 8.25);
  assert.equal(gl.reads, 1);
  assert.equal(gl.next, 1);
  assert.equal(gl.ends, 2);
  timer.dispose(); timer.dispose();
  assert.equal(gl.deletes, 1);
  assert.equal(timer.ms, undefined);
});

test('discard interrupted GPU samples and clear stale diagnostics', () => {
  const gl = timerContext(), timer = new CareerGpuTimer(gl);
  timer.begin(0); timer.end();
  gl.ready = true;
  timer.begin(250); timer.end();
  assert.equal(timer.ms, 8.25);
  gl.disjoint = gl.ready = true;
  timer.begin(500); timer.end();
  assert.equal(timer.ms, undefined);
  assert.equal(gl.reads, 1);
  gl.ready = true;
  timer.begin(750); timer.end();
  assert.equal(timer.ms, 8.25);
  timer.begin(3000); timer.end();
  assert.equal(timer.ms, undefined);
  timer.dispose();
});

test('never close another active profiler query or consume its disjoint flag', () => {
  const gl = timerContext(), other = {};
  gl.current = other;
  gl.disjoint = true;
  const timer = new CareerGpuTimer(gl);
  timer.begin(0); timer.end();
  assert.equal(gl.next, 0);
  assert.equal(gl.disjoint, true);
  gl.current = null;
  timer.begin(250);
  gl.current = other;
  timer.end();
  assert.equal(gl.current, other);
  assert.equal(gl.ends, 0);
  assert.equal(gl.deletes, 1);
});

test('release an interrupted draw, but issue no GL commands after context loss', () => {
  for (const lost of [true, false]) {
    const gl = timerContext(), timer = new CareerGpuTimer(gl);
    timer.begin(0);
    gl.lost = lost;
    timer.dispose(); timer.end(); timer.begin(500);
    assert.equal(gl.ends, lost ? 0 : 1);
    assert.equal(gl.deletes, lost ? 0 : 1);
    assert.equal(gl.begins, 1);
    assert.equal(timer.ms, undefined);
  }
});

test('WebGL1, denied extension, blocked query or unavailable allocation omit GPU time', () => {
  for (const context of [{}, {getExtension: () => null}, {getExtension() { throw Error('denied'); }},
    {createQuery: () => null}, {getQuery() { throw Error('blocked'); }}]) {
    const gl = Object.keys(context).length ? Object.assign(timerContext(), context) : context;
    const timer = new CareerGpuTimer(gl);
    timer.begin(0); timer.end(); timer.dispose();
    assert.equal(timer.ms, undefined);
    assert.ok(!gl.begins);
  }
});
