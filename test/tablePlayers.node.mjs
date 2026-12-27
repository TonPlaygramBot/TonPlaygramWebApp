import { configureTuriLoader } from '../webapp/src/games/shared/careerTuri.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from '../webapp/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { humanoidBones } from '../webapp/src/games/tiranastreets/street-career/humanoidRig.mjs';
import { createTablePlayers, createTableFingerBend, fitSeatModel, TABLE_CARD_RELEASE, ARENA_BOARD_HUMAN_URL, ARENA_BOARD_HUMAN_HEIGHT } from '../webapp/src/pages/Games/shared/tablePlayers.js';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { murlanFanShape, createMurlanHand, fanMetrics } from '../webapp/src/pages/Games/shared/murlanHand.js';
import { murlanSeatGrip } from '../webapp/src/pages/Games/shared/murlanSeatGrip.js';

const vector = () => new T.Vector3();
const loader = configureTuriLoader(new GLTFLoader());
loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new T.Texture() }));
async function glb(url) {
  const data = readFileSync(new URL('../webapp/public' + url, import.meta.url));
  return (
    await loader.parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      ''
    )
  ).scene;
}

function table({ kind = 'murlan', human = 0, count = 4, load = glb, deferLocal = false, handStyle, passKnock } = {}) {
  const parent = new T.Group();
  parent.position.set(4, 0.056, -8);
  parent.rotation.y = 0.48;
  const chairs = Array.from({ length: count }, (_, i) => {
    const chair = new T.Group();
    chair.rotation.y = i * Math.PI * 0.5;
    chair.position.set(-2.45 * Math.sin(chair.rotation.y), 0, -2.45 * Math.cos(chair.rotation.y));
    chair.scale.set(1.28, 1.38, 1.28);
    parent.add(chair);
    return chair;
  });
  const motion = { matches: false };
  const controller = createTablePlayers({
    parent,
    chairs,
    kind,
    tableHeight: 0.725,
    handStyle,
    passKnock,
    human,
    load,
    motion,
    deferLocal
  });
  return { controller, parent, chairs, motion };
}

for (const kind of ['murlan', 'domino']) {
  test(
    kind + ' · the board-game cast sits on the pad and plays the real piece from the hand',
    async () => {
      const urls = [];
      const human = kind === 'murlan' ? 0 : 2;
      const {
        controller: c,
        parent,
        chairs,
        motion
      } = table({
        kind,
        human,
        load: (url) => {
          urls.push(url);
          return glb(url);
        }
      });
      const actors = await c.ready;
      assert.deepEqual([...urls].sort(), [ARENA_BOARD_HUMAN_URL, TURI_MODEL_URL].sort());
      const seen = new Set();
      const target = new T.Vector3(0, 0.728, 0.27);
      for (const [i, { root, bones }] of actors.entries()) {
        const frame = root.parent;
        const bone = (k) => frame.worldToLocal(bones.get(k).getWorldPosition(vector()));
        const time = 1000 + i * 1600;
        assert.equal(frame.parent, parent);
        assert.ok(Math.abs(frame.position.y - (0.46 * 0.725) / 0.76) < 0.00001);
        assert.ok(Math.abs(frame.scale.y - frame.scale.x) < 0.0001);
        assert.ok(bone('hips').y > 0.08 && bone('hips').y < 0.2);
        for (const side of ['left', 'right']) {
          assert.ok(bone(side + 'leg').z > 0.29);
          // Boots have different ankle heights; test below-cushion reach here.
          // The real-rig sole test verifies precise floor contact.
          assert.ok(bone(side + 'foot').y < -0.22);
        }
        root.traverse((o) => {
          if (!o.isSkinnedMesh || seen.has(o.skeleton)) return;
          seen.add(o.skeleton);
        });
        const origin = vector();
        const count = kind === 'murlan' ? 13 : 7;
        const slot = c.slot(i, 1, count, origin);
        if (i === human) {
          assert.equal(slot, null);
          origin.set(-0.12, 0.421, 0.37).applyMatrix4(frame.matrix);
        } else {
          assert.ok(slot.scale > 0);
          const end = vector();
          c.slot(i, count - 1, count, end);
          assert.ok(end.distanceTo(origin) > 0.16);
        }
        c.update(time, null, i);
        const before = bone('righthandmiddle1'),
          pelvis = bone('hips');
        const move = c.begin(i, origin, target, time, 1000);
        const point = vector();
        assert.ok(c.place(move, 0, point).distanceTo(origin) < 1e-6);
        for (const phase of [0.2, 0.31, 0.405, 0.48]) {
          c.update(time + phase * 1000, null, i);
          c.place(move, phase, point);
          frame.worldToLocal(parent.localToWorld(point));
          assert.ok(
            point.distanceTo(bone('righthandmiddle1')) < 0.055,
            root.name + ' contact at ' + phase
          );
          assert.ok(pelvis.distanceTo(bone('hips')) < 1e-5);
        }
        assert.ok(before.distanceTo(bone('righthandmiddle1')) > 0.08);
        assert.ok(c.place(move, 0.69, point).y > target.y + 0.04);
        assert.ok(c.place(move, 1, point).distanceTo(target) < 1e-7);
        c.update(time + 1100, null, i);
        assert.ok(before.distanceTo(bone('righthandmiddle1')) < 0.02);
      }
      assert.ok(seen.size >= 4);
      motion.matches = true;
      assert.equal(c.begin(0, vector(), target, 8000, 1000), null);
      c.update(8100, null, 0, true);
      assert.ok(actors.every((a) => !a.root.parent.visible));
      c.update(8200, null, 0);
      assert.ok(actors.every((a) => a.root.parent.visible));
      let disposedMeshes = 0;
      const geometry = new Set();
      parent.traverse((o) => {
        if (o.isMesh && !geometry.has(o.geometry)) {
          geometry.add(o.geometry);
          o.geometry.addEventListener('dispose', () => disposedMeshes++);
        }
      });
      c.dispose();
      c.dispose();
      assert.deepEqual(parent.children, chairs);
      assert.equal(disposedMeshes, geometry.size);
    }
  );
}

test('a closed table releases late rigs without contaminating another mount', async () => {
  const requests = [];
  const { controller, parent, chairs } = table({
    count: 2,
    load: () => new Promise((resolve) => requests.push(resolve))
  });
  assert.equal(requests.length, 2);
  controller.dispose();
  let disposed = 0;
  for (const resolve of requests) {
    const mesh = new T.Mesh();
    mesh.geometry.addEventListener('dispose', () => disposed++);
    resolve(mesh);
  }
  await controller.ready;
  assert.equal(disposed, 2);
  assert.deepEqual(parent.children, chairs);
});

test('portrait self-view never fetches hidden Turi, orbit mounts that seat at most once', async () => {
  const urls = [];
  const { controller, parent } = table({
    deferLocal: true,
    load: (url) => {
      urls.push(url);
      return glb(url);
    }
  });
  await controller.ready;
  const camera = new T.PerspectiveCamera();
  camera.position.copy(parent.localToWorld(new T.Vector3(0, 1, -3)));
  controller.update(0, camera, 0);
  assert.deepEqual(urls, [ARENA_BOARD_HUMAN_URL]);
  assert.ok(!urls.includes(TURI_MODEL_URL));
  camera.position.copy(parent.localToWorld(new T.Vector3(0, 1, 3)));
  controller.update(1, camera, 0);
  controller.update(2, camera, 0);
  assert.equal(urls.filter((url) => url === TURI_MODEL_URL).length, 1);
  controller.dispose();
});

