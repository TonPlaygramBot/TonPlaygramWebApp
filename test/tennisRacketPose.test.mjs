import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import {
  createMatch,
  side,
  BALL_RADIUS
} from '../shared/tabletennis/engine.js';
import {
  createMatch as createTennis,
  BALL_RADIUS as TENNIS_RADIUS
} from '../shared/tennis/engine.js';

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './shared/racketEquipment';
      export { bindRacketGrip } from './shared/racketGrip';
      export { bindHuman, humanPose, applyHumanPose } from './tabletennis/animation';
      export { bindTuriAthlete, poseAthlete } from './tennis/athlete';
      export * as THREE from 'three';
    `,
    resolveDir: new URL('../webapp/src/games/', import.meta.url).pathname
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm'
});
const {
  bindHuman,
  bindTuriAthlete,
  bindRacketGrip,
  createTableTennisPaddle,
  createTennisRacket,
  PADDLE_GRIP,
  RUBBER_FACE,
  STRING_CENTRE,
  humanPose,
  applyHumanPose,
  poseAthlete,
  THREE
} = await import(
  'data:text/javascript;base64,' +
    Buffer.from(outputFiles[0].text).toString('base64')
);

test('racket and paddle have finite, bounded geometry and distinct rubber faces', () => {
  const paddle = createTableTennisPaddle();
  const { racket } = createTennisRacket(0xdcff47);
  for (const gear of [paddle, racket]) {
    assert.ok(gear.children.length <= 5);
    let triangles = 0;
    gear.traverse((part) => {
      if (!part.isMesh) return;
      const { index, attributes } = part.geometry;
      triangles += index.count / 3;
      for (const attribute of Object.values(attributes))
        assert.ok(attribute.array.every(Number.isFinite));
      assert.ok(index.array.every((i) => i < attributes.position.count));
    });
    assert.ok(triangles > 0 && triangles < 1600);
  }
  for (const z of [1, -1]) {
    const ray = new THREE.Raycaster(
      new THREE.Vector3(0, 0, z),
      new THREE.Vector3(0, 0, -z)
    );
    const [hit] = ray.intersectObject(paddle, true);
    assert.ok(Math.abs(hit.point.z - z * RUBBER_FACE) < 1e-7);
    const paint = hit.object.geometry.attributes.color;
    assert.equal(paint.getX(hit.face.a) > 0.5, z > 0);
  }
});

test('tennis string bed absorbs one impact, fixes the frame and resets on seek or reduced motion', () => {
  const { racket, updateStrings } = createTennisRacket(0xff8168);
  const points = racket.children.find((p) => p.isLineSegments).geometry
    .attributes.position;
  assert.equal(points.count, (16 + 19) * 4 * 2);
  const rest = points.array.slice();
  updateStrings(0, false);
  const struck = points.array.slice();
  assert.ok(points.getZ(19 * 8 + 4) < -0.001);
  for (let i = 0; i < points.count; i += 8) {
    assert.ok(Math.abs(points.getZ(i)) < 1e-7);
    assert.ok(Math.abs(points.getZ(i + 7)) < 1e-7);
  }
  const version = points.version;
  updateStrings(0, false);
  assert.equal(points.version, version);
  updateStrings(0.035, false);
  assert.ok(points.getZ(19 * 8 + 4) > 0);
  updateStrings(0.13, false);
  assert.deepEqual(points.array, rest);
  updateStrings(0, false);
  assert.deepEqual(points.array, struck);
  updateStrings(0, true);
  assert.deepEqual(points.array, rest);
  updateStrings(0.025, false);
  updateStrings(-0.1, false);
  assert.deepEqual(points.array, rest);
});

test('table strokes use the saved hit, grip and rubber face for either seat after changing ends', () => {
  for (const endsSwapped of [false, true])
    for (const seat of [0, 1]) {
      for (const shot of ['drive', 'backspin', 'serve']) {
        const s = createMatch();
        s.endsSwapped = endsSwapped;
        const sign = side(seat, s);
        const yaw = sign > 0 ? Math.PI : 0;
        const stage = new THREE.Group(),
          root = new THREE.Group();
        const paddle = createTableTennisPaddle();
        stage.add(root, paddle);
        stage.rotation.y = endsSwapped ? Math.PI : 0;
        const hit = new THREE.Vector3(
          (shot === 'backspin' ? -0.23 : 0.26) * sign,
          1.09,
          sign * 1.3
        );
        Object.assign(s, { phase: 'rally', time: 2 });
        Object.assign(s.players[seat], {
          x: 0,
          z: sign * 1.7,
          swingAt: 2,
          hitX: hit.x,
          hitY: hit.y,
          hitZ: hit.z,
          hitShot: shot === 'serve' ? 'drive' : shot
        });
        Object.assign(s.ball, {
          last: seat,
          serve: shot === 'serve',
          x: 2,
          y: 2,
          z: 0
        });
        const pose = humanPose(s, seat, yaw);
        const fallback = { rest: [], bones: {}, followers: [], fingers: [] };
        applyHumanPose(fallback, pose, stage, root, paddle);
        const ballLocal = paddle.worldToLocal(stage.localToWorld(hit.clone()));
        assert.ok(
          ballLocal.distanceTo(
            new THREE.Vector3(0, 0, -BALL_RADIUS - RUBBER_FACE)
          ) < 1e-6
        );
        const grip = paddle.localToWorld(new THREE.Vector3(0, -PADDLE_GRIP, 0));
        assert.ok(
          grip.distanceTo(stage.localToWorld(pose.rightHand.clone())) < 1e-6
        );
        s.time = 2.329;
        const finish = humanPose(s, seat, yaw);
        s.time = 2.331;
        const ready = humanPose(s, seat, yaw);
        assert.ok(finish.rightHand.distanceTo(ready.rightHand) < 0.001);
        assert.ok(finish.paddleCenter.distanceTo(ready.paddleCenter) < 0.001);
      }
    }
});

test('court contact points the string centre from the solved hand at the ball surface', () => {
  for (const seat of [0, 1]) {
    const sign = seat === 0 ? 1 : -1;
    const s = createTennis();
    const root = new THREE.Group(),
      hand = new THREE.Bone();
    const { racket } = createTennisRacket(0xdcff47);
    const rig = {
      model: new THREE.Group(),
      bones: new Map([['hand_r', hand]]),
      rest: new Map(),
      floorY: 0
    };
    root.add(hand, racket, rig.model);
    root.rotation.y = seat === 0 ? Math.PI : 0;
    hand.position.set(-0.23, 1.15, 0.35);
    const centre = hand.position
      .clone()
      .addScaledVector(new THREE.Vector3(-0.96, 0, 0.28), STRING_CENTRE);
    Object.assign(s, { phase: 'rally', time: 2 });
    Object.assign(s.players[seat], { x: 0, z: 0, swingAt: 2 });
    Object.assign(s.ball, {
      x: -sign * centre.x,
      y: centre.y,
      z: -sign * (centre.z + TENNIS_RADIUS),
      serve: false,
      last: seat
    });
    poseAthlete(rig, root, racket, s, seat, 0, 0);
    assert.ok(racket.position.distanceTo(hand.position) < 1e-7);
    const actual = new THREE.Vector3(0, STRING_CENTRE, 0)
      .applyQuaternion(racket.quaternion)
      .add(racket.position);
    assert.ok(actual.distanceTo(centre) < 1e-7);
    assert.ok(
      new THREE.Vector3(0, 0, 1).applyQuaternion(racket.quaternion).z > 0.9
    );
  }
});

function turiJoints() {
  const glb = readFileSync(
    new URL(
      '../webapp/public/assets/tirana-streets/players/turi.glb',
      import.meta.url
    )
  );
  const { nodes, meshes, accessors } = JSON.parse(
    glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()
  );
  function joint(data) {
    const b = new THREE.Bone();
    b.name = data.name;
    if (data.rotation) b.quaternion.fromArray(data.rotation);
    if (data.translation) b.position.fromArray(data.translation);
    if (data.scale) b.scale.fromArray(data.scale);
    for (const child of data.children || []) b.add(joint(nodes[child]));
    return b;
  }
  // Keep the imported bind transforms and mesh bounds without decoding the
  // texture atlas. This also exercises the real height normalization.
  const bounds = meshes[0].primitives.map(
    (p) => accessors[p.attributes.POSITION]
  );
  const height =
    Math.max(...bounds.map((a) => a.max[1])) -
    Math.min(...bounds.map((a) => a.min[1]));
  const model = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, 0, 0, height, 0], 3)
  );
  model.add(
    new THREE.Mesh(geometry),
    joint(nodes.find((n) => n.name.endsWith(':Hips')))
  );
  return { model, height, nodes, joint };
}

test('Turi uses measured knuckle axes, retaining finger length and a stable grip on both handles', () => {
  const { joint, nodes } = turiJoints();
  for (const radius of [0.013, 0.022]) {
    const hand = joint(nodes.find((n) => n.name.endsWith(':RightHand')));
    const space = new THREE.Group(),
      arm = new THREE.Group();
    arm.add(hand);
    space.add(arm);
    const before = [];
    hand.traverse((b) =>
      before.push([b, b.position.clone(), b.quaternion.clone()])
    );
    const grip = bindRacketGrip(hand, radius);
    assert.ok(grip);
    const shaft = new THREE.Vector3(0.4, 0.8, 0.1).normalize();
    const offset = grip.offset(shaft, new THREE.Vector3(0, 0, 1));
    assert.ok(offset.length() > 0.07 && offset.length() < 0.13);
    arm.rotation.x = 0.42;
    space.rotation.y = Math.PI;
    grip.close(space);
    const joints = before.map(([b]) => b.quaternion.clone());
    grip.close(space);
    let moved = 0;
    before.forEach(([bone, position, q], i) => {
      assert.ok(bone.position.equals(position));
      assert.ok(bone.quaternion.equals(joints[i]), bone.name);
      if (q.angleTo(bone.quaternion) > 0.01) moved++;
    });
    assert.equal(moved, 16); // wrist and 3 joints per digit, never the tip markers
    const across = hand.children
      .find((b) => b.name.endsWith('Thumb1'))
      .position.clone()
      .sub(hand.children.find((b) => b.name.endsWith('Pinky1')).position);
    const direction = across
      .projectOnPlane(
        hand.children.find((b) => b.name.endsWith('Middle1')).position
      )
      .normalize();
    direction.applyQuaternion(hand.quaternion).applyQuaternion(arm.quaternion);
    assert.ok(direction.dot(shaft) > 0.999);
  }
});

const position = (object) => object.getWorldPosition(new THREE.Vector3());

test('court lunges place the strings against wide, deep and low returns without moving the player root', () => {
  for (const seat of [0, 1]) {
    const { model } = turiJoints(),
      rig = bindTuriAthlete(model);
    const root = new THREE.Group(),
      { racket } = createTennisRacket(0xdcff47);
    const sign = seat === 0 ? 1 : -1;
    root.add(model, racket);
    root.rotation.y = sign > 0 ? Math.PI : 0;
    root.position.set(1.2, 0, sign * 11);
    const origin = root.position.clone();
    const s = createTennis();
    s.phase = 'rally';
    Object.assign(s.players[seat], { x: origin.x, z: origin.z });
    for (const [dx, y, dz] of [
      [0.7, 1.15, -1.66],
      [1.68, 1.03, -0.75],
      [-1.39, 0.64, -0.87],
      [0.44, 0.31, -1.14],
      [0, 2.7, -0.5]
    ]) {
      s.time += 1;
      s.players[seat].swingAt = s.time;
      const ball = origin
        .clone()
        .add(new THREE.Vector3(dx * sign, y, dz * sign));
      Object.assign(s.ball, {
        x: ball.x,
        y,
        z: ball.z,
        serve: y === 2.7,
        last: seat
      });
      const snapshot = structuredClone(s);
      poseAthlete(rig, root, racket, s, seat, 0, 0);
      const touch = racket.localToWorld(
        new THREE.Vector3(0, STRING_CENTRE, TENNIS_RADIUS)
      );
      assert.ok(
        touch.distanceTo(ball) < 0.015,
        'court miss ' + touch.distanceTo(ball)
      );
      assert.deepEqual(s, snapshot);
      assert.ok(root.position.equals(origin));
      if (y < 2) {
        const feet = ['foot_l', 'foot_r'].map((name) =>
          position(rig.bones.get(name))
        );
        assert.ok(feet.every((foot) => foot.y > 0.07 && foot.y < 0.15));
        assert.ok(feet[0].distanceTo(feet[1]) > 0.33);
      }
      s.time += 0.56;
      poseAthlete(rig, root, racket, s, seat, 0, 0);
      assert.equal(model.position.x, 0);
      assert.equal(model.position.z, 0);
    }
  }
});

test('the table return plants both feet and recovers the imported hips under either stage orientation', () => {
  for (const swapped of [false, true]) {
    const { model, height } = turiJoints();
    model.scale.setScalar(1.75 / height);
    model.updateMatrixWorld(true);
    const rig = bindHuman(model);
    const stage = new THREE.Group(),
      root = new THREE.Group(),
      paddle = createTableTennisPaddle();
    stage.rotation.y = swapped ? Math.PI : 0;
    root.add(model);
    stage.add(root, paddle);
    const s = createMatch();
    s.endsSwapped = swapped;
    const sign = side(0, s);
    root.rotation.y = sign > 0 ? Math.PI : 0;
    root.position.set(0.15, 0, sign * 1.7);
    const start = rig.stance.hips.position.clone();
    const footHeights = rig.stance.legs.map(
      ({ chain }) => position(chain.hand).y
    );
    Object.assign(s, { phase: 'rally', time: 3 });
    Object.assign(s.ball, { last: 0, serve: false });
    Object.assign(s.players[0], {
      x: 0.15,
      z: sign * 1.7,
      swingAt: 3,
      hitShot: 'drive',
      hitX: 0.15 + sign * 0.3,
      hitY: 0.9,
      hitZ: sign * 0.82
    });
    const pose = () =>
      applyHumanPose(
        rig,
        humanPose(s, 0, root.rotation.y),
        stage,
        root,
        paddle
      );
    pose();
    const contact = paddle.localToWorld(
      new THREE.Vector3(0, 0, -BALL_RADIUS - RUBBER_FACE)
    );
    assert.ok(
      contact.distanceTo(
        stage.localToWorld(
          new THREE.Vector3(0.15 + sign * 0.3, 0.9, sign * 0.82)
        )
      ) < 0.015
    );
    assert.ok(start.distanceTo(rig.stance.hips.position) > 0.1);
    rig.stance.legs.forEach(({ chain }, i) =>
      assert.ok(Math.abs(position(chain.hand).y - footHeights[i]) < 0.015)
    );
    const anchor = position(paddle);
    pose();
    assert.ok(position(paddle).distanceTo(anchor) < 1e-6);
    s.time += 0.35;
    pose();
    assert.ok(rig.stance.hips.position.equals(start));
  }
});

test('Tennis backhands release the guiding hand continuously before idle recovery', () => {
  for (const seat of [0, 1]) {
    const { model } = turiJoints();
    const rig = bindTuriAthlete(model);
    const root = new THREE.Group();
    const { racket } = createTennisRacket(0xdcff47);
    const sign = seat === 0 ? 1 : -1;
    root.add(model, racket);
    root.rotation.y = sign > 0 ? Math.PI : 0;
    const s = createTennis();
    s.phase = 'rally';
    Object.assign(s.players[seat], { x: 0, z: 0, swingAt: 2 });
    Object.assign(s.ball, { x: -.75 * sign, z: -1 * sign, y: 1.14, serve: false, last: seat });
    const pose = (at) => {
      s.time = 2 + at;
      poseAthlete(rig, root, racket, s, seat, 0, 0);
      return position(rig.bones.get('hand_l'));
    };
    const start = pose(0);
    assert.equal(rig.contact.wing, 1);
    assert.ok(start.distanceTo(position(rig.bones.get('hand_r'))) < .45);
    const before = pose(.549);
    const after = pose(.551);
    assert.ok(before.distanceTo(after) < .015, 'backhand recovery snaps by ' + before.distanceTo(after) + ' m');
  }
});

test('Turi presents a palm-up serve, retains the actual wrist and releases the toss without changing match state', () => {
 for(const seat of [0,1]){
  const {model}=turiJoints(), rig=bindTuriAthlete(model);
  const root=new THREE.Group(), {racket}=createTennisRacket(0xdcff47), sign=seat===0?1:-1;
  root.add(model,racket);root.rotation.y=seat===0?Math.PI:0;
  root.position.set(1.8*sign,0,12.4*sign);
  const s=createTennis();s.score.server=seat;
  Object.assign(s.players[seat],{x:root.position.x,z:root.position.z});
  Object.assign(s.ball,{x:root.position.x,y:1.25,z:root.position.z-.3*sign,last:seat});
  s.phase='serve';
  const state=structuredClone(s);poseAthlete(rig,root,racket,s,seat,0,0);
  assert.deepEqual(s,state);
  assert.ok(rig.servePalm.normal.y>.65);
  const wrist=position(rig.bones.get('hand_l'));
  assert.ok(wrist.distanceTo(root.localToWorld(new THREE.Vector3(.421,1.18,.31)))<.002);
  assert.ok(rig.servePalm.center.distanceTo(wrist)>.04);
  s.phase='toss';s.phaseAt=0;
  let last=rig.bones.get('lowerarm_l').getWorldQuaternion(new THREE.Quaternion());
  for(let t=0;t<=.55;t+=.005){
   s.time=t;s.ball.y=1.25+Math.sin(Math.min(1,t/.65)*Math.PI*.65)*1.6;
   const snapshot=structuredClone(s);poseAthlete(rig,root,racket,s,seat,0,0);
   assert.deepEqual(s,snapshot);
   const q=rig.bones.get('lowerarm_l').getWorldQuaternion(new THREE.Quaternion());
   if (t<=.34) assert.ok(q.angleTo(last)<.30,'forearm rotation jump at '+t+' : '+q.angleTo(last));
   if (t>=.30) assert.equal(rig.servePalm,undefined);
   last=q;
  }
  s.phase='rally';s.time=.6;poseAthlete(rig,root,racket,s,seat,0,0);
  assert.equal(rig.servePalm,undefined);
 }
});

test('Tennis IK publishes every original Turi joint without eagerly walking finger subtrees during each limb solve', () => {
  let updates = 0;
  const source = THREE.Object3D.prototype.updateMatrix;
  THREE.Object3D.prototype.updateMatrix = function () {
    updates++;
    return source.call(this);
  };
  try {
    for (const seat of [0, 1]) {
      const { model } = turiJoints(), rig = bindTuriAthlete(model);
      const root = new THREE.Group(), { racket } = createTennisRacket(0xdcff47);
      root.add(model, racket);
      const sign = seat === 0 ? 1 : -1;
      root.rotation.y = seat === 0 ? Math.PI : 0;
      root.position.set(.6, 0, sign * 10.8);
      const s = createTennis();
      s.score.server = seat;
      Object.assign(s.players[seat], { x: root.position.x, z: root.position.z });
      for (const [phase, age] of [
        ['serve', 0], ['toss', .08], ['toss', .29], ['toss', .59],
        ['rally', 0], ['rally', .2], ['rally', .54], ['rally', .56]
      ]) {
        s.phase = phase;
        s.time = 2 + age;
        s.phaseAt = 2;
        s.players[seat].swingAt = phase === 'rally' ? 2 : -100;
        Object.assign(s.ball, {last:seat, x: root.position.x+.3, y:1.25, z:sign*9.8});
        updates = 0;
        poseAthlete(rig, root, racket, s, seat, .8, .7, -.4);
        const count = updates;
        const actual = [...rig.rest.keys()].map(bone => bone.matrixWorld.toArray());
        root.updateWorldMatrix(true, true);
        assert.deepEqual([...rig.rest.keys()].map(bone => bone.matrixWorld.toArray()), actual,
          'published bone matrices must already include every final IK transform');
        assert.ok(count < 700, 'matrix compose budget: ' + count);
      }
    }
  } finally {
    THREE.Object3D.prototype.updateMatrix = source;
  }
});
