import { configureTuriLoader, prepareCareerTuri } from '../../../games/shared/careerTuri.mjs';
import * as THREE from 'three';
import { tableHandBones } from './tableHandPose.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { humanoidBones } from '../../../games/tiranastreets/street-career/humanoidRig.mjs';
import { releaseModel, cushionHeight, texasActionLean, texasActionPhase, applyTexasHandAction, texasStandingShoeProfile, plantTexasSeatedShoes } from './texasSeatAssets.js';
import { TURI_CHARACTER } from '../../../config/playerCharacter.js';
import { createRestoredSeatedHumanActor } from './seatedHumanActors.js';

// Keep this local GLB independent of opponent themes and their recolouring.
// The table owns this load, including its embedded textures and skeletons.
async function loadTuri(option) {
  const gltf = await configureTuriLoader(new GLTFLoader()).loadAsync(option.modelUrl);
  return gltf.scene;
}

export function createTexasTuriSeat({
  chairWidth,
  seatTop,
  seatHeight = chairWidth*.274,
  seatedZOffset = chairWidth*.073,
  targetHeight = chairWidth*2.7,
  floor,
  load = loadTuri,
  saveData = globalThis.navigator?.connection?.saveData === true
}) {
  const mount = new THREE.Group();
  mount.name = 'Texas · local player';
  const focus = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const framing = new THREE.Matrix4();
  const centered = new THREE.Quaternion();
  let current = null, template, model, pending, disposed = false;
  let lastFrame = -1;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  function refit() {
    if (!current || !model || disposed) return;
    if (mount.parent !== current.group) current.group.add(mount);
    mount.position.y = cushionHeight(current,seatTop);
    mount.updateWorldMatrix(true,true);
    plantTexasSeatedShoes(model.actor, model.bones, current.group, model.shoes, floor);
    model.rig.head.getWorldPosition(focus);
    focus.y -= .045*chairWidth;
  }

  async function prepare() {
    try {
      const loaded = await load(TURI_CHARACTER);
      if (disposed) {
        releaseModel(loaded);
        return null;
      }
      if (!loaded?.isObject3D) throw new Error('Missing Turi GLB');
      template = loaded;
      template.userData.playerCharacterId = TURI_CHARACTER.id;
      // The Texas height is already expressed in chair scene units. Do
      // not inherit the legacy board-camera presentation multiplier.
      model = createRestoredSeatedHumanActor(template,mount,{
        targetHeight,
        seatHeight, seatedZOffset,
        visualScaleMultiplier: 1
      });
      if (!model?.rig.head) throw new Error('Missing Turi skeleton');
      model.actor.traverse(obj => {
        if (!obj.isMesh) return;
        obj.frustumCulled = false;
        obj.raycast = () => {};
      });
      prepareCareerTuri(model.actor);
      model.bones = tableHandBones(humanoidBones(model.actor));
      if (floor) model.shoes = texasStandingShoeProfile(template);
      // Turi's unweighted end markers stop short of the skinned pads.
      // Ratios measured from the bundled GLB's distal vertices along
      // each finger axis. Do not scale the mesh or any weighted link.
      // Calibrate only the seated clone, before measuring grip and flexion.
      for (const side of ['left', 'right']) {
        const pads = side === 'left' ? { index: 2.39, middle: 1.91, ring: 2, pinky: 1.88, thumb: 2.11 } :
          { index: 1.88, middle: 1.86, ring: 1.95, pinky: 1.66, thumb: 1.77 };
        for (const [finger, length] of Object.entries(pads)) {
          const end = model.bones.get(side + 'hand' + finger + '4');
          if (end && !end.children.length) end.position.multiplyScalar(length);
        }
      }
      model.hands = applyTexasHandAction(model.actor, model.bones, { referenceFold: true, calibratedPads: true });
      model.spine = model.bones.get('spine');
      model.spineX = model.spine.rotation.x;
      mount.visible = false;
      refit();
      return model;
    } catch (error) {
      releaseModel(template,model?.actor);
      model = template = null;
      if (!disposed) console.warn('Texas could not seat Turi',error);
      return null;
    }
  }

  function setPlayers(seats = [], players = []) {
    if (disposed) return null;
    // Online snapshots are reordered for each viewer. Never infer identity
    // from the physical chair index, including before a viewer has synced.
    const seat = seats[players.findIndex(player=>player?.isHuman)] ?? null;
    if (current !== seat) {
      mount.removeFromParent();
      current = seat;
      refit();
    }
    if (!seat || (saveData && !pending)) return null;
    pending ??= prepare();
    return pending;
  }

  // The normal card camera is already in front of this chair. Turning
  // back opens a wider view of the player without changing table framing.
  // The host restores its camera basis before each rendered frame.
  function update(camera,yaw,seconds,overhead) {
    if (!current || disposed) return;
    // On metered connections defer the embedded GLB until the viewer
    // starts to turn past the table. Never block dealing on its decode.
    if (!model) {
      if (!overhead && Math.abs(yaw) > Math.PI/2) pending ??= prepare();
      return;
    }
    const turn = THREE.MathUtils.smoothstep(Math.abs(yaw),2.02,2.96);
    mount.visible = !overhead && turn > 0;
    if (!mount.visible) return;
    // The old close offset framed an oversized head from above. At full
    // turn leave room for the correctly scaled shoulders in portrait.
    camera.position.addScaledVector(current.forward,-turn*chairWidth*1.58);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, focus.y+chairWidth*.2, turn);
    aim.subVectors(focus,camera.position).normalize();
    const pitch = Math.asin(aim.y);
    camera.getWorldDirection(aim);
    camera.rotateX((pitch-Math.asin(aim.y))*turn);
    const reveal = THREE.MathUtils.smoothstep(Math.abs(yaw),2.72,3.04);
    if (reveal > 0) {
      framing.lookAt(camera.position,focus,THREE.Object3D.DEFAULT_UP);
      camera.quaternion.slerp(centered.setFromRotationMatrix(framing),reveal);
    }
    const frame = reduced?.matches ? 0 : Math.floor(seconds*24);
    const phase = texasActionPhase(current,seconds*1000,reduced?.matches);
    if (!phase && frame === lastFrame) return;
    lastFrame = frame;
    const {rig} = model;
    const t = frame/24;
    const lean = texasActionLean(current,phase);
    model.spine.rotation.x = model.spineX + lean;
    model.hands(current.pokerAction,phase,mount,0,current);
    rig.head.rotation.x = rig.saved.get(rig.head).rotation.x + .074 + .021*Math.sin(t*1.54) - .52 * lean;
    rig.head.rotation.y = rig.saved.get(rig.head).rotation.y + .12*Math.sin(t*.94);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    mount.removeFromParent();
    releaseModel(model?.actor,template);
    current = model = template = pending = null;
  }
  return { setPlayers, refit, update, dispose };
}