test('imported chairs line up with the same cushion even with a shifted model origin', () => {
  const chair = new T.Group(),
    wrapper = new T.Group();
  wrapper.scale.set(1.28, 1.38, 1.28);
  const back = new T.Mesh(new T.BoxGeometry(1, 1, 0.2));
  const pad = new T.Mesh(new T.BoxGeometry(1, 0.2, 1));
  const leg = new T.Mesh(new T.BoxGeometry(0.1, 0.6, 0.1));
  back.position.set(0.4, 1.1, -0.9);
  pad.position.set(0.4, 0.7, -0.4);
  leg.position.set(0.4, 0.3, -0.4);
  chair.add(back, pad, leg);
  chair.position.set(1, -0.56, -1);
  chair.scale.setScalar(0.53);
  fitSeatModel(chair, 0.76, wrapper.scale);
  wrapper.add(chair);
  wrapper.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(wrapper);
  assert.ok(Math.abs(box.min.y) < 1e-6);
  assert.ok(Math.abs(box.getCenter(vector()).x) < 1e-6);
  assert.ok(Math.abs(new T.Box3().setFromObject(pad).max.y - 0.46) < 1e-6);
});

test('a remote play animates one departing tile, ignoring initial sync, local echo and resync', () => {
  const source = readFileSync(
    new URL('../webapp/public/domino-royal-game.js', import.meta.url),
    'utf8'
  );
  const helper = (name) => {
    const start = source.indexOf('function ' + name + '(');
    assert.notEqual(start, -1);
    return source.slice(start, source.indexOf('\n}', start) + 2);
  };
  const load = new Function(
    'dominoOnlineHasState',
    'human',
    'players',
    'chain',
    'takeTileMeshForAnimation',
    ['isValidTile', 'canonTile', 'tileKey', 'takeIncomingDominoPlay'].map(helper).join('\n') +
      '\nreturn takeIncomingDominoPlay;'
  );
  const mesh = new T.Group();
  const hand = [{ a: 2, b: 5, mesh }];
  const players = [{ hand: [] }, { hand }];
  const board = [{ tile: { a: 2, b: 2 } }];
  const next = [...board, { tile: { a: 5, b: 2 } }];
  const take = (t) => t.mesh;
  assert.equal(load(false, 0, players, board, take)(next), undefined);
  assert.equal(load(true, 1, players, board, take)(next), undefined);
  const receive = load(true, 0, players, board, take);
  assert.equal(receive(board), undefined);
  assert.equal(receive([...next, ...board]), undefined);
  assert.equal(receive([next[1], next[1]]), undefined);
  assert.deepEqual(receive(next), { sourceSeat: 1, mesh });
});

test('Domino receives a draw with the right wrist, returns to the rack and honours reduced motion', async () => {
  const { controller, parent, motion } = table({ kind: 'domino', deferLocal: true, count: 2 });
  const [, actor] = await controller.ready;
  const hand = actor.bones.get('righthandmiddle1');
  const point = () => actor.root.parent.worldToLocal(hand.getWorldPosition(vector()));
  const target = vector();
  controller.slot(1, 5, 6, target);
  controller.update(0, null, 1);
  const initial = point();
  controller.receive(1, target, 0, 1000);
  controller.update(780, null, 1);
  const catchPosition = point();
  assert.ok(initial.distanceTo(catchPosition) > 0.16);
  controller.update(1030, null, 1);
  assert.ok(point().distanceTo(initial) < 0.02);
  motion.matches = true;
  controller.receive(1, target, 1100, 1000);
  controller.update(1880, null, 1);
  assert.ok(point().distanceTo(initial) < 0.02);
  controller.dispose();
});

test('Domino and Murlan use the same normalized board-game body without moving the chair', async () => {
  const tables = [table({kind:'murlan',count:2}), table({kind:'domino',count:2})];
  try {
    const [murlan, domino] = await Promise.all(tables.map(({controller})=>controller.ready));
    const bone = (a,name) => a.root.parent.worldToLocal(a.bones.get(name).getWorldPosition(vector()));
    const source = await glb(ARENA_BOARD_HUMAN_URL);
    source.updateMatrixWorld(true);
    const rawHeight = new T.Box3().setFromObject(source, true).getSize(vector()).y;
    for (const rig of [murlan[1],domino[1]]) {
      assert.equal(rig.root.userData.boardHumanModel, ARENA_BOARD_HUMAN_URL);
      assert.ok(Math.abs(rig.root.scale.x * rawHeight - ARENA_BOARD_HUMAN_HEIGHT) < 1e-6);
      assert.ok(Math.abs(bone(rig,'hips').y - .108) < 1e-6);
    }
    assert.deepEqual(murlan[1].root.parent.position, domino[1].root.parent.position);
  } finally { tables.forEach(({controller})=>controller.dispose()); }
});

test('Domino eases turn focus instead of snapping the original head', async () => {
  const {controller}=table({kind:'domino',count:2,deferLocal:true});
  try {
    const [,actor]=await controller.ready, head=actor.bones.get('head');
    controller.update(1000,null,0); const neutral=head.rotation.x;
    controller.update(1050,null,1); const first=head.rotation.x;
    controller.update(1150,null,1); const settled=head.rotation.x;
    assert.ok(neutral-first > 0.01 && neutral-first < 0.055);
    assert.ok(first-settled > 0.01);
    controller.update(1200,null,0); assert.ok(head.rotation.x > settled);
  } finally { controller.dispose(); }
});

test('Murlan duel stack keeps all 27 real backs within range of the pickup wrist', () => {
  let previous = murlanSeatGrip.slot(0, 27);
  for (let index = 1; index < 27; index++) {
    const slot = murlanSeatGrip.slot(index, 27);
    assert.ok(slot.z - previous.z > .003);
    assert.ok(slot.x - previous.x > .008);
    assert.ok(slot.z < .466);
    previous = slot;
  }
});

test('Murlan overlap and shoulder scale preserve privacy and reachable contact on the loaded rigs', async () => {
  const baseline = table({ deferLocal: true });
  const candidate = table({ deferLocal: true, handStyle: murlanSeatGrip });
  const [oldActors, actors] = await Promise.all([baseline.controller.ready, candidate.controller.ready]);
  const { controller, parent, motion } = candidate;
  try {
    assert.equal(controller.slot(0, 0, 13, vector()), null, 'keep the real player touch hand independent');
    for (let i = 1; i < actors.length; i++) {
      const { root, bones } = actors[i];
      assert.ok(Math.abs(root.scale.x - oldActors[i].root.scale.x) < 1e-6);
      const frame = root.parent;
      const left = () => frame.worldToLocal(bones.get('lefthandmiddle1').getWorldPosition(vector()));
      const right = () => frame.worldToLocal(bones.get('righthandmiddle1').getWorldPosition(vector()));
      const points = Array.from({ length: 13 }, (_, n) => {
        const p = vector();
        const style = controller.slot(i, n, 13, p);
        assert.ok(style.scale > 0.45);
        return p;
      });
      const local = points.map((p) => frame.worldToLocal(parent.localToWorld(p.clone())));
      for (let n = 1; n < local.length; n++) {
        const a = local[n-1], b = local[n];
        assert.ok(b.x - a.x > .025 && b.x - a.x < .03, 'cards overlap, not side-by-side');
        assert.ok(b.z - a.z > .004 && b.z - a.z < .006, 'depth prevents z-fighting');
      }
      controller.update(0, null, i);
      const wrist = right();
      for (const [hand, index] of [[left(), 11], [wrist, 1]]) {
        const gripEdge = local[index].clone();
        gripEdge.y -= 0.072;
        assert.ok(hand.distanceTo(gripEdge) < .075, root.name + ' steady grip: ' + hand.distanceTo(gripEdge));
      }
      const target = new T.Vector3(0, .728, .27);
      const move = controller.begin(i, points[1], target, 0, 1000);
      assert.ok(controller.place(move, 0, vector()).distanceTo(points[1]) < 1e-7);
      for (const phase of [.2, .42, .48]) {
        controller.update(phase * 1000, null, i);
        const gripPoint = frame.worldToLocal(parent.localToWorld(controller.place(move, phase, vector())));
        assert.ok(gripPoint.distanceTo(right()) < .098, root.name + ' moving grip: ' + gripPoint.distanceTo(right()));
      }
      controller.update(1100, null, i);
      assert.ok(wrist.distanceTo(right()) < .025);
      motion.matches = true;
      assert.equal(controller.begin(i, points[0], target, 1200, 1000), null);
      motion.matches = false;
      controller.prepareHand(i, 0);
      controller.update(1240, null, i);
      assert.ok(right().y < wrist.y - .038, 'empty hand drops to rest');
    }
    const arena = readFileSync(new URL('../webapp/src/pages/Games/MurlanRoyaleArena.jsx', import.meta.url), 'utf8');
    assert.match(arena, /updateCardFace\(mesh, isHumanCard \? 'front' : 'back'\)/);
    assert.match(arena, /mesh\.material\[4\] = backMaterial;\s*mesh\.material\[5\] = backMaterial;/);
  } finally {
    controller.dispose();
    baseline.controller.dispose();
  }
});

