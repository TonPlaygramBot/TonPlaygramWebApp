import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { fixedClock, tick } from '../webapp/src/games/tiranastreets-november/revolucion/fixedClock.mjs';
import { cancelArcade, commandArcade, kits } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';

const idle = Object.freeze({ x: 0, y: 0, action: false, sprint: false });
const practice = (lane = 'contact', police = false) =>
  begin(0, false, { ...preset('sandbox'), practice: lane, count: 30, police });
const send = (s, type, extra) => commandArcade(s, { type, ...extra });
const select = (s, kind) => send(s, 'select', { kind });

function tap(s) {
  send(s, 'down');
  send(s, 'up');
}

function run(s, count = 1) {
  for (let i = 0; i < count; i++) step(s, idle, tick);
}

// Practice uses the same crowd, rigs and fixed-step clocks as free sessions.
// Assert against the practice partner, not the order of ambient NPC events.
for (const kind of ['pad', 'chalk', 'ink', 'bloom']) {
  test(kind + ' resolves once in each practice lane with current or legacy role settings', () => {
    for (const police of [false, true]) for (const lane of ['contact', 'guard', 'panel']) {
      const s = practice(lane, police);
      const d = s.duel;
      const other = d.actors[d.partner];
      assert.equal(other, s.session.crowd.agents[d.partner]);
      const health = other.duel.health, armor = other.duel.armor;
      const stock = { ...d.player.ammo };
      select(s, kind);
      // Two taps arrive before the next frame. A busy action cannot start again.
      tap(s);
      tap(s);
      const phases = new Set();
      const cues = [];
      let spent = false;
      for (let i = 0; i < 96; i++) {
        run(s);
        const action = d.player.action;
        if (action) phases.add(action.phase);
        if (action?.spent && !spent) {
          spent = true;
          assert.ok(s.stamina <= 100 - kits[kind].cost);
          if (kind !== 'pad') stock[kind]--;
        }
        for (const cue of d.sounds.splice(0)) {
          if (cue.author === -1) {
            assert.ok(d.effects.includes(cue));
            cues.push(cue);
          }
        }
      }
      assert.deepEqual([...phases], ['wind', 'active', 'follow', 'recover']);
      assert.ok(spent);
      assert.equal(d.held, false);
      assert.equal(d.player.action, null);
      assert.deepEqual(d.player.ammo, stock);
      assert.equal(cues.length, 1);
      const [cue] = cues;
      assert.equal(cue.kind, kind);
      assert.equal(cue.target, lane === 'panel' ? null : d.partner);
      assert.equal(cue.material, { contact: 'body', guard: 'shield', panel: 'glass' }[lane]);
      assert.equal(cue.result, { contact: 'hit', guard: 'blocked', panel: 'miss' }[lane]);
      assert.equal(d.score, lane === 'contact' && kind !== 'bloom' ? 1 : 0);
      const cost = lane === 'contact' && !['bloom','pad'].includes(kind) ? kits[kind].points : 0;
      assert.equal(other.duel.armor, Math.max(0, armor - cost));
      assert.equal(other.duel.health, health - Math.max(0, cost - armor));
      assert.equal(cue.points, health - other.duel.health);
      assert.equal(d.zones.length, Number(kind === 'bloom' && lane === 'contact'));
      assert.equal(d.shots.length, 0);
    }
  });
}

test('the ink bubble charges during windup, releases once and requires a new input edge', () => {
  const s = practice();
  const { player } = s.duel;
  const before = player.ammo.ink;
  select(s, 'ink');
  send(s, 'down');
  for (let i = 0; i < 75; i++) {
    send(s, 'down');
    run(s);
  }
  assert.equal(player.action.phase, 'wind');
  assert.equal(player.action.charge, 1);
  assert.equal(player.ammo.ink, before);
  assert.equal(s.duel.shots.length, 0);
  send(s, 'up');
  send(s, 'up');
  run(s, 90);
  assert.equal(player.ammo.ink, before - 1);
  assert.equal(s.duel.score, 1);
  assert.equal(player.action, null);
  player.ammo.ink = 0;
  tap(s);
  run(s, 30);
  assert.equal(player.ammo.ink, 0);
  assert.equal(player.action, null);
  assert.equal(s.duel.score, 1);
});

