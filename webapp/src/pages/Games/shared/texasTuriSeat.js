import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TURI_CHARACTER } from '../../../config/playerCharacter.js';
import { createRestoredSeatedHumanActor } from './seatedHumanActors.js';

// Keep this local GLB independent of opponent themes and their recolouring.
// The table owns this load, including its embedded textures and skeletons.
async function loadTuri(option) {
  const gltf = await new GLTFLoader().loadAsync(option.modelUrl);
  return gltf.scene;
}

function releaseModel(...roots) {
  const resources = new Set();
  for (const root of roots) {
    root?.removeFromParent();
    root?.traverse(obj => {
      if (!obj.isMesh) return;
      resources.add(obj.geometry);
      if (obj.skeleton) resources.add(obj.skeleton);
      for (const mat of [obj.material].flat()) {
        if (!mat) continue;
        resources.add(mat);
        for (const value of Object.values(mat)) {
          if (value?.isTexture) resources.add(value);
        }
      }
    });
  }
  for (const resource of resources) resource.dispose();
}

// Imported chairs share an outer footprint, but their cushion heights
// differ. Probe only chair meshes on a centre line away from the backrest.
function cushionHeight(seat, fallback) {
  const { group, chairMeshes } = seat;
  if (!chairMeshes?.length) return fallback;
  group.updateWorldMatrix(true,true);
  const from = group.localToWorld(new THREE.Vector3(0,1.5,.12));
  const down = new THREE.Vector3(0,-1,0).transformDirection(group.matrixWorld);
  const probe = new THREE.Raycaster(from,down);
  for (const hit of probe.intersectObjects(chairMeshes,false)) {
    const y = group.worldToLocal(hit.point).y;
    if (y > -.28 && y < .47) return y;
  }
  return fallback;
}

export function createTexasTuriSeat({
  chairWidth,
  seatTop,
  load = loadTuri,
  saveData = globalThis.navigator?.connection?.saveData === true
}) {
  const mount = new THREE.Group();
  mount.name = 'Texas · local player';
  const focus = new THREE.Vector3();
  const aim = new THREE.Vector3();
  let current = null, template, model, pending, disposed = false;
  let lastFrame = -1;
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

  function refit() {
    if (!current || !model || disposed) return;
    if (mount.parent !== current.group) current.group.add(mount);
    mount.position.y = cushionHeight(current,seatTop);
    mount.updateWorldMatrix(true,true);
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
      // Texas chairs are about twice life size. Align hip and knee joints
      // in chair coordinates so the feet clear the leading cushion edge.
      model = createRestoredSeatedHumanActor(template,mount,{
        targetHeight:chairWidth*2.71, visualScaleMultiplier:1,
        seatHeight:chairWidth*.274, seatedZOffset:chairWidth*.073
      });
      if (!model?.rig.head) throw new Error('Missing Turi skeleton');
      model.actor.traverse(obj => {
        if (!obj.isMesh) return;
        obj.material = Array.isArray(obj.material) ? obj.material.map(mat=>mat.clone()) : obj.material.clone();
        obj.frustumCulled = false;
        obj.raycast = () => {};
      });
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
  // back opens a wider view of the player without changing table framing
  // or yaw. The host restores its camera basis before each rendered frame.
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
    camera.position.addScaledVector(current.forward,-turn*chairWidth*.59);
    aim.subVectors(focus,camera.position).normalize();
    const pitch = Math.asin(aim.y);
    camera.getWorldDirection(aim);
    camera.rotateX((pitch-Math.asin(aim.y))*turn);
    const frame = reduced?.matches ? 0 : Math.floor(seconds*24);
    if (frame === lastFrame) return;
    lastFrame = frame;
    const {rig} = model;
    const t = frame/24;
    rig.head.rotation.x = rig.saved.get(rig.head).rotation.x + .074 + .021*Math.sin(t*1.54);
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
