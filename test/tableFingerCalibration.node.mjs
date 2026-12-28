import { configureTuriLoader } from '../webapp/src/games/shared/careerTuri.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { humanoidBones } from '../webapp/src/games/tiranastreets/street-career/humanoidRig.mjs';
import { createTableFingerBend, tableHandBones } from '../webapp/src/pages/Games/shared/tableHandPose.js';
import { murlanSeatGrip } from '../webapp/src/pages/Games/shared/murlanSeatGrip.js';
import { ARENA_BOARD_HUMAN_HEIGHT, ARENA_BOARD_HUMAN_URL } from '../webapp/src/pages/Games/shared/tablePlayers.js';

async function actor(url) {
  const data = readFileSync(new URL('../webapp/public' + url, import.meta.url));
  const loader = configureTuriLoader(new GLTFLoader());
  loader.register(() => ({name: 'EXT_texture_webp', loadTexture: async () => new T.Texture()}));
  return (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
}

for (const [url, height] of [[TURI_MODEL_URL, 2.40], [ARENA_BOARD_HUMAN_URL, ARENA_BOARD_HUMAN_HEIGHT]]) {
  test(url + ' · both hands fit the piece, settle at pickup and let go without finger snaps', async () => {
    const root = await actor(url);
    const box = new T.Box3().setFromObject(root, true);
    root.scale.multiplyScalar(height / (box.max.y - box.min.y));
    root.rotation.set(.12, -.94, -.15);
    const bones = tableHandBones(humanoidBones(root));
    const sides = [];
    for (const side of ['left', 'right']) {
      const joint = name => bones.get(side + 'hand' + name);
      const point = name => joint(name).getWorldPosition(new T.Vector3());
      const gap = () => point('thumb4').distanceTo(point('index4'));
      const moving = ['thumb1','thumb2','thumb3','index1','index2','index3'].map(joint);
      const sample = () => moving.map(b => b.quaternion.clone().normalize());
      const rest = sample(), start = gap();
      const flex = createTableFingerBend(bones, side);
      const palm = point('middle1').sub(point('')).cross(point('index1').sub(point('pinky1'))).normalize();
      flex(1.25);
      const before = point('index4');
      flex(1.25, { spread: .8 });
      const shift = point('index4').sub(before);
      assert.ok(shift.length() > .001);
      assert.ok(Math.abs(shift.dot(palm)) < 1e-6, 'spreading a flexed index finger preserves its tapping depth');
      flex(.47, null, .455); // seated idle, before the first pickup
      let previous = sample(), card;
      for (let i = 0; i <= 60; i++) {
        const grip = murlanSeatGrip.pinch(i / 60, .20, .48);
        flex(.47, grip, grip.aperture);
        const pose = sample();
        pose.forEach((angle, j) => assert.ok(angle.angleTo(previous[j]) < .115, moving[j].name));
        previous = pose;
        if (i === 12) {
          card = gap();
          assert.ok(card > .018 && card < .026);
        }
        if (i >= 12 && i <= 28) assert.ok(Math.abs(gap() - card) < 1e-6);
        if (i === 41) assert.ok(gap() > 2 * card);
      }
      flex(0);
      const tile = createTableFingerBend(bones, side, true);
      tile(.47, { opposition: .82, thumb: 1.63, index: 1.41 }, .2951);
      const domino = gap();
      assert.ok(domino > card + .004 && domino < .032);
      sides.push({ card, domino });
      tile(0);
      assert.ok(Math.abs(gap() - start) < 1e-6);
      sample().forEach((angle, j) => assert.ok(angle.angleTo(rest[j]) < 1e-6));
    }
    for (const grip of ['card','domino']) assert.ok(Math.abs(sides[0][grip] - sides[1][grip]) < .0001);
  });
}

test('missing or collapsed finger joints preserve the authored axes and never borrow a tip from another digit', async () => {
  const bones = humanoidBones(await actor(TURI_MODEL_URL));
  const indexTip = bones.get('lefthandthumb4');
  bones.delete('lefthandindex4');
  tableHandBones(bones);
  assert.equal(bones.get('lefthandindex4'), indexTip);
  assert.equal(bones.has('lefthandthumb4'), false);
  bones.delete('lefthandpinky1');
  bones.delete('lefthandmiddle1');
  const hinge = bones.get('lefthandindex2');
  const rest = hinge.quaternion.clone().normalize();
  const flex = createTableFingerBend(bones, 'left');
  flex(.7, { opposition: 1 });
  assert.ok(hinge.quaternion.angleTo(rest) > .1, 'the surviving knuckles still provide a palm');
  flex(0);
  assert.ok(hinge.quaternion.angleTo(rest) < 1e-6);
  bones.get('lefthandindex3').position.setScalar(0);
  createTableFingerBend(bones, 'left')(.7);
  assert.ok(hinge.quaternion.angleTo(rest) < 1e-6, 'zero-length segment has no reliable hinge');
  bones.delete('lefthandring1');
  const thumb = bones.get('lefthandthumb2');
  const current = thumb.quaternion.clone();
  createTableFingerBend(bones, 'left')(1);
  assert.ok(thumb.quaternion.equals(current), 'one knuckle cannot define a palm');
});

test('knock flexion starts at the knuckle and the thumb clears the other fingers before release',async()=>{
  for(const url of [TURI_MODEL_URL,ARENA_BOARD_HUMAN_URL]){
    const root=await actor(url);
    const bones=tableHandBones(humanoidBones(root));
    const flex=createTableFingerBend(bones,'right',true);
    const snapshot=weight=>{
      flex(.47,{knock:weight});
      return ['index1','index3','thumb3'].map(name=>bones.get('righthand'+name).quaternion.clone());
    };
    const start=snapshot(0),mid=snapshot(.5),end=snapshot(1);
    const fraction=mid.map((q,i)=>q.angleTo(start[i])/end[i].angleTo(start[i]));
    assert.ok(fraction[0]>fraction[1] && fraction[1]>fraction[2]);
    assert.ok(snapshot(.5).every((q,i)=>q.angleTo(mid[i])<1e-6));
    assert.ok(snapshot(0).every((q,i)=>q.angleTo(start[i])<1e-6));
  }
});