test('a cancelled gesture, kit change or pause interrupts windup before spending stock', () => {
  for (const reason of ['cancel', 'select', 'pause']) {
    const s = practice();
    const d = s.duel;
    const stock = { ...d.player.ammo };
    select(s, 'chalk');
    send(s, 'down');
    run(s, 5);
    assert.equal(d.player.action.phase, 'wind');
    if (reason === 'pause') {
      send(s, 'up');
      cancelArcade(s);
    } else if (reason === 'select') select(s, 'pad');
    else send(s, 'cancel');
    run(s, 50);
    assert.equal(d.last.result, 'interrupted');
    assert.equal(d.player.action, null);
    assert.equal(d.held, false);
    assert.deepEqual(d.player.ammo, stock);
    assert.equal(s.stamina, 100);
    assert.equal(d.commands.length, 0);
    assert.equal(d.sounds.some(cue => cue.author === -1), false);
    assert.equal(d.score, 0);
  }
});

test('a pause freezes a released object, resume completes it and restart owns fresh state', () => {
  const s = practice();
  const d = s.duel, clock = fixedClock();
  select(s, 'chalk');
  tap(s);
  const simulate = dt => step(s, idle, dt);
  clock(tick / 2, simulate);
  assert.equal(d.commands.length, 3);
  clock(tick / 2, simulate);
  assert.equal(d.commands.length, 0);
  for (let i = 0; i < 40 && !d.shots.length; i++) run(s);
  assert.equal(d.shots.length, 1);
  cancelArcade(s);
  const frozen = structuredClone(d.shots);
  clock(0, simulate);
  assert.deepEqual(d.shots, frozen);
  const restart = practice();
  assert.notEqual(restart.duel.actors[0], d.actors[0]);
  assert.equal(restart.duel.player.ammo.chalk, d.player.ammo.chalk + 1);
  assert.equal(restart.duel.player.selected, null);
  assert.equal(restart.duel.shots.length, 0);
  assert.equal(restart.duel.engaged, false);
  for (let i = 0; i < 12; i++) clock(9 * tick, simulate);
  assert.equal(d.score, 1);
  assert.equal(d.shots.length, 0);
  assert.equal(restart.duel.score, 0);
  assert.equal(restart.duel.last, null);
});

test('empty space and scenery give no points and transient effects expire', () => {
  for (const [kind, material] of [['pad', ''], ['chalk', 'asphalt'], ['ink', 'wall'], ['bloom', 'asphalt']]) {
    const s = practice();
    const d = s.duel;
    select(s, kind);
    send(s, 'aim', { x: Math.PI / 4, y: 0 });
    send(s, 'aim', { x: Math.PI / 4, y: material === 'asphalt' ? -.7 : 0 });
    assert.equal(d.commands.length, 2);
    tap(s);
    let rebound = false, field = false, flash = false;
    const audio = [];
    for (let i = 0; i < 300; i++) {
      run(s);
      rebound ||= d.shots.some(item => item.resting);
      field ||= d.zones.length > 0;
      flash ||= d.effects.some(effect => effect.author === -1);
      for (const cue of d.sounds.splice(0)) if (cue.author === -1) audio.push(cue.material);
    }
    assert.equal(d.last.result, 'miss');
    assert.equal(d.last.material, material);
    assert.equal(d.last.target, null);
    assert.equal(d.score, 0);
    assert.equal(rebound, kind === 'chalk');
    assert.equal(field, kind === 'bloom');
    assert.equal(d.shots.length, 0);
    assert.equal(d.zones.length, 0);
    assert.ok(d.effects.every(effect => effect.author !== -1));
    // A gesture in empty space gives feedback but has no surface to sound or mark.
    assert.equal(flash, Boolean(material));
    assert.deepEqual(audio, material ? [material] : []);
  }
});