test('Murlan pinch opens on approach, follows the held card, and releases smoothly on original rigs', async () => {
  const { controller, parent, motion } = table({ deferLocal: true, handStyle: murlanSeatGrip });
  const actors = await controller.ready;
  try {
    for (let i=1; i<actors.length; i++) {
      const { root, bones } = actors[i];
      const joints = ['righthandthumb1', 'righthandindex2', 'righthandmiddle2', 'righthand'];
      const sample = () => joints.map(name => bones.get(name).quaternion.clone());
      const left = () => bones.get('lefthandmiddle1').quaternion.clone();
      const origin = vector();
      controller.slot(i, 4, 13, origin);
      const at = i*2000;
      controller.update(at, null, i);
      const rest = sample(), leftRest = left();
      const move = controller.begin(i, origin, new T.Vector3(0, .728, .27), at, 960);
      const captures = [];
      let before = rest;
      const maxStep = [0, 0, 0];
      const mark = new Set([6,12,23,29,40,60]);
      for (let frame=0; frame<=60; frame++) {
        const phase = frame/60;
        controller.update(at+phase*960, null, i);
        const state = sample();
        for (let j=0;j<3;j++) maxStep[j] = Math.max(maxStep[j], before[j].angleTo(state[j]));
        if (mark.has(frame)) captures.push(state);
        before = state;
      }
      const [approach, picked, carrying, leaving, open, idle] = captures;
      for (let j=0;j<2;j++) {
        assert.ok(approach[j].angleTo(picked[j]) > (j === 0 ? .13 : .18), root.name + ' pinch');
        assert.ok(picked[j].angleTo(carrying[j]) < .012, root.name + ' grip holds');
        assert.ok(carrying[j].angleTo(leaving[j]) < .012, root.name + ' no early release');
        assert.ok(open[j].angleTo(carrying[j]) > (j === 0 ? .09 : .11), root.name + ' opens after release');
        assert.ok(idle[j].angleTo(rest[j]) < .012, root.name + ' recovers idle');
        assert.ok(maxStep[j] < .115, root.name + ' no finger snap');
      }
      assert.ok(approach[2].angleTo(picked[2]) < approach[1].angleTo(picked[1]), 'support finger is less curled than index');
      assert.ok(left().angleTo(leftRest) < .01, 'support hand holds its own deck pose');
      assert.ok(controller.place(move, 0, vector()).distanceTo(origin) < 1e-7);
      motion.matches = true;
      const safe = sample();
      assert.equal(controller.begin(i, origin, new T.Vector3(), at+1000, 960), null);
      controller.update(at+1250, null, i);
      assert.ok(sample()[0].angleTo(safe[0]) < .012, 'reduced motion remains at rest');
      motion.matches = false;
    }
    assert.ok(parent.children.length > 0);
  } finally {
    controller.dispose();
  }
});

test('Domino reads the rack, opens a palm to pass, and returns planted on real rigs', async () => {
  const played = table({kind:'domino'}), calm = table({kind:'domino'});
  try {
    const [actors, controls] = await Promise.all([played.controller.ready, calm.controller.ready]);
    const length = 680;
    const point = (a,n) => a.root.parent.worldToLocal(a.bones.get(n).getWorldPosition(vector()));
    for (const [i,actor] of actors.entries()) {
      const at = 1000 + i * length * 2;
      const control = controls[i], pose = (fraction) => {
        const now = at + fraction * length;
        played.controller.update(now,null,i);
        calm.controller.update(now,null,i);
      };
      played.controller.gesture(i,'PASS',at);
      pose(.18);
      assert.ok(actor.bones.get('head').rotation.x-control.bones.get('head').rotation.x > .105);
      pose(.51);
      const hand = point(actor,'righthand'), rest = point(control,'righthand');
      assert.ok(hand.y - rest.y > .06,'wrist comes away from the rack');
      assert.ok(hand.y - rest.y < .19,'wrist stays in a natural seated range');
      assert.ok(actor.bones.get('righthandindex2').rotation.x < control.bones.get('righthandindex2').rotation.x - .03,'right index opens');
      assert.ok(point(actor,'lefthand').distanceTo(point(control,'lefthand')) < .018,'left stays on the rack');
      for (const name of ['hips','leftfoot','rightfoot']) assert.ok(point(actor,name).distanceTo(point(control,name)) < 1e-5);
      pose(1.1);
      assert.ok(point(actor,'righthand').distanceTo(point(control,'righthand'))<.026,'returns to rack');
    }
  } finally {
    played.controller.dispose(); calm.controller.dispose();
  }
});

test('Domino tabletop knock bends the actual clothed rig fingers, taps twice and returns', async t => {
  const top = .352;
  const played = table({kind: 'domino', count: 2, passKnock: (frame, isLocal) =>
    vector().set(-.43, top + (isLocal ? .088 : .078), .64)});
  t.after(() => played.controller.dispose());
  const actors = await played.controller.ready;
  for (const [seat, actor] of actors.entries()) {
    const frame = actor.root.parent, bones = actor.bones;
    const sample = [];
    const digits = new Set([...bones].filter(([name]) => /^righthand(thumb|index|middle|ring|pinky)[123]$/.test(name)).map(([,b]) => b));
    actor.root.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return;
      const {skinWeight, skinIndex} = mesh.geometry.attributes;
      for (let i = 0; i < skinIndex.count; i++) {
        for (let j = 0; j < 4; j++) {
          if (skinWeight.getComponent(i,j) > .4 && digits.has(mesh.skeleton.bones[skinIndex.getComponent(i,j)])) {
            sample.push([mesh,i]); break;
          }
        }
      }
    });
    assert.ok(sample.length > 50);
    const point = vector();
    const local = name => frame.worldToLocal(bones.get(name).getWorldPosition(vector()));
    const clearance = () => {
      played.parent.updateMatrixWorld(true);
      let lowest = Infinity;
      for (const [mesh, i] of sample) {
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
        frame.worldToLocal(point);
        if (point.z > .365) lowest = Math.min(lowest,point.y-top);
      }
      return lowest;
    };
    const at = 1000+seat*1600;
    played.controller.update(at,null,seat);
    const rest = ['righthand','lefthand','hips','leftfoot','rightfoot'].map(local);
    played.controller.gesture(seat,'PASS',at);
    for (const fraction of [.33, .47, .54, .67]) {
      played.controller.update(at+fraction*680,null,seat);
      const gap = clearance();
      if (fraction === .47 || fraction === .67) assert.ok(gap >= -.002 && gap < .006, 'knuckle skin contact '+gap);
      else assert.ok(gap > .055, 'fist lifts between contacts '+gap);
      const forearm = local('righthand').sub(local('rightforearm')).normalize();
      const hand = local('righthandmiddle1').sub(local('righthand')).normalize();
      assert.ok(forearm.angleTo(hand)<1.15,'wrist stays within natural flexion');
      for (const name of ['hips','leftfoot','rightfoot']) assert.ok(local(name).distanceTo(rest[['righthand','lefthand','hips','leftfoot','rightfoot'].indexOf(name)])<1e-5);
    }
    played.controller.update(at+680,null,seat);
    assert.ok(local('righthand').distanceTo(rest[0])<.026);
    assert.ok(local('lefthand').distanceTo(rest[1])<.026);
  }
});

