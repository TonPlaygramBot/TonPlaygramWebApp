import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { humanoidBones } from '../webapp/src/games/tiranastreets/street-career/humanoidRig.mjs';
import { createTablePlayers, createTableFingerBend, fitSeatModel, TABLE_CARD_RELEASE, ARENA_BOARD_HUMAN_URL, ARENA_BOARD_HUMAN_HEIGHT } from '../webapp/src/pages/Games/shared/tablePlayers.js';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { murlanFanShape, createMurlanHand, fanMetrics } from '../webapp/src/pages/Games/shared/murlanHand.js';
import { createMurlanOpponentFan, fitMurlanChairPresentation, MURLAN_LUDO_ANKLES, MURLAN_LUDO_CAST, MURLAN_LUDO_CHAIR, murlanSeatGrip } from '../webapp/src/pages/Games/shared/murlanSeatGrip.js';

const vector = () => new T.Vector3();
const loader = new GLTFLoader();
loader.register(() => ({ name: 'TEST_TEXTURES', loadTexture: async () => new T.Texture() }));
async function glb(url) {
  const data = readFileSync(new URL('../webapp/public' + url, import.meta.url));
  return (
    await loader.parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      ''
    )
  ).scene;
}

function table({ kind = 'murlan', human = 0, count = 4, load = glb, deferLocal = false, handStyle, actorStature, seatedAnkleAdvance, onPassKnock, getPassSurfaces } = {}) {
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
    actorStature,
    seatedAnkleAdvance,
    onPassKnock,
    getPassSurfaces,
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

for (const kind of ['murlan', 'domino']) test(kind + ' · a pass knocks once with the original skin, without rotating or moving the rest of the pose abruptly', async () => {
  const options={kind, actorStature: kind==='murlan' ? MURLAN_LUDO_CAST : {local:2.60,opponent:2.76}};
  const impacts = [];
  // Domino's dark rail is higher than felt and was masking the old pose.
  const surface = kind === 'domino' ? .404 : .30;
  const visibleRail = new T.Mesh(new T.PlaneGeometry(24, 24), new T.MeshBasicMaterial());
  visibleRail.rotation.x = -Math.PI / 2;
  const parentDatum = .056;
  visibleRail.position.y = parentDatum + (.46 + surface) * .725 / .76;
  const hiddenOverlay = visibleRail.clone();
  hiddenOverlay.position.y += .05;
  hiddenOverlay.visible = false;
  const played = table({ ...options, getPassSurfaces: () => [hiddenOverlay, visibleRail], onPassKnock: (seat) => impacts.push(seat) });
  const calm = table(options);
  const ySkin=(a) => {
    const bones = new Set(a.bones.values());
    const fingers = new Set([...a.bones.entries()].filter(([n])=>n.startsWith('righthand')).map(([,b])=>b));
    const frame=a.root.parent;
    let best=Infinity; frame.updateMatrixWorld(true);
    a.root.traverse((m)=>{
      if(!m.isSkinnedMesh || !m.skeleton.bones.some(x=>bones.has(x))) return;
      const {skinIndex,skinWeight,position}=m.geometry.attributes;
      for(let j=0;j<position.count;j++) {
        const ks=[skinIndex.getX(j),skinIndex.getY(j),skinIndex.getZ(j),skinIndex.getW(j)];
        const wt=[skinWeight.getX(j),skinWeight.getY(j),skinWeight.getZ(j),skinWeight.getW(j)];
        if(ks.reduce((w,k,x)=>w+(fingers.has(m.skeleton.bones[k])?wt[x]:0),0)<.7) continue;
        const world=m.localToWorld(m.getVertexPosition(j,vector()));
        best=Math.min(best,frame.worldToLocal(world).y);
      }
    }); return best;
  };
  try {
    const [actors, controls]=await Promise.all([played.controller.ready, calm.controller.ready]);
    const point = (a,n) => a.root.parent.worldToLocal(a.bones.get(n).getWorldPosition(vector()));
    for(const [i,a] of actors.entries()) {
      const at=1000+2000*i, b=controls[i];
      const parts=['rightarm','rightforearm','righthand','righthandindex2'];
      const get=()=>parts.map(n=>a.bones.get(n).quaternion.clone());
      played.controller.gesture(i,'PASS',at);
      let previous;
      let home;
      const max = [0, 0, 0, 0], extent = [0, 0, 0, 0];
      const sampledSkin = new Map();
      let fingerAtRest;
      for(let dt=0;dt<=680;dt+=1) {
        if (dt === 120) played.controller.gesture(i, 'PASS', at + dt); // repeated frame/event
        played.controller.update(at + dt, null, i);
        calm.controller.update(at + dt, null, i);
        assert.equal(impacts.length, i + Number(dt >= 347), 'one contact, never emitted early');
        const now = get();
        if(previous) now.forEach((r,j)=>{max[j]=Math.max(max[j],r.angleTo(previous[j]));});
        previous=now; home??=now; now.forEach((r,j)=>extent[j]=Math.max(extent[j],r.angleTo(home[j])));
        if ([238, 347, 428].includes(dt)) sampledSkin.set(dt, ySkin(a));
        const closedTip = point(a, "righthandmiddle3").distanceTo(point(a, "righthandmiddle1"));
        if (dt === 0) fingerAtRest = closedTip;
        if (dt === 347) assert.ok(closedTip < fingerAtRest * .92, "middle finger closes toward its palm: "+closedTip+" vs "+fingerAtRest);
        if ([238, 347, 428, 680].includes(dt)) {
          for (const part of ['lefthand', 'hips', 'leftfoot', 'rightfoot']) {
            assert.ok(point(a, part).distanceTo(point(b, part)) < 1e-5, part + ' stays planted');
          }
        }
      }
      assert.ok(sampledSkin.get(347) >= surface && sampledSkin.get(347) < surface + .009, 'skin gap ' + (sampledSkin.get(347)-surface) + ' seat '+ i);
      assert.ok(sampledSkin.get(238) - sampledSkin.get(347) > .068, 'hand lifts before the knock');
      assert.ok(sampledSkin.get(428) - sampledSkin.get(347) > .068, 'hand rebounds from the knock');
      assert.ok(max[0] < .003 && max[1] < .0052 && max[2] < .0075, 'joint rates '+max.map(x=>x.toFixed(5)).join(', '));
      assert.ok(extent[2] < (kind === "domino" ? 1.09 : .84), 'wrist excursion '+extent[2]);
      assert.ok(parts.every((n, j) => b.bones.get(n).quaternion.angleTo(previous[j]) < .01), 'entire arm and fingers return to rest');
      assert.equal(impacts[i], i);
    }
    played.controller.gesture(1, 'PASS', 12000);
    played.controller.update(12750, null, 1);
    assert.equal(impacts.length, actors.length, 'no late cue from an expired pass');
    played.controller.gesture(1, 'PASS', 13000);
    played.controller.dispose();
    played.controller.update(13347, null, 1);
    assert.equal(impacts.length, actors.length, 'disposed arena cannot emit a cue');
  } finally {
    played.controller.dispose(); calm.controller.dispose();
    visibleRail.geometry.dispose(); visibleRail.material.dispose();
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


test('Murlan new cast and chair share Ludo proportions without changing any seated frame', async () => {
  const baseline = table();
  const candidate = table({
    actorStature: MURLAN_LUDO_CAST,
    seatedAnkleAdvance: MURLAN_LUDO_ANKLES,
    handStyle: createMurlanOpponentFan(.312)
  });
  try {
    const [oldActors, actors] = await Promise.all([baseline.controller.ready, candidate.controller.ready]);
    assert.ok(Math.abs(MURLAN_LUDO_CHAIR.width / MURLAN_LUDO_CAST.opponent - .62 / 1.78) < 1e-10);
    assert.ok(Math.abs(MURLAN_LUDO_CHAIR.depth / MURLAN_LUDO_CAST.opponent - .58 / 1.78) < 1e-10);
    assert.equal(MURLAN_LUDO_CHAIR.seat, .46);
    for (const [seatIndex, actor] of actors.entries()) {
      const before = oldActors[seatIndex];
      const multiplier = seatIndex === 0 ? 2.68 / 2.40 : 2.82 / 2.48;
      assert.ok(Math.abs(actor.root.scale.x / before.root.scale.x - multiplier) < 1e-6);
      assert.ok(actor.root.parent.position.distanceTo(before.root.parent.position) < 1e-8);
      assert.ok(actor.root.parent.quaternion.angleTo(before.root.parent.quaternion) < 1e-7);
      const frame = actor.root.parent;
      const bone = name => frame.worldToLocal(actor.bones.get(name).getWorldPosition(vector()));
      const checkLowerBody = (checkSkin = false) => {
        assert.ok(Math.abs(bone('hips').y - before.root.parent.worldToLocal(before.bones.get('hips').getWorldPosition(vector())).y) < 1e-6, 'pelvis remains planted');
        for (const side of ['left', 'right']) {
          const ankle = bone(side + 'foot');
          const knee = bone(side + 'leg');
          assert.ok(ankle.y < -.22, 'ankle stays below the cushion');
          assert.ok(knee.y > ankle.y + .35 && knee.y < .215, 'knee stays below the apron');
        }
        if (checkSkin) {
          // Three skinned mesh CPU queries need the whole updated skeleton;
          // updating only each mesh's model matrix leaves stale bind transforms.
          candidate.parent.updateMatrixWorld(true);
          const floor = candidate.parent.getWorldPosition(vector()).y;
          const sole = new T.Box3().setFromObject(actor.root, true).min.y;
          assert.ok(Math.abs(sole - floor) < .005 * .725 / .76, `skinned sole: seat ${seatIndex} delta ${sole - floor}`);
        }
      };
      checkLowerBody(true);
      if (!seatIndex) continue;
      const { controller, parent } = candidate;
      for (const count of [13, 27]) {
        for (const index of [0, Math.floor(count / 2), count - 1]) {
          controller.prepareHand(seatIndex, count);
          const initial = vector();
          controller.slot(seatIndex, index, count, initial);
          const landing = new T.Vector3(.14, .728, .27);
          const move = controller.begin(seatIndex, initial, landing, 1000, 960);
          assert.ok(controller.place(move, 0, vector()).distanceTo(initial) < 1e-7);
          for (const phase of [.2, .31, .44, TABLE_CARD_RELEASE]) {
            controller.update(1000 + phase * 960, null, seatIndex);
            const card = frame.worldToLocal(parent.localToWorld(controller.place(move, phase, vector())));
            const error = card.distanceTo(bone('righthandmiddle1'));
            assert.ok(error < .114, `seat ${seatIndex}, ${count} cards, index ${index}, phase ${phase}, grip error ${error}`);
            checkLowerBody(phase === TABLE_CARD_RELEASE);
          }
          assert.ok(controller.place(move, 1, vector()).distanceTo(landing) < 1e-7);
          controller.update(2050, null, seatIndex);
        }
      }
    }
    assert.equal(candidate.controller.slot(0, 0, 13, vector()), null, 'bottom touch cards remain separately controlled');
  } finally {
    candidate.controller.dispose(); baseline.controller.dispose();
  }
});

test('Murlan 3D backs use the bottom hand normalized fan profile with bounded overlap', () => {
  const cardWidth = .312;
  const profile = createMurlanOpponentFan(cardWidth);
  for (const count of [1, 2, 7, 13, 27]) {
    const reference = fanMetrics(390, 844, count);
    const width = cardWidth * profile.cardScale;
    const spread = Math.min(.414, (count - 1) * width * reference.spacing / reference.cardWidth);
    assert.ok(Math.abs(profile.slot(count - 1, count).x - profile.slot(0, count).x - spread) < 1e-9);
    for (let i = 0; i < count; i++) {
      const slot = profile.slot(i, count), shape = murlanFanShape(i, count);
      assert.equal(slot.roll, shape.roll);
      assert.ok(Math.abs((slot.y - profile.centerY) / width - 9 / reference.cardWidth * shape.crown) < 1e-9);
      if (!i) continue;
      const previous = profile.slot(i - 1, count);
      assert.ok(slot.z - previous.z > .003);
      assert.ok(slot.x - previous.x < width, 'no gaps or non-overlapping cards');
    }
  }
});

test('Murlan imported chair fits after asset yaw, preserving cushion floor and original front edge', () => {
  const model = new T.Group();
  const mat = new T.MeshBasicMaterial({ color: '#db6727' });
  const cushion = new T.Mesh(new T.BoxGeometry(.74,.1,.65), mat);
  const leg = new T.Mesh(new T.BoxGeometry(.3,.41,.3), mat);
  const back = new T.Mesh(new T.BoxGeometry(.63,.8,.1), mat);
  cushion.position.y = .41; leg.position.y = .205; back.position.set(0,.75,-.29);
  model.add(cushion, leg, back);
  model.position.set(.25, -.11, .13);
  model.rotation.y = Math.PI * .4;
  const wrapper = { x:1.28, y:1.28*1.08, z:1.28 };
  const baseline = model.clone(true);
  fitSeatModel(baseline, .725, wrapper);
  const candidate = fitMurlanChairPresentation(model.clone(true), .725, wrapper);
  const oldBox = new T.Box3().setFromObject(baseline, true);
  const newBox = new T.Box3().setFromObject(candidate, true);
  assert.ok(Math.abs(oldBox.min.y - newBox.min.y) < 1e-8);
  assert.ok(Math.abs(oldBox.max.y - newBox.max.y) < 1e-8);
  assert.ok(Math.abs(oldBox.max.z - newBox.max.z) < 1e-8);
  assert.ok(newBox.min.z < oldBox.min.z);
  assert.ok(newBox.getSize(vector()).x > oldBox.getSize(vector()).x * 1.3);
  assert.equal(candidate.children[0].children[0].material, mat);
});

test('a Pass with a high visible obstruction never aims through it or plays a phantom tap', async () => {
  const bumper = new T.Mesh(new T.PlaneGeometry(24, 24), new T.MeshBasicMaterial());
  const rail = bumper.clone();
  rail.rotation.x = bumper.rotation.x = -Math.PI / 2;
  const tableHeight = .725 / .76;
  rail.position.y = .056 + .76 * tableHeight;
  bumper.position.y = .056 + .956 * tableHeight;
  const impacts = [];
  const {controller} = table({
    kind: 'murlan', count: 2,
    getPassSurfaces: () => [rail, bumper],
    onPassKnock: (seat) => impacts.push(seat)
  });
  try {
    const [, actor] = await controller.ready;
    const wrist = () => actor.root.parent.worldToLocal(actor.bones.get('righthand').getWorldPosition(vector()));
    controller.update(990, null, 1);
    const before = wrist();
    controller.gesture(1, 'PASS', 1000);
    controller.update(1347, null, 1);
    const away = wrist();
    assert.ok(Math.abs(away.z - before.z) < .07, 'near-rack acknowledgment, not a reach through geometry');
    assert.deepEqual(impacts, []);
    controller.update(1700, null, 1);
    assert.ok(wrist().distanceTo(before) < .024, 'natural resting reset');
  } finally {
    controller.dispose();
    rail.geometry.dispose();
    rail.material.dispose();
  }
});