test('the bonus, spectator camera and final result do not accept arcade inputs', () => {
  const spectator = practice(), finished = practice();
  spectator.session.camera.kind = 'spectator';
  finished.outcome = 'win';
  for (const s of [spectator, finished, begin(0, true)]) {
    select(s, 'bloom');
    tap(s);
    assert.equal(s.duel.commands.length, 0);
    run(s);
    assert.equal(s.duel.player.selected, null);
    assert.equal(s.duel.engaged, false);
  }
});

test('guard and dodge can interrupt a windup from either control scheme', () => {
  for (const create of [() => begin(0), practice]) for (const command of ['guardOn', 'dodge']) {
    const s = create();
    const d = s.duel;
    const before = d.player.ammo.ink;
    select(s, 'ink');
    send(s, 'down');
    run(s, 5);
    send(s, command);
    run(s, 9);
    assert.equal(d.last.result, 'interrupted');
    assert.equal(d.player.ammo.ink, before);
    assert.equal(d.held, false);
    assert.ok(s.stamina < 100);
    if (command === 'guardOn') {
      assert.ok(d.player.guard > 0);
      send(s, 'guardOff');
      run(s);
      assert.equal(d.player.guard, 0);
    } else {
      assert.ok(d.player.dash > 0);
      run(s, 20);
      assert.equal(d.player.dash, 0);
    }
  }
});

test('ending the story attempt releases held controls and clears airborne objects', () => {
  for (const kind of ['ink', 'bloom']) {
    const s = begin(0);
    const d = s.duel;
    select(s, kind);
    send(s, 'down');
    if (kind === 'bloom') {
      send(s, 'up');
      run(s, Math.ceil(kits.bloom.wind / tick) + 2);
      assert.equal(d.shots.length, 1);
    } else {
      run(s, 5);
      assert.equal(d.held, true);
      assert.equal(d.player.action.phase, 'wind');
    }
    s.seconds = tick / 2;
    run(s);
    assert.equal(s.outcome, 'timeout');
    assert.equal(d.held, false);
    assert.equal(d.player.action, null);
    assert.equal(d.shots.length, 0);
    assert.equal(d.effects.length, 0);
  }
});

test('a bloom field requires proximity, line of sight and a shared surface before slowing anyone', () => {
  // Keep the same field across these runs to isolate the environment query
  // from the separate test of the bloom's flight and impact.
  const open = practice(), screened = practice('panel'), raised = practice();
  const distant = practice(), overlap = practice();
  raised.player.level = .8;
  for (const s of [open, screened, raised, distant, overlap]) {
    const d = s.duel;
    const field = { id: 1, author: -1, x: 0, z: -1.15, y: .015, age: 0, radius: 1.6, life: .2 };
    if (s === distant) field.z = -1.9;
    d.zones.push(field);
    if (s === overlap) d.zones.push({ ...field, id: 2 });
    run(s, 6);
    // The partner remains on the field side of the panel in every case.
    assert.ok(d.actors[d.partner].duel.slow > 0);
    const affected = s === open || s === overlap;
    assert.equal(d.player.slow > 0, affected);
    assert.equal(d.player.balance < 100, affected);
    assert.equal(s.stamina < 100, affected);
  }
  assert.equal(overlap.stamina, open.stamina);
  assert.equal(overlap.duel.player.balance, open.duel.player.balance);
  for (const s of [open, screened, raised, distant, overlap]) {
    run(s, 24);
    assert.equal(s.duel.zones.length, 0);
    assert.equal(s.duel.player.slow, 0);
    assert.equal(s.duel.actors[s.duel.partner].duel.slow, 0);
    assert.equal(s.stamina, 100);
    assert.equal(s.duel.player.balance, 100);
  }
});