test('Domino tabletop knock preserves the rack and the supporting grip', async t => {
  const {controller,parent}=table({kind:'domino',count:2,deferLocal:true,
    passKnock:()=>vector().set(-.43,.43,.64)});
  t.after(()=>controller.dispose());
  const [,actor] = await controller.ready;
  const frame = actor.root.parent, {contact,crossedPiece}=fingerSkin(actor);
  const pieces = Array.from({length:7}, (_,i) => {
    const mesh = new T.Object3D(), slot = controller.slot(1,i,7,mesh.position);
    mesh.quaternion.copy(frame.quaternion);
    mesh.scale.setScalar(slot.scale*.131);
    return mesh;
  });
  const players=[null,{hand:pieces}];
  controller.update(100,null,1,false,players,m=>m);
  const rest=pieces.map(p=>p.position.clone());
  controller.gesture(1,'PASS',1000);
  for(const fraction of [.1,.2,.33,.47,.54,.67,.8,.9,1]) {
    const now=1000+fraction*680;
    controller.update(now,null,1,false,players,m=>m);
    parent.updateMatrixWorld(true);
    controller.renderHands(now,players,m=>m,()=>{
      const last=pieces.at(-1);
      contact('left',true,last.position,last);
      if(fraction>=.1 && fraction<=.9) assert.equal(crossedPiece('right',pieces,true),null,'knock crosses rack at '+fraction);
      if(fraction===1) contact('right',true,pieces[0].position,pieces[0]);
    });
    pieces.forEach((piece,i)=>assert.ok(piece.position.distanceTo(rest[i])<1e-7));
  }
});

test('Domino PASS respects reduced motion without rolling the wrist', async () => {
  const [played, calm] = [table({kind:'domino',count:2}), table({kind:'domino',count:2})];
  try {
    const [[,actor],[,control]] = await Promise.all([played.controller.ready,calm.controller.ready]);
    played.motion.matches = calm.motion.matches = true;
    played.controller.gesture(1,'PASS',1000);
    played.controller.update(1345,null,1); calm.controller.update(1345,null,1);
    for (const name of ['head','spine','righthand','righthandindex2']) {
      const a=actor.bones.get(name).quaternion,b=control.bones.get(name).quaternion;
      assert.ok(a.angleTo(b)<1e-6,name);
    }
  } finally {
    played.controller.dispose(); calm.controller.dispose();
  }
});

test('Murlan pairs and five-card plays keep one grip until their original landing paths separate', async () => {
  const { controller, parent, motion } = table({ deferLocal: true, handStyle: murlanSeatGrip });
  const actors = await controller.ready;
  try {
    for (const [seatIndex, count] of [[1, 2], [2, 5]]) {
      const { root, bones } = actors[seatIndex];
      const frame = root.parent;
      const inputs = Array.from({ length: count }, (_, index) => {
        const from = vector();
        controller.slot(seatIndex, index * 2, 13, from);
        return { from, to: new T.Vector3((index - (count - 1) / 2) * .2, .728 + index * .004, .27),
          rotation: new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -.45) };
      });
      const at = seatIndex * 2000;
      const moves = controller.beginPacket(seatIndex, inputs, at, 960);
      assert.equal(moves.length, count);
      const sample = t => moves.map(move => controller.place(move, t, vector()));
      const initial = sample(0);
      initial.forEach((position, i) => assert.ok(position.distanceTo(inputs[i].from) < 1e-7));
      const gathered = sample(.2);
      const referenceOffset = gathered.at(-1).clone().sub(gathered[0]);
      assert.ok(referenceOffset.length() > .005 && referenceOffset.length() < .07);
      const local = value => frame.worldToLocal(parent.localToWorld(value.clone()));
      for (const phase of [.2, .31, .44, TABLE_CARD_RELEASE]) {
        controller.update(at + phase * 960, null, seatIndex);
        const centers = sample(phase);
        const offset = centers.at(-1).clone().sub(centers[0]);
        assert.ok(offset.distanceTo(referenceOffset) < 1e-7, 'rigid overlap through release');
        const center = centers.reduce((sum, point) => sum.add(point), vector()).multiplyScalar(1 / count);
        const hand = frame.worldToLocal(bones.get('righthandmiddle1').getWorldPosition(vector()));
        assert.ok(local(center).distanceTo(hand) < .114, root.name + ' wrist follows the packet center');
      }
      const before = sample(TABLE_CARD_RELEASE - .0001);
      const after = sample(TABLE_CARD_RELEASE + .0001);
      before.forEach((point, i) => assert.ok(point.distanceTo(after[i]) < .001, 'no release discontinuity'));
      const landed = sample(1);
      landed.forEach((point, i) => assert.ok(point.distanceTo(inputs[i].to) < 1e-7));
      assert.ok(landed.at(-1).distanceTo(landed[0]) > referenceOffset.length() * 5);
      motion.matches = true;
      assert.equal(controller.beginPacket(seatIndex, inputs, at + 950, 960), null);
      motion.matches = false;
    }
  } finally {
    controller.dispose();
  }
});

test('wide Murlan lens shift does not move or resize the touch hand on screen', () => {
  const width = 844, height = 390;
  const camera = new T.PerspectiveCamera(48, width / height, .1, 100);
  const arena = new T.Group();
  const hand = createMurlanHand(.3, .42, 1.08, { matches: true });
  const cards = Array.from({ length: 18 }, () => new T.Object3D());
  hand.resize(width, height);
  cards.forEach(mesh => hand.add(mesh, false, false, 0, 0));
  const sample = () => cards.map(mesh => [mesh.position.clone().project(camera), mesh.scale.x]);
  hand.update(camera, arena, 16);
  const baseline = sample();
  camera.setViewOffset(width, height, 0, 81.9, width, height);
  hand.update(camera, arena, 32);
  sample().forEach(([pose, size], i) => {
    assert.ok(pose.distanceTo(baseline[i][0]) < 1e-9);
    assert.equal(size, baseline[i][1]);
  });
});

test('seated Murlan fans follow the original bottom-hand crown and tilt without changing its pixels', () => {
  for (const width of [360, 390, 430]) {
    const height = 844;
    for (const count of [1, 2, 7, 13, 27]) {
      const cards = Array.from({ length: count }, () => new T.Object3D());
      const camera = new T.PerspectiveCamera(48, width / height, .1, 100);
      const arena = new T.Group();
      const hand = createMurlanHand(.3, .42, 1.08, { matches: true });
      const metric = fanMetrics(width, height, count);
      hand.resize(width, height);
      cards.forEach(mesh => hand.add(mesh, false, false, 0, 0));
      assert.equal(hand.update(camera, arena, 16), true);
      cards.forEach((mesh, i) => {
        const midpoint = (count - 1) * .5;
        const edge = (i - midpoint) / Math.max(midpoint, 3);
        const screen = mesh.position.clone().project(camera);
        const expectedX = width * .5 + (i - midpoint) * metric.spacing;
        const expectedY = height - metric.bottom - metric.cardWidth * .42 / .3 / 2 - 9 * (1 - edge * edge);
        assert.ok(Math.abs((screen.x + 1) * width / 2 - expectedX) < 1e-7);
        assert.ok(Math.abs((1 - screen.y) * height / 2 - expectedY) < 1e-7);
        assert.ok(Math.abs(mesh.rotation.z - (-edge * .087)) < 1e-7);

        const slot = murlanSeatGrip.slot(i, count);
        const shape = murlanFanShape(i, count);
        assert.ok(Math.abs(slot.roll - mesh.rotation.z) < 1e-7);
        assert.ok(Math.abs((slot.y - murlanSeatGrip.centerY) / murlanSeatGrip.crownHeight - shape.crown) < 1e-7);
        assert.ok(Math.abs(slot.x) <= .185 && slot.y <= .488 && slot.z <= .466);
      });
    }
  }
  const thirteen = murlanSeatGrip.slot(12, 13).x - murlanSeatGrip.slot(0, 13).x;
  assert.ok(thirteen >= .33 && thirteen <= .34, 'wide enough to visibly match the local fan');
});

