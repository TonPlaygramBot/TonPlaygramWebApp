import assert from 'node:assert/strict';
import { test } from 'node:test';
import { begin, distance, step } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { turnCamera } from '../webapp/src/games/tiranastreets-november/revolucion/sessionCamera.mjs';
import { commandArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { artDuration, artKinds, burstTimes } from '../webapp/src/games/tiranastreets-november/revolucion/artActions.mjs';
import { livePrintTile } from '../webapp/src/games/tiranastreets-november/revolucion/firstPerson.mjs';
import { cheerStatus } from '../webapp/src/games/tiranastreets-november/revolucion/cheer.mjs';

const idle = Object.freeze({x: 0, y: 0, action: false, sprint: false});
function start(mode = 'free', extra = {}) {
  const s = begin(0, false, {...preset(mode), ...extra});
  s.nextEffect = Infinity;
  return s;
}
function play(s, tap, ticks = 1) {
  step(s, {...idle, ...tap}, 1/60);
  for (let i = 1; i < ticks; i++) step(s, idle, 1/60);
}
const cues = (s, key) => s.events.filter(e => key === e).length;

for (const mode of ['free','sandbox']) {
  test(mode + ' runs all six timed street displays without changing Story progress or opening a kit', () => {
    for (const art of artKinds) {
      const s = start(mode);
      play(s, {art});
      assert.equal(s.art.kind, art);
      play(s, {neon:'laser'}, Math.ceil(60 * artDuration(art)));
      assert.equal(s.art, null);
      assert.equal(s.neon.age, -1);
      if (art === 'fireworks') assert.equal(cues(s, 'firework'), burstTimes.length);
      else {
        assert.equal(cues(s, 'toss'), 1);
        assert.equal(cues(s, art), 1);
      }
      assert.equal(s.duel.engaged, false);
      assert.equal(s.prints, 0);
      assert.equal(s.index, 0);
      assert.equal(s.session.rounds, 0);
    }
  });

  test(mode + ' has a separate cheer pickup and rewards an encore once per live round', () => {
    const s = start(mode);
    const seconds = s.seconds;
    const {x,z} = s.cheer;
    for (const prop of [...s.gearPickups, s.session.item.ball, s.session.item.pad]) {
      assert.ok(distance(prop, s.cheer) > 3.5);
    }
    play(s, {cheer:true});
    assert.equal(cheerStatus(s), 'missing');
    Object.assign(s.player, {x,z});
    play(s, {});
    assert.equal(cheerStatus(s), 'ready');
    assert.equal(cues(s,'pickup'), 1);
    assert.equal(s.session.item.phase, 'loose');
    assert.ok(s.gearPickups.every(g => !g.taken));
    play(s, {cheer:true}, 100);
    assert.equal(s.boost, 0);
    play(s, {art:'egg'}, 30);
    assert.equal(s.art, null);
    assert.equal(cheerStatus(s), 'spent');
    assert.equal(s.seconds, seconds);
    assert.ok(s.boost > 3.5 && s.boost < 4);
    play(s, {cheer:true}, 2);
    assert.equal(cues(s, 'encore'), 1);
    s.session.rounds++;
    play(s, {cheer:true});
    assert.equal(cheerStatus(s), 'playing');
    assert.equal(start(mode).cheer.taken, false);
  });
}

test('festival remembers the live angle of each bloom in follow, first and orbit views', () => {
  for (const kind of ['follow','first','orbit']) {
    const s = start();
    const lens = s.session.camera;
    Object.assign(lens, {kind, yaw: -2, pitch: -.7});
    play(s, {art:'fireworks'}, 44);
    lens.yaw = 1.4;
    lens.pitch = kind === 'first' ? .62 : -.17;
    play(s, {}, 35);
    const pitch = kind === 'first' ? .62 : -.17;
    assert.deepEqual(s.view.blooms[0], {yaw:-2, pitch:-.7});
    assert.deepEqual(s.view.blooms[1], {yaw:1.4, pitch});
    assert.equal(lens.pitch, pitch);
  }
});

test('first-person Paintball shares the live camera, holds for release and resets on replay', () => {
  const s = start('sandbox');
  const lens = s.session.camera;
  Object.assign(lens, {kind:'first', yaw:Math.PI - .05});
  commandArcade(s,{type:'select',kind:'ink'});
  commandArcade(s,{type:'down'});
  play(s, {}, 36);
  assert.equal(s.duel.shots.length,0);
  assert.equal(s.duel.player.ammo.ink,16);
  turnCamera(lens, .2, -.61);
  commandArcade(s,{type:'up'});
  play(s, {}, 30);
  assert.equal(s.duel.player.ammo.ink,15);
  const spot = s.duel.effects.find(e => e.author === -1);
  assert.equal(spot.material, 'asphalt');
  assert.ok(spot.x < 0 && spot.z > 0);
  turnCamera(lens, -.3, -.2);
  assert.equal(start('sandbox').duel.effects.length, 0);
});

test('the live neon bonus uses rally rounds independently of the campaign index', () => {
  const s = start();
  for (const round of [0, 0, 1]) {
    s.session.rounds = round;
    commandArcade(s, {type:'select',kind:null});
    play(s, {neon:'laser'}, 44);
    commandArcade(s, {type:'select',kind:'ink'});
    commandArcade(s, {type:'aim',x:0,y:-.7});
    commandArcade(s, {type:'down'});
    commandArcade(s, {type:'up'});
    play(s, {}, 85);
    assert.equal(s.neon.usedAt, round);
    assert.equal(cues(s, 'neon'), round + 1);
  }
  assert.equal(s.index, 0);
  assert.equal(s.duel.player.ammo.ink, 13);
  assert.equal(cues(s, 'paint'), 0);
  assert.equal(s.duel.sounds.filter(e => e.author === -1 && e.pebble).length, 3);
});

test('art packs an equipped ball, respects a pass and requires releasing a selected kit', () => {
  const s = start();
  const {item} = s.session;
  play(s, {use:true});
  play(s, {use:true});
  assert.equal(item.phase, 'equipped');
  play(s, {art:'egg', use:true});
  assert.equal(item.phase, 'packed');
  assert.equal(item.poseAge, -1);
  play(s, {use:true}, 120);
  assert.equal(item.phase, 'packed');
  play(s, {use:true});
  play(s, {use:true});
  assert.equal(item.phase, 'passing');
  play(s, {art:'tomato'});
  assert.equal(s.art, null);
  play(s, {}, 110);
  assert.equal(item.score, 1);
  commandArcade(s, {type:'select', kind:'pad'});
  play(s, {neon:'laser'});
  assert.equal(s.duel.player.selected, 'pad');
  assert.equal(s.neon.age, -1);
  commandArcade(s, {type:'select',kind:null});
  play(s, {art:'tomato'});
  assert.equal(s.duel.player.selected, null);
  assert.equal(s.art.kind, 'tomato');
  commandArcade(s, {type:'select',kind:'pad'});
  play(s, {});
  assert.equal(s.duel.player.selected, null);
});

test('Turi retains the festival, paintball and cheer pickup in each Sandbox practice area', () => {
  for (const practice of ['contact', 'guard', 'panel']) {
    const s = start('sandbox', {practice});
    const {x,z} = s.cheer;
    Object.assign(s.player, {x,z});
    play(s, {art:'fireworks'}, Math.ceil(60 * artDuration('fireworks')) + 1);
    assert.equal(cues(s, 'firework'), burstTimes.length);
    assert.equal(s.art, null);
    assert.equal(s.cheer.taken, true);
    Object.assign(s.player, {x:0,z:0});
    commandArcade(s, {type:'select',kind:'ink'});
    commandArcade(s, {type:'down'});
    commandArcade(s, {type:'up'});
    play(s, {}, 85);
    const paint = s.duel.effects.find(e => e.author === -1);
    assert.equal(paint.material, {contact:'body', guard:'shield', panel:'glass'}[practice]);
    assert.ok(paint.paint);
    commandArcade(s, {type:'select',kind:null});
    play(s, {cheer:true});
    assert.equal(cheerStatus(s), 'playing');
    assert.equal(s.duel.practice, practice);
    assert.equal(s.duel.engaged, true);
  }
});

test('retired officer settings regain Turi’s live street activities', () => {
  for (const s of [start('free', {mode:'police'}), start('sandbox', {police:true}),
    start('sandbox', {police:true, practice:'panel'})]) {
    const {x,z} = s.cheer;
    Object.assign(s.player,{x,z});
    play(s, {});
    assert.ok(s.cheer.taken);
    play(s, {art:'flour'});
    assert.equal(s.art.kind, 'flour');
    play(s, {}, Math.ceil(artDuration('flour') * 60));
    play(s, {neon:'laser'});
    assert.ok(s.neon.age >= 0);
  }
});

test('overview and spectator controls cannot start live street displays', () => {
  const overview = start('sandbox'), spectator = start();
  overview.session.camera.kind = 'overview';
  spectator.session.camera.kind = 'spectator';
  for (const s of [overview, spectator]) {
    const {x,z} = s.cheer;
    Object.assign(s.player,{x,z});
    play(s, {cheer:true});
    play(s, {art:'flour'});
    play(s, {neon:'laser'});
    assert.equal(s.cheer.taken,false);
    assert.equal(s.art,null);
    assert.equal(s.neon.age,-1);
  }
});

test('live pavement art clears Turi in follow view, stays centred in first person and respects lane limits', () => {
  const tile = {x:0, z:0}, player = {x:0, z:-30};
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const lateral = () => (tile.x - player.x) * Math.cos(yaw) + (tile.z - player.z) * Math.sin(yaw);
    livePrintTile(tile, player, yaw, false, []);
    assert.ok(lateral() > 1);
    livePrintTile(tile, player, yaw, true, []);
    assert.ok(Math.abs(lateral()) < 1e-8);
  }
  livePrintTile(tile, {x:6, z:-19}, 0, false, start().trucks);
  assert.ok(tile.x < 5);
  livePrintTile(tile, {x:0, z:2}, Math.PI, false, []);
  assert.equal(tile.z, 3);
});
