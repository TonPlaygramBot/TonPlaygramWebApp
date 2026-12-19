import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { createOpponent } from '../webapp/src/pages/Games/shared/texasOpponents.js';
import { texasChipHandTouchPoint, texasFoldTouchPoint } from '../webapp/src/pages/Games/shared/texasSeatAssets.js';
import { CARD_W, seatSurface, texasChipReleasePoint, TABLE_HEIGHT, TEXAS_FOLD_TIMING, TEXAS_CHIP_TIMING } from '../webapp/src/pages/Games/shared/texasSurface.js';

const source = readFileSync(new URL('../webapp/src/pages/Games/TexasHoldemArena.jsx', import.meta.url), 'utf8');
const constants = source.slice(source.indexOf('const MODEL_SCALE ='), source.indexOf('const BACK_THICKNESS ='));
const layout = Function(constants + `
  return {
    scale: TEXAS_ARENA_UNITS_PER_METRE, targetHeight: TEXAS_OPPONENT_TARGET_HEIGHT,
    seatTop: SEAT_THICKNESS, lower: TEXAS_MURLAN_SEATED_OFFSET_Y-TEXAS_MURLAN_CHARACTER_EXTRA_LOWER_OFFSET,
    inward: TEXAS_CHARACTER_TABLE_INWARD_OFFSET+TEXAS_MURLAN_SEATED_OFFSET_Z-TEXAS_MURLAN_CHARACTER_EXTRA_OUTWARD_OFFSET
  };
`)();

function rightDigitVertices(root) {
  const vertices = [];
  const handBone = /righthand(?:thumb|index|middle|ring|pinky)[123]/i;
  root.traverse(mesh => {
    if (!mesh.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let v = 0; v < position.count; v++) {
      let digitWeight = 0;
      for (let i = 0; i < 4; i++) {
        if (handBone.test(mesh.skeleton.bones[skinIndex.getComponent(v, i)]?.name ?? '')) {
          digitWeight += skinWeight.getComponent(v, i);
        }
      }
      if (digitWeight > .65) vertices.push([mesh, v]);
    }
  });
  return vertices;
}