for (const kind of ['domino', 'murlan']) {
  test(kind + ' · both hands straddle the live mesh faces during pickup, carry and release', async t => {
    const tile = kind === 'domino';
    const { controller, parent } = table({ kind, handStyle: tile ? null : murlanSeatGrip });
    t.after(() => controller.dispose());
    parent.scale.setScalar(1.16);
    const actors = await controller.ready;
    const players = [];
    for (const seat of [1, 2, 3]) {
      const { root, bones } = actors[seat];
      const frame = root.parent;
      const make = (index, count) => {
        const mesh = new T.Object3D();
        const pose = controller.slot(seat, index, count, mesh.position);
        mesh.quaternion.copy(frame.quaternion);
        if (tile) mesh.rotateZ(.003);
        else mesh.rotateY(Math.PI).rotateX(pose.pitch).rotateZ(pose.roll);
        mesh.scale.setScalar(pose.scale * (tile ? .131 : 1));
        return mesh;
      };
      // Work in the parent space of the actual visible pieces, independent
      // of the rotated seat and the scaled world transform.
      function check(side, center, rotation, thickness) {
        const tip = name => parent.worldToLocal(
          bones.get(side + 'hand' + name + '4').getWorldPosition(vector())
        ).sub(center).applyQuaternion(rotation.clone().invert());
        const thumb = tip('thumb'), index = tip('index');
        assert.ok(thumb.z * index.z < 0, side + ' fingertips must be on opposite faces');
        assert.ok(Math.abs(thumb.z) > thickness / 2 && Math.abs(index.z) > thickness / 2);
        assert.ok(Math.abs(thumb.z + index.z) < .001, 'no drift through the face');
        assert.ok(Math.hypot(thumb.x - index.x, thumb.y - index.y) < .001, 'pads line up');
        assert.ok(Math.abs(index.x) < (tile ? .029 : .05) && Math.abs(index.y) < .07);
      }
      const at = seat * 2000;
      const count = !tile && seat === 2 ? 5 : 1;
      const pieces = Array.from({ length: count }, (_, i) => {
        const mesh = make(seat === 3 ? 8 : i, 9);
        return { from: mesh.position, to: vector().set(i * .2, .738, 0), rotation: mesh.quaternion,
          height: mesh.scale.y * (tile ? 2 : .4368) };
      });
      const [first] = pieces;
      const moves = count > 1 ? controller.beginPacket(seat, pieces, at, 1000)
        : [controller.begin(seat, first.from, first.to, at, 1000, 0, first)];
      const hand = Array.from({ length: 9 - count }, (_, i) => make(i, 9 - count));
      players[seat] = { hand };
      const left = tile && seat === 3;
      const edge = left ? hand[0] : hand.at(-1);
      for (const phase of [.2, .295, .415, .48]) {
        const now = at + phase * 1000;
        controller.update(now, null, seat, false, players, mesh => mesh);
        const center = moves.reduce((sum, move) => sum.add(controller.place(move, phase, vector())),
          vector()).divideScalar(count);
        check(left ? 'left' : 'right', center, pieces[Math.floor(count / 2)].rotation, tile ? .013 : .0038 * count);
        controller.renderHands(now, players, mesh => mesh, () => {
          check(left ? 'right' : 'left', edge.position, edge.quaternion, tile ? .013 : .0038);
        });
      }
      if (tile) {
        const incoming = first.from.clone();
        assert.ok(controller.receive(seat, first.from, at + 1000, 1000, incoming, first));
        for (const phase of [.75, .80, .86]) {
          incoming.lerp(first.to, .004);
          controller.update(at + 1000 + phase * 1000, null, seat);
          check(left ? 'left' : 'right', incoming, first.rotation, .013);
        }
      }
    }
  });
}

// A valid thumb-to-index pinch can still leave the little finger beneath
// the cloth. Check the actual animated skins, including the local Turi.
function fingerSkin({ root, bones }) {
  const digits = new Map([...bones].filter(([name]) =>
    /hand(thumb|index|middle|ring|pinky)[123]$/.test(name)).map(([name, bone]) => [bone, name.slice(0, -1)]));
  const samples = [];
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const { skinWeight, skinIndex } = mesh.geometry.attributes;
    for (let i = 0; i < skinIndex.count; i++) {
      for (let j = 0; j < 4; j++) {
        if (skinWeight.getComponent(i, j) <= .4) continue;
        const finger = digits.get(mesh.skeleton.bones[skinIndex.getComponent(i, j)]);
        if (!finger) continue;
        samples.push({ mesh, i, finger });
        break;
      }
    }
  });
  assert.ok(samples.length > 50);
  function clearance() {
    const inverse = root.parent.matrixWorld.clone().invert(), point = vector();
    let min = Infinity;
    for (const { mesh, i } of samples) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
      if (point.z > .365) min = Math.min(min, point.y - (.76 - .46));
    }
    return min;
  }

  // Work in the piece's oriented frame. End markers can be buried inside
  // the skin, so also measure the rendered surface against the real face.
  function contact(side, tile, center, mesh) {
    const inverse = new T.Matrix4().compose(center, mesh.quaternion, vector().setScalar(1)).invert()
      .multiply(root.parent.parent.matrixWorld.clone().invert());
    const half = (tile ? vector().set(.5, 1, .08) : vector().set(.156, .2184, .0039))
      .multiplyScalar(mesh.scale.y);
    const point = vector();
    const facing = Math.sign(bones.get(side + 'handindex4').getWorldPosition(point).applyMatrix4(inverse).z);
    for (const digit of ['thumb', 'index', 'middle']) {
      let nearest = Infinity;
      for (const { mesh: skin, i, finger } of samples) {
        if (finger !== side + 'hand' + digit) continue;
        skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld).applyMatrix4(inverse);
        const beyond = Math.hypot(Math.max(0, Math.abs(point.x) - half.x), Math.max(0, Math.abs(point.y) - half.y));
        const depth = facing * point.z * (digit === 'thumb' ? -1 : 1);
        if (!beyond) assert.ok(depth >= -.0005, finger + ' crossed the middle of the piece');
        nearest = Math.min(nearest, Math.hypot(beyond, Math.max(0, depth - half.z)));
      }
      assert.ok(nearest < .012, side + digit + ' loses grip by ' + nearest);
    }
  }
  // Sample inside the flat faces, excluding the rounded rims.
  function crossedPiece(side, pieces, tile = false) {
    const inverse = root.parent.parent.matrixWorld.clone().invert();
    const point = vector(), local = vector();
    const half = tile ? vector().set(.48,.99,.08) : vector().set(.15,.21,.0039);
    const planes = pieces.map(piece => {
      piece.updateMatrix();
      return piece.matrix.clone().invert();
    });
    for (const { mesh, i, finger } of samples) {
      if (!finger.startsWith(side)) continue;
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
      for (const plane of planes) {
        local.copy(point).applyMatrix4(plane);
        if (Math.abs(local.x) < half.x && Math.abs(local.y) < half.y && Math.abs(local.z) < half.z) {
          return finger;
        }
      }
    }
    return null;
  }
  return { clearance, contact, crossedPiece };
}