test('the same input timeline at 30, 60 and 120 Hz produces identical fixed steps and results', () => {
  function replay(hz) {
    const s = practice(), d = s.duel, clock = fixedClock();
    const cues = [];
    let steps = 0;
    for (let frame = 0; frame < 3 * hz; frame++) {
      if (!frame) {
        select(s, 'bloom');
        tap(s);
      }
      if (frame === 1.5 * hz) {
        select(s, 'ink');
        send(s, 'down');
      }
      if (frame === 2 * hz) send(s, 'up');
      steps += clock(1 / hz, dt => step(s, idle, dt));
      for (const cue of d.sounds.splice(0)) {
        if (cue.author === -1) cues.push([cue.kind, cue.time, cue.target, cue.result, cue.points]);
      }
    }
    assert.equal(steps, 180);
    assert.deepEqual(cues.map(c => c[0]), ['bloom', 'ink']);
    return { cues, player: d.player, partner: d.actors[d.partner], activeFields: d.zones,
      shots: d.shots, score: d.score, elapsed: s.elapsed, tension: s.session.tension };
  }
  const reference = replay(60);
  assert.deepEqual(replay(30), reference);
  assert.deepEqual(replay(120), reference);
});

test('a Story exchange contributes to the current push only inside the checkpoint circle', () => {
  for (const inside of [true, false]) {
    const s = begin(0), stop = s.chapter.stops[0];
    s.player.x = stop.x;
    s.player.z = stop.z + (inside ? 0 : 5);
    run(s);
    assert.equal(s.clash.active, inside);
    const initial = s.clash.ground;
    select(s, 'ink');
    tap(s);
    for (let i = 0; i < 60 && !s.duel.last; i++) run(s);
    // Either response is valid here. The moving line owns its shield timing.
    assert.ok(['hit', 'blocked'].includes(s.duel.last?.result));
    assert.equal(s.duel.last.author, -1);
    assert.equal(s.progress > 0, inside);
    assert.equal(s.clash.ground > initial, inside);
    assert.ok(s.progress < stop.hold);
    assert.equal(s.index, 0);
    assert.equal(s.outcome, '');
  }
});

test('an exhausted participant recovers in place before the protection timer expires', () => {
  const s = practice('contact', true);
  const d = s.duel, partner = d.actors[d.partner];
  const pose = partner.duel;
  pose.armor = 0;
  pose.health = 1;
  select(s, 'chalk');
  tap(s);
  for (let i = 0; i < 60 && !d.last; i++) run(s);
  assert.equal(d.last.target, partner.id);
  assert.equal(d.last.points, 1);
  assert.equal(pose.health, 0);
  assert.ok(pose.fall > 0 && pose.stun > 0);
  run(s, Math.ceil(pose.fall / tick) + 1);
  assert.equal(pose.fall, 0);
  assert.equal(pose.stun, 0);
  assert.ok(pose.health > 0 && pose.immunity > 0);
  run(s, Math.ceil(pose.immunity / tick) + 1);
  assert.equal(pose.immunity, 0);
  assert.equal(d.actors[d.partner], partner);
  assert.equal(d.score, 1);
});

test('a blocking drill stays ready between kit changes with current or legacy role settings', () => {
  for (const police of [false, true]) {
    const s = practice('guard', police);
    for (const kind of Object.keys(kits)) {
      run(s, 120);
      select(s, kind);
      send(s, 'down');
      if (kind === 'ink') run(s, 45);
      send(s, 'up');
      run(s, 54);
      assert.equal(s.duel.last.kind, kind);
      assert.equal(s.duel.last.result, 'blocked');
      assert.equal(s.duel.last.target, s.duel.partner);
      assert.equal(s.duel.score, 0);
    }
  }
});

test('every kit can be cancelled before release and exhausted supplies cannot start', () => {
  for (const kind of Object.keys(kits)) {
    const s = practice();
    const { player } = s.duel;
    const before = { ...player.ammo };
    select(s, kind);
    send(s, 'down');
    run(s, 8);
    cancelArcade(s);
    send(s, 'cancel'); // capture cleanup after the pause
    assert.equal(s.duel.commands.length, 0);
    assert.equal(s.duel.last.result, 'interrupted');
    assert.deepEqual(player.ammo, before);
    assert.equal(s.duel.shots.length + s.duel.zones.length, 0);
    run(s, 75);
    if (kind === 'pad') s.stamina = 0;
    else player.ammo[kind] = 0;
    tap(s);
    run(s, 1);
    assert.equal(player.action, null);
    assert.equal(s.duel.last.id, 1); // nearby NPCs have independent action IDs
  }
});