test('Poker’s authored finger skin clears the felt through fold and chip contact, then resets', async () => {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'HEADLESS_TEXTURES', loadTexture: async () => new THREE.Texture() }));
  const data = readFileSync(new URL('../webapp/public/assets/table-tennis/chess-human.glb', import.meta.url));
  const { scene } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  const digits = ['thumb', 'index', 'middle', 'ring', 'pinky'];
  const { pickup, release, rest } = TEXAS_CHIP_TIMING;
  // Four orientations and chair elevations, with a transformed parent as on a scaled arena.
  for (const [i, radius, cushion] of [[0,3.05,-.15],[1,3.31,-.15],[3,3.31,0],[6,3.31,.18]]) {
    const arena = new THREE.Group(), group = new THREE.Group();
    arena.position.set(.55,.72,-1.17);
    arena.rotation.y = .6;
    arena.scale.setScalar(1.1);
    arena.add(group);
    const seat = { ...seatSurface(i,8), index:i, group, pokerActionAt:1000 };
    group.position.copy(seat.forward).multiplyScalar(radius).setY(.698);
    group.lookAt(arena.localToWorld(new THREE.Vector3(0,.698,0)));
    const actor = createOpponent(scene,{id:'reference', model:'chess', preserveMaterials:true, build:1},layout);
    group.add(actor.root);
    actor.root.position.y += cushion;
    const joints = digits.flatMap(digit => [1,2,3].map(link => actor.bones.get('righthand'+digit+link)));
    const original = joints.map(bone => bone.quaternion.clone());
    const position = name => arena.worldToLocal(actor.bones.get(name).getWorldPosition(new THREE.Vector3()));
    const skin = rightDigitVertices(actor.root);
    assert.ok(skin.length > 300, 'the original finger skin vertices are sampled');
    const point = new THREE.Vector3();
    function minimumSkinHeight() {
      arena.updateMatrixWorld(true); // updates SkinnedMesh bind inverse as on the render loop
      return Math.min(...skin.map(([mesh,v]) => arena.worldToLocal(
        mesh.localToWorld(mesh.getVertexPosition(v, point))
      ).y));
    }
    seat.pokerAction='FOLD';
    for (const age of [TEXAS_FOLD_TIMING.contact, TEXAS_FOLD_TIMING.release]) {
      actor.pose(seat,seat.pokerActionAt+age,false);
      assert.ok(position('righthandindex4').distanceTo(texasFoldTouchPoint(seat)) < .025);
      assert.ok(minimumSkinHeight() >= TABLE_HEIGHT-.002, 'the pad does not sink through felt during card contact');
    }
    seat.pokerAction='CHIP';
    let pinchDistance = 0;
    for (const age of [pickup-25, pickup,(pickup+release)/2,release,release+28]) {
      actor.pose(seat, seat.pokerActionAt+age,false);
      const index = position('righthandindex4');
      const thumb = position('righthandthumb4');
      if (age>=pickup && age<=release) {
        pinchDistance=index.distanceTo(thumb);
        assert.ok(Math.abs(pinchDistance-CARD_W*.36) < .014, `Seat ${i}: pinch spans the chip ${pinchDistance}`);
        assert.ok(index.distanceTo(texasChipHandTouchPoint(seat,age)) < .025, 'the index follows the visual chip target');
        const u = THREE.MathUtils.smoothstep(age, pickup, release);
        const disk = texasChipReleasePoint(seat).lerp(seat.chipAnchor, 1-u);
        const far = index.clone().sub(disk).setY(0), near = thumb.clone().sub(disk).setY(0);
        assert.ok(far.dot(seat.forward) < -CARD_W*.10 && near.dot(seat.forward) > CARD_W*.1,
          `Seat ${i}: both digits oppose around the chip, not just near one another`);
        assert.ok(near.length() < CARD_W*.26 && far.length() < CARD_W*.22,
          `Seat ${i}: both pads remain near the physical chip diameter`);
      }
      assert.ok(minimumSkinHeight() > TABLE_HEIGHT+.004, `Seat ${i} at ${age}: finger skin clears felt`);
    }
    assert.ok(position('righthandindex4').distanceTo(position('righthandthumb4')) > pinchDistance, 'release opens the pinch');
    const restored=()=>joints.forEach((joint,j)=>assert.ok(joint.quaternion.angleTo(original[j]) < .001,
      `Seat ${i}: ${joint.name} returned to rest`));
    actor.pose(seat,seat.pokerActionAt+rest+1,false);
    restored();
    actor.pose(seat,seat.pokerActionAt+pickup,false);
    actor.pose(seat,seat.pokerActionAt+pickup+1,true);
    restored();

    const chain = ['leftarm','leftforearm','lefthand','rightarm','rightforearm','righthand']
      .map(name => actor.bones.get(name));
    const bind = chain.map(bone => bone.quaternion.clone());
    const wristAxis = chain[5].position.clone().normalize();
    const bindWristInverse = bind[5].clone().invert();
    const angleStep = .041; // radians per 1 ms; catches the original 0.082 first-sample jump
    for (const [action,duration] of [['FOLD',TEXAS_FOLD_TIMING.duration],['CHIP',rest]]) {
      seat.pokerAction = action;
      let previous;
      for (let age=0; age<=duration+1; age++) {
        actor.pose(seat,seat.pokerActionAt+age,false);
        const poses = chain.map(bone => bone.getWorldQuaternion(new THREE.Quaternion()));
        if (previous) {
          poses.forEach((q,j) => assert.ok(q.angleTo(previous[j]) < angleStep,
            `Seat ${i} ${action} ${age}ms: jump in ${chain[j].name}`));
        }
        previous = poses;
        const wristDelta = chain[5].quaternion.clone().multiply(bindWristInverse).normalize();
        const axial = Math.abs(wristDelta.x*wristAxis.x+wristDelta.y*wristAxis.y+wristDelta.z*wristAxis.z);
        const roll = 2*Math.atan2(axial,Math.abs(wristDelta.w));
        assert.ok(roll < .94, `Seat ${i} ${action} ${age}ms: wrist axial roll ${roll}`);
        assert.ok(chain[5].quaternion.angleTo(bind[5]) < 1.71,
          `Seat ${i} ${action} ${age}ms: hand collapses into forearm`);
      }
      chain.forEach((bone,j)=>assert.ok(bone.quaternion.angleTo(bind[j])<.001,
        `Seat ${i} ${action}: ${bone.name} returns to seated rest`));
    }
  }
});