test('Murlan peels a far card clear of the live fan without crossing the wrist or the supporting fingers', async t => {
  const { controller, parent } = table({ count: 2, deferLocal: true, handStyle: murlanSeatGrip });
  t.after(() => controller.dispose());
  const [, actor] = await controller.ready;
  const frame = actor.root.parent;
  const { contact, crossedPiece } = fingerSkin(actor);
  const geometry = new RoundedBoxGeometry(.312, .4368, .0078, 2, .003);
  t.after(() => geometry.dispose());
  const fan = count => Array.from({length: count}, (_, i) => {
    const m = new T.Object3D();
    const slot = controller.slot(1, i, count, m.position);
    m.quaternion.copy(frame.quaternion);
    m.rotateY(Math.PI).rotateX(slot.pitch).rotateZ(slot.roll);
    m.scale.setScalar(slot.scale);
    m.geometry = geometry;
    return m;
  });
  for (const count of [7, 13, 27]) {
    const players = [null, {hand: fan(count)}];
    const at = count * 2000;
    const update = now => {
      controller.update(now, null, 1, false, players, mesh => mesh);
      parent.updateMatrixWorld(true);
    };
    update(at-100);
    const card = players[1].hand.at(-1);
    const end = vector().set(.135,.728,.22);
    players[1].hand = fan(count - 1);
    const move = controller.begin(1, card.position.clone(), end, at, 1000, 0, {
      rotation: card.quaternion, height: card.scale.y * .4368
    });
    assert.ok(controller.place(move, 0, vector()).distanceTo(card.position)<1e-6);
    assert.ok(controller.place(move, 1, vector()).distanceTo(end)<1e-6);
    assert.ok(move.pickYaw > 0, 'eyes still identify the original slot');
    for (const phase of [.12,.15,.18,.2,.22,.25,.28,.32,.4,.48]) {
      const now = at + phase*1000;
      update(now);
      controller.renderHands(now, players, mesh => mesh, () => {
        const hand = players[1].hand;
        assert.equal(crossedPiece('right', hand), null, 'reaching across ' + count + ' cards at ' + phase);
        if (phase >= move.grip) {
          contact('right', false, controller.place(move, phase, vector()), card);
          contact('left', false, hand.at(-1).position, hand.at(-1));
        }
      });
    }
    update(at+1000);
  }
});

test('Domino lifts the centre tile clear of its neighbours and peels the fingers off the moving face', async t => {
  const { controller, parent } = table({ kind: 'domino', count: 2, deferLocal: true });
  t.after(() => controller.dispose());
  const [, actor] = await controller.ready;
  const frame = actor.root.parent;
  const { contact, crossedPiece, clearance } = fingerSkin(actor);
  const rack = count => Array.from({length: count}, (_, i) => {
    const piece = new T.Object3D();
    const slot = controller.slot(1, i, count, piece.position);
    piece.scale.setScalar(slot.scale * .131);
    piece.quaternion.copy(frame.quaternion);
    return piece;
  });
  const players = [null, {hand: rack(7)}];
  const update = now => {
    controller.update(now, null, 1, false, players, mesh => mesh);
    parent.updateMatrixWorld(true);
  };
  update(0);
  const played = players[1].hand[3];
  const start = played.quaternion.clone(), scale = played.scale.y;
  const landing = start.clone().multiply(new T.Quaternion().setFromAxisAngle(vector().set(1,0,0),-Math.PI/2));
  const move = controller.begin(1, played.position.clone(), vector().set(-.02,.305,1.2).applyMatrix4(frame.matrix),
    100, 1000, 0, { rotation: start, height: scale * 2 });
  players[1].hand = rack(6);
  for (const phase of [.105,.145,.17,.2,.22,.28,.48,.54,.55,.56,.58]) {
    const now = 100 + phase*1000;
    const turn = T.MathUtils.smoothstep(phase, move.release, move.land);
    controller.place(move, phase, played.position);
    played.quaternion.slerpQuaternions(start, landing, turn);
    played.scale.setScalar(T.MathUtils.lerp(scale,.131,turn));
    update(now);
    controller.renderHands(now, players, mesh => mesh, () => {
      assert.ok(clearance() > 0);
      assert.equal(crossedPiece('right', players[1].hand, true), null, 'rack at ' + phase);
      if (phase >= move.grip && phase <= move.release) {
        contact('right', true, played.position, played);
      } else if (phase > move.release) {
        assert.equal(crossedPiece('right', [played], true), null, 'released tile at ' + phase);
      }
    });
  }
});

for (const kind of ['domino', 'murlan']) {
  test(kind + ' · fingers and braced pieces clear the cloth, eyes lead the throw', async t => {
    const tile = kind === 'domino';
    const { controller, parent } = table({ kind, count: 2, handStyle: tile ? null : murlanSeatGrip });
    t.after(() => controller.dispose());
    const actors = await controller.ready;
    for (const [seat, actor] of actors.entries()) {
      const frame = actor.root.parent, { clearance, contact } = fingerSkin(actor);
      const make = (index, count) => {
        const mesh = new T.Object3D();
        const pose = controller.slot(seat, index, count, mesh.position);
        mesh.quaternion.copy(frame.quaternion);
        if (pose) {
          if (!tile) mesh.rotateY(Math.PI).rotateX(pose.pitch).rotateZ(pose.roll);
          mesh.scale.setScalar(pose.scale * (tile ? .131 : 1));
        } else {
          mesh.position.set(-.095, .412, .43).applyMatrix4(frame.matrix);
          mesh.scale.setScalar(frame.scale.y * (tile ? .09 : .49));
        }
        return mesh;
      };
      for (const [round, count] of [7, 7, 1].entries()) {
        const sign = round % 2 ? 1 : -1;
        const selected = make(sign < 0 ? 0 : count - 1, count);
        const hand = Array.from({ length: count - 1 }, (_, i) => make(i, count - 1));
        controller.prepareHand(seat, hand.length);
        const players = [];
        players[seat] = { hand };
        const to = vector().set(-sign * .88, .302, 1.28).applyMatrix4(frame.matrix);
        const at = seat * 6000 + round * 2000;
        const move = controller.begin(seat, selected.position, to, at, 1000, 0, {
          rotation: selected.quaternion, height: selected.scale.y * (tile ? 2 : .4368)
        });
        const head = actor.bones.get('head');
        const initial = head.rotation.y;
        let closest = Infinity;
        for (const phase of [0, .11, .2, .35, .48, .53, .62, .72, .81, .92, 1]) {
          const now = at + phase * 1000;
          controller.update(now, null, seat, false, players, mesh => mesh);
          parent.updateMatrixWorld(true);
          closest = Math.min(closest, clearance());
          if (phase >= move.grip && phase <= move.release) {
            contact(move.leftHanded ? 'left' : 'right', tile, controller.place(move, phase, vector()), selected);
          }
          if (phase === .48) assert.ok((head.rotation.y - initial) * -sign > .18);
          if (tile && seat && hand.length) controller.renderHands(now, players, mesh => mesh, () => {
            const edge = hand[0];
            assert.ok(edge.position.y - edge.scale.y >= .725, 'rack stays above table');
          });
        }
        assert.ok(Number.isFinite(closest) && closest > 0, 'minimum skin clearance ' + closest);
      }
    }
  });
}