if (process.env.RV_BENCH === '1') {
  test('measure live Sandbox with local exchanges and all four items', t => {
    const items = Object.keys(kits);
    const warmup = 600, samples = 2400;
    for (const count of [30, 60, 100]) {
      const s = begin(0, false, { ...preset('sandbox'), count });
      const times = [];
      for (let i = 0; i < warmup + samples; i++) {
        if (i % 120 === 0) {
          select(s, items[(i / 120) % items.length]);
          tap(s);
        }
        const start = performance.now();
        step(s, idle, tick);
        if (i >= warmup) times.push(performance.now() - start);
        // Drain presentation queues as the client does.
        s.events.length = s.duel.sounds.length = 0;
      }
      assert.equal(s.outcome, '');
      assert.ok(s.duel.engaged && s.duel.serial >= 10);
      times.sort((a,b) => a-b);
      t.diagnostic(count + ' participants · median ' + times[samples / 2].toFixed(3) + ' ms · p95 ' +
        times[samples * .95].toFixed(3) + ' ms · ' + s.duel.serial + ' total actions');
    }
  });
}

test('two foam blocks rest just that panel and it returns with its owner unharmed', () => {
  const s = practice('guard');
  const d = s.duel, a = d.actors[d.partner];
  select(s, 'pad');
  for (let n = 1; n <= 2; n++) {
    tap(s);
    run(s, 90);
    assert.equal(d.last.result, 'blocked');
    assert.equal(!!d.last.panelReset, n === 2);
    assert.equal(d.sounds.filter(e => e.author === -1).length, n);
    assert.equal(a.duel.guard, n === 2 ? 0 : 1);
    assert.equal(a.duel.panelDown, n === 2);
    assert.equal(a.duel.health, 100);
    assert.equal(a.duel.armor, 20);
  }
  run(s, 90);
  assert.equal(a.duel.panelRest, 0);
  assert.equal(a.duel.panelDown, false);
  assert.equal(a.duel.guard, 1);
});

test('festival capsules colour one truck per contact without changing the water cycle', () => {
  const s = practice();
  const [first, second] = s.trucks;
  Object.assign(s.player, {x:first.x, z:first.z+6});
  select(s, 'bloom');
  for (let n = 1; n <= 4; n++) {
    tap(s);
    run(s, 110);
    assert.equal(s.duel.last.vehicle, 0);
    assert.equal(s.duel.score, n);
    assert.equal(s.duel.player.ammo.bloom, 5 - n);
    assert.equal(first.colour, Math.min(3, n));
    assert.equal(second.colour, 0);
    assert.equal(first.state, 'parked');
    assert.equal(first.water, 1);
  }
  assert.equal(practice().trucks[0].colour, 0);
});

test('a nearer panel or participant intercepts Bloom without painting the truck or affecting people', () => {
  for (const lane of ['contact', 'guard', 'panel']) {
    const s = practice(lane);
    const a = s.duel.actors[s.duel.partner];
    Object.assign(s.trucks[0], {x:0, z:-8, homeZ:-8});
    select(s,'bloom');
    tap(s);
    for (let frame = 0; frame < 95; frame++) {
      run(s);
      assert.equal(a.duel.slow, 0);
      assert.equal(s.duel.player.slow, 0);
    }
    assert.equal(s.duel.last.vehicle, undefined);
    assert.equal(s.trucks[0].colour, 0);
    assert.equal(s.duel.score, 0);
    assert.equal(s.duel.sounds.filter(e => e.author === -1).length, 1);
    assert.equal(a.duel.armor, 20);
    assert.equal(a.duel.health, 100);
    assert.equal(a.duel.panelTags, 0);
  }
});