for (const kind of ['domino', 'murlan']) {
  test(kind + ' · the outside grip stays on the lifting piece, clears the throw and returns to the rack', async t => {
    const tile = kind === 'domino';
    const { controller, parent, motion } = table({
      kind, count: 2, deferLocal: true, handStyle: tile ? null : murlanSeatGrip
    });
    const geometry = new RoundedBoxGeometry(.312, .4368, .0078, 2, .003);
    t.after(() => { controller.dispose(); geometry.dispose(); });
    const [, actor] = await controller.ready;
    const frame = actor.root.parent, { clearance, contact, crossedPiece } = fingerSkin(actor);
    const pieces = count => Array.from({ length: count }, (_, i) => {
      const mesh = new T.Object3D();
      const slot = controller.slot(1, i, count, mesh.position);
      mesh.quaternion.copy(frame.quaternion);
      if (!tile) {
        mesh.geometry = geometry;
        mesh.rotateY(Math.PI).rotateX(slot.pitch).rotateZ(slot.roll);
      }
      mesh.scale.setScalar(slot.scale * (tile ? .131 : 1));
      return mesh;
    });
    const held = { hand: pieces(7) };
    const players = [null, held];
    const tip = name => parent.worldToLocal(actor.bones.get(name).getWorldPosition(vector()));
    // Opposing pads can still mask a folded wrist. Measure the forearm
    // against the palm's middle metacarpal on the posed GLB, on both sides.
    const checkWrists = phase => {
      for (const side of ['left', 'right']) {
        const wrist = tip(side + 'hand');
        const forearm = wrist.clone().sub(tip(side + 'forearm'));
        const palm = tip(side + 'handmiddle1').sub(wrist);
        const bend = T.MathUtils.radToDeg(forearm.angleTo(palm));
        assert.ok(bend < (tile ? 60 : 46), side + ' wrist bent ' + bend + '° at ' + phase);
      }
    };
    const check = (now, ...sides) => {
      controller.update(now, null, 1, false, players, mesh => mesh);
      parent.updateMatrixWorld(true);
      assert.ok(clearance() > 0, 'raised fingertips at ' + now);
      controller.renderHands(now, players, mesh => mesh, () => {
        for (const side of sides) {
          const edge = held.hand.at(side === 'left' ? -1 : 0);
          contact(side, tile, edge.position, edge);
          const pad = name => tip(side + 'hand' + name + '4').sub(edge.position)
            .applyQuaternion(edge.quaternion.clone().invert());
          const thumb = pad('thumb'), index = pad('index');
          assert.ok(thumb.z * index.z < 0 && Math.abs(thumb.z + index.z) < .001,
            side + ' pads hold opposite surfaces at ' + now);
          assert.ok(Math.abs(index.x) < (tile ? .043 : .066) && Math.abs(index.y) < .07);
        }
      });
    };
    check(100, 'left', 'right');
    controller.gesture(1, 'PASS', 200, 0);
    check(540, 'left');
    check(880, 'left', 'right');
    const play = (at, reverse) => {
      const edge = held.hand.at(reverse ? -1 : 0);
      const move = controller.begin(1, edge.position.clone(), vector().set(.25, .732, .1), at, 1000, 0, {
        rotation: edge.quaternion, height: edge.scale.y * (tile ? 2 : .4368)
      });
      // The hosts replace/reflow the row before the first animation frame.
      held.hand = pieces(held.hand.length - 1);
      controller.prepareHand(1, held.hand.length);
      return { move, edge };
    };
    const { move, edge } = play(1000, tile);
    const throwing = tile ? 'left' : 'right';
    const start = edge.quaternion.clone(), scale = edge.scale.y;
    const landing = frame.quaternion.clone().multiply(
      new T.Quaternion().setFromAxisAngle(vector().set(1,0,0), -Math.PI/2));
    // The throwing hand already held this piece before the host reflow.
    // Verify rendered skin, not just the finger end markers, on both sides.
    for (const phase of [0, .025, .065, .1, .14, .175, .2]) {
      const now = 1000 + phase * 1000;
      check(now, tile ? 'right' : 'left');
      controller.place(move, phase, edge.position);
      contact(throwing, tile, edge.position, edge);
      controller.renderHands(now, players, mesh => mesh, () => {
        assert.equal(crossedPiece(throwing, held.hand, tile), null, 'clear neighbours at ' + phase);
        if (tile) {
          const neighbour = held.hand.at(-1);
          const separation = edge.position.clone().sub(neighbour.position).applyQuaternion(start.clone().invert());
          assert.ok(separation.x >= scale, 'no overlap on rack reflow at ' + phase);
        }
      });
    }
    for (const phase of [.24, .28, .32, .36, .4, .44, move.release]) {
      check(1000 + phase * 1000, tile ? 'right' : 'left');
      checkWrists(phase);
      contact(throwing, tile, controller.place(move, phase, vector()), edge);
    }
    for (const phase of [.51, .52, .53, .54, .56, .59]) {
      check(1000 + phase * 1000);
      const turn = T.MathUtils.smoothstep(phase, move.release, move.land);
      controller.place(move, phase, edge.position);
      edge.quaternion.slerpQuaternions(start, landing, turn);
      edge.scale.setScalar(T.MathUtils.lerp(scale, tile ? .131 : 1.14, turn));
      assert.equal(crossedPiece(throwing, [edge], tile), null, 'clear moving face at ' + phase);
    }
    for (const at of [1690, 1780, 1910]) check(at, tile ? 'right' : 'left');
    check(2000, 'left', 'right');
    motion.matches = true;
    check(2100, 'left', 'right');
    motion.matches = false;
    held.hand = pieces(1);
    check(2200, 'left');
    // The left hand already owns the only remaining piece. An attempted
    // handoff here used to open both grips around a moving card or tile.
    const before = ['lefthandindex4', 'righthandindex4'].map(tip);
    const aperture = () => tip('lefthandthumb4').distanceTo(tip('lefthandindex4'));
    const heldGap = aperture();
    const { move: final, edge: piece } = play(2300, false);
    check(2300);
    for (const [i, side] of ['left', 'right'].entries()) {
      assert.ok(before[i].distanceTo(tip(side + 'handindex4')) < .002, side + ' starts without a snap');
    }
    const initial = piece.quaternion.clone(), size = piece.scale.y;
    for (const phase of [0, .025, .075, .12, .16, .2, .32, .4, .48, .51, .53, .55, .57]) {
      check(2300 + phase * 1000);
      controller.place(final, phase, piece.position);
      const turn = T.MathUtils.smoothstep(phase, final.release, final.land);
      piece.quaternion.slerpQuaternions(initial, landing, turn);
      piece.scale.setScalar(T.MathUtils.lerp(size, tile ? .131 : 1.14, turn));
      if (phase <= final.release) {
        if (phase >= final.grip) checkWrists(phase);
        contact('left', tile, piece.position, piece);
        assert.ok(Math.abs(aperture() - heldGap) < .001, 'steady pinch through ' + phase);
      } else {
        assert.equal(crossedPiece('left', [piece], tile), null, 'last piece release at ' + phase);
      }
      assert.equal(crossedPiece('right', [piece], tile), null, 'free hand clears last piece at ' + phase);
    }
    assert.ok(aperture() > heldGap + .02, 'pads open after the last piece leaves');
    check(3300);
    const settled = ['lefthandindex4', 'righthandindex4'].map(tip);
    check(3400);
    for (const [i, side] of ['left', 'right'].entries()) {
      assert.ok(settled[i].distanceTo(tip(side + 'handindex4')) < .002, side + ' settles without a snap');
    }
  });
}

test('Domino draw catches the traveling tile without replacing an active catch', async () => {
  const { controller, parent, motion } = table({ kind: 'domino', deferLocal: true, count: 2 });
  try {
    const [, actor] = await controller.ready;
    const frame = actor.root.parent;
    const relative = p => parent.worldToLocal(frame.localToWorld(p));
    const wrist = () => frame.worldToLocal(actor.bones.get('righthandmiddle1').getWorldPosition(vector()));
    const finger = actor.bones.get('righthandindex2');
    const target = vector();
    controller.slot(1, 3, 6, target);
    const incoming = relative(new T.Vector3(-.175, .465, .52));
    controller.update(0, null, 1);
    const initial = wrist();
    const beforeCurl = finger.rotation.x;
    assert.equal(controller.receive(1, target, 0, 1000, incoming), true);
    assert.equal(controller.receive(1, target, 82, 1000, incoming.clone()), false);
    controller.update(560, null, 1);
    assert.ok(finger.rotation.x < beforeCurl, 'open the fingers to receive');
    controller.update(760, null, 1);
    const firstCatch = wrist();
    const firstEdge = frame.worldToLocal(parent.localToWorld(incoming.clone()));
    assert.ok(firstCatch.distanceTo(firstEdge) < .12, 'wrist is within gripping distance of the tile');
    incoming.copy(relative(new T.Vector3(.075, .425, .49)));
    controller.update(850, null, 1);
    const secondCatch = wrist();
    assert.ok(secondCatch.x > firstCatch.x + .10, 'wrist follows the actual tile, not a fixed rack target');
    assert.ok(finger.rotation.x > beforeCurl, 'close fingers once the tile is in reach');
    controller.update(1020, null, 1);
    assert.ok(wrist().distanceTo(initial) < .02, 'rest after placing it');
    motion.matches = true;
    assert.equal(controller.receive(1, target, 1100, 1000, incoming), false);
    controller.update(1870, null, 1);
    assert.ok(wrist().distanceTo(initial) < .02, 'reduced motion remains still');
  } finally {
    controller.dispose();
  }
});

test('Domino catches the earliest eligible draw even when two tiles enter the window between frames', async () => {
  const source = readFileSync(new URL('../webapp/public/domino-royal-game.js', import.meta.url), 'utf8');
  const begin = source.indexOf('function updateDrawAnimations(now)');
  const end = source.indexOf('function smoothPlacementStep', begin);
  assert.ok(begin >= 0 && end > begin);
  const createStep = new Function(
    'THREE', 'drawAnimations', 'DOMINO_WIDTH', 'DOMINO_LENGTH', 'human', 'cameraViewMode',
    'VIEW_MODES', 'drawMotion', 'seatedPlayers', 'disposeDominoMesh', 'refreshTurnControls',
    source.slice(begin, end) + '\nreturn updateDrawAnimations;'
  );

  async function run({ frames, expected, reduced = false, missingFirst = false }) {
    const { controller, motion } = table({ kind: 'domino', deferLocal: true, count: 2 });
    try {
      await controller.ready;
      motion.matches = reduced;
      const accepted = [];
      let refreshes = 0;
      const tiles = [0, 82].map((delay, index) => ({
        tile: { mesh: missingFirst && index === 0 ? null : new T.Object3D() },
        seatIndex: 1, startTime: 0, duration: 760, delay,
        start: new T.Vector3(0, .8, .1),
        end: new T.Vector3(.05 * index, .93, .48),
        startQuat: new T.Quaternion(), endQuat: new T.Quaternion(),
        endScale: new T.Vector3(.5,.5,.5), arc: .125
      }));
      const queue = [...tiles];
      const step = createStep(T, queue, .07, .14, 0, '3d', { threeD: '3d' }, motion, {
        receive(...args) {
          const ok = controller.receive(...args);
          if (ok) accepted.push(args[2]);
          return ok;
        }
      }, () => {}, () => { refreshes++; });
      for (const time of frames) {
        step(time);
        controller.update(time, null, 1);
      }
      assert.deepEqual(accepted, expected);
      step(850);
      assert.equal(queue.length, 0, 'both settled tiles or missing meshes are dropped from the queue');
      assert.equal(refreshes, 1, 'turn controls refresh once when the batch ends');
      for (const tile of tiles) if (tile.tile.mesh) {
        assert.ok(tile.tile.mesh.position.distanceTo(tile.end) < 1e-9);
      }
    } finally {
      controller.dispose();
    }
  }

  await run({ frames: [285, 365, 460], expected: [0] });
  await run({ frames: [365], expected: [0] });
  await run({ frames: [460], expected: [0] });
  await run({ frames: [610], expected: [82] }); // first window expired, second still eligible
  await run({ frames: [710], expected: [] }); // neither starts a stale wrist action
  await run({ frames: [365], expected: [82], missingFirst: true });
  await run({ frames: [365], expected: [], reduced: true });
});

test('original board cast and Turi bend mapped phalanges towards the palm on both hands', async () => {
  for (const url of [ARENA_BOARD_HUMAN_URL, TURI_MODEL_URL]) {
    const model = await glb(url);
    const bones = humanoidBones(model);
    const world = (bone) => bone.getWorldPosition(vector());
    for (const side of ['left', 'right']) {
      const hand = bones.get(side + 'hand');
      const digit = (name) => bones.get(side + 'hand' + name);
      const index = digit('index1'), pinky = digit('pinky1');
      const palm = world(digit('middle1')).sub(world(hand))
        .cross(world(index).sub(world(pinky))).normalize();
      if (world(digit('thumb3')).sub(world(hand)).dot(palm) < 0) palm.negate();
      const chains = ['index', 'middle', 'ring', 'pinky'].flatMap((name) =>
        [1, 2].map((i) => {
          const bone = digit(name + i);
          const forward = world(digit(name + (i + 1))).sub(world(bone)).normalize();
          const axis = forward.clone().cross(palm).normalize()
            .applyQuaternion(bone.getWorldQuaternion(new T.Quaternion()).invert());
          return { bone, axis, rest: bone.quaternion.clone() };
        })
      );
      const thumb = digit('thumb3');
      const distance = world(thumb).distanceTo(world(index));
      const flex = createTableFingerBend(bones, side);
      flex(0.47, { index: 1.56, thumb: 2.02, support: 0.75 });
      for (const { bone, axis, rest } of chains) {
        const delta = rest.clone().invert().multiply(bone.quaternion);
        const actualAxis = new T.Vector3(delta.x, delta.y, delta.z).normalize();
        assert.ok(actualAxis.dot(axis) > 0.999, side + ' hinge must be aligned to its own palm plane');
        assert.ok(rest.angleTo(bone.quaternion) < 0.56, side + ' angle limit');
      }
      assert.ok(world(thumb).distanceTo(world(index)) < distance, side + ' thumb opposes the index');
      flex(0);
      for (const { bone, rest } of chains) assert.ok(rest.clone().normalize().angleTo(bone.quaternion.clone().normalize()) < 1e-7);
    }
  }
});

test('actual Domino model opens its pickup digits, pinches at pickup, then releases them', async () => {
  const { controller, parent } = table({ kind: 'domino', count: 2, deferLocal: true });
  const actor = (await controller.ready)[1];
  const index = actor.bones.get('righthandindex2');
  const thumb = actor.bones.get('righthandthumb2');
  const idleIndex = index.quaternion.clone().normalize();
  const idleThumb = thumb.quaternion.clone().normalize();
  const slot = vector();
  controller.slot(1, 1, 7, slot);
  const target = new T.Vector3(0, 0.728, 0.27);
  const start = 1000;
  controller.begin(1, slot, target, start, 1000);
  const at = (phase) => {
    controller.update(start + 1000 * phase, null, 1);
    return [idleIndex.angleTo(index.quaternion.clone().normalize()), idleThumb.angleTo(thumb.quaternion.clone().normalize())];
  };
  const approach = at(0.10), closed = at(0.20), after = at(0.66), rest = at(1);
  for (let i = 0; i < 2; i++) {
    assert.ok(closed[i] > approach[i] + 0.035, 'closed grip after approach');
    assert.ok(closed[i] > after[i] + 0.035, 'releases by follow-through');
    assert.ok(rest[i] < 1e-6, 'return to rest');
  }
  controller.dispose();
  assert.equal(parent.children.length, 2);
});
