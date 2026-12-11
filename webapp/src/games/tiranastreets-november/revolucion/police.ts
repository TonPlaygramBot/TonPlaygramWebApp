import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { applyForceLOD, loadForceLOD, type ForceLOD } from '../forceLOD';
import { prepareForceUniform } from '../forceUniformMaterials';
import { FORCE_ASSET_BY_ID } from '../shared/albanianForces.mjs';
import { prepareHumanMaterials } from '../street-career/humanMaterials.mjs';
import { prepareVehicleMaterials } from '../vehicleMaterials';
import { createShield, shieldPose } from './shield';
import { clearWeaponInstance as releaseRig, disposeWeaponResources as releaseModels } from '../weaponModelResources';

// Each authored clip exports all 489 channels, including the unchanged bind
// transforms. Skip redundant bindings before cloning the crowd's mixers.
function motion(root: THREE.Group, clips: THREE.AnimationClip[], name: string) {
  const clip = THREE.AnimationClip.findByName(clips, name);
  if (!clip) throw Error(`Missing officer animation ${name}`);
  const tracks = clip.tracks.filter(track => {
    const [name, property] = track.name.split('.');
    const node = root.getObjectByName(name);
    if (!node || (property !== 'quaternion' && property !== 'position' && property !== 'scale')) return true;
    const rest = node[property].toArray();
    return track.values.some((v, i) => Math.abs(v - rest[i % rest.length]) > 1e-6);
  });
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

// The original people face +Z, vehicles +X. Keep imported scene transforms
// intact, center on the ground and align both with Revolucion's -Z forward.
function frame(model: THREE.Group, yaw: number) {
  const root = new THREE.Group();
  root.add(model);
  root.rotation.y = yaw;
  const bounds = new THREE.Box3().setFromObject(root);
  bounds.getCenter(root.position).negate();
  root.position.y = -bounds.min.y;
  return root;
}

// The FNSH skin includes forearm and shoulder patches inside the long sleeves.
// In the bent-arm pose they poke through the fabric. Drop only fully covered
// triangles on this scene's selected index buffer, leaving hands and neck intact.
function fitSleeves(model: THREE.Group, lod?: ForceLOD) {
  const skin = model.getObjectByName('Anatomical_head_and_hands');
  if (!(skin instanceof THREE.SkinnedMesh)) return;
  const geometry = lod?.get(skin.geometry) ?? skin.geometry;
  const position = geometry.getAttribute('position');
  if (!geometry.index) return;
  const hidden = new Uint8Array(position.count);
  for (let i = 0; i < hidden.length; i++) {
    const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i);
    if ((x > .3 && z < .2) || (x > .11 && y > 1.5 && y < 1.61)) hidden[i] = 1;
  }
  const indices = geometry.index.array, visible = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    if (!(hidden[a] && hidden[b] && hidden[c])) visible.push(a,b,c);
  }
  geometry.setIndex(visible);
}

function prepareOfficerRig(group: THREE.Group) {
  let shared: THREE.Skeleton | undefined;
  group.traverse(mesh => {
    if (!(mesh instanceof THREE.SkinnedMesh)) return;

    // frame() already measured the local bind pose. Allow for stride and arm
    // motion without skinning every source vertex again on first visibility.
    const box = mesh.boundingBox;
    if (!mesh.boundingSphere && box && !box.isEmpty()) {
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      sphere.radius += .75;
      if (Number.isFinite(sphere.radius)) mesh.boundingSphere = sphere;
    }

    // SkeletonUtils clones one skeleton per mesh, even when all seven parts
    // use the same bones. Keep the palette private to this officer.
    const skin = mesh.skeleton;
    if (!skin || skin.boneTexture || !skin.bones.length) return;
    const first = shared ??= skin;
    if (skin !== first && skin.boneInverses === first.boneInverses &&
        skin.bones.length === first.bones.length && skin.bones.every((bone, i) => bone === first.bones[i])) {
      mesh.skeleton = first;
    }
  });
}

/** The same uniform, vehicle, rig and compact mesh used by Street Career.
 * Instances share their source geometry and maps for the whole campaign. */
export async function loadPolice(signal = new AbortController().signal) {
  const uniform = FORCE_ASSET_BY_ID.get('fnsh_officer')!;
  const car = FORCE_ASSET_BY_ID.get('patrol_hatch')!;
  const [personBytes, carBytes] = await Promise.all(
    [uniform, car].map(asset => loadCityAssetBytes(asset.url, { signal }))
  );
  const loader = new GLTFLoader();
  const sources: THREE.Group[] = [];
  const instances = new Map<THREE.Group, THREE.AnimationMixer | null>();
  let releaseMaterials: (() => void) | undefined;
  let lod: ForceLOD | undefined;

  function dispose() {
    for (const [group, mixer] of instances) {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(group);
      group.removeFromParent();
      releaseRig(group);
    }
    instances.clear();
    releaseMaterials?.();
    lod?.forEach(g => g.dispose());
    lod?.clear();
    releaseModels(sources);
    sources.length = 0;
  }

  try {
    const person = await loader.parseAsync(personBytes, '');
    sources.push(person.scene);
    signal.throwIfAborted();
    prepareForceUniform(person.scene, uniform.id);
    // A stale or unavailable optional index buffer leaves the original intact.
    lod = await loadForceLOD(person, uniform.id, personBytes, signal).catch(() => undefined);
    signal.throwIfAborted();
    fitSleeves(person.scene, lod);
    const officerFrame = frame(person.scene, Math.PI);
    releaseMaterials = prepareHumanMaterials(officerFrame);
    const idle = motion(officerFrame, person.animations, 'Idle');
    const walk = motion(officerFrame, person.animations, 'Walk');
    const vehicle = await loader.parseAsync(carBytes, '');
    sources.push(vehicle.scene);
    signal.throwIfAborted();
    prepareVehicleMaterials(vehicle.scene);
    const carFrame = frame(vehicle.scene, Math.PI / 2);
    const shieldTemplate = createShield();
    sources.push(shieldTemplate);

    function instance(frame: THREE.Group) {
      const group = new THREE.Group();
      group.add(clone(frame));
      return group;
    }

    return {
      officer(seed: number) {
        const group = instance(officerFrame);
        if (lod) applyForceLOD(group, lod, true);
        prepareOfficerRig(group);
        const mixer = new THREE.AnimationMixer(group);
        instances.set(group, mixer);
        const stand = mixer.clipAction(idle).play();
        const step = mixer.clipAction(walk).setEffectiveWeight(0).play();
        mixer.setTime(seed * .37);
        const shield = shieldTemplate.clone();
        const pose = shieldPose(group.children[0], shield, seed);
        group.add(shield);
        pose.update(0,0,0);
        return {
          group,
          animate(dt: number, stride: number, alert = 0) {
            const weight = THREE.MathUtils.clamp(stride * 3, 0, 1);
            stand.setEffectiveWeight(1 - weight);
            step.setEffectiveWeight(weight).setEffectiveTimeScale(.5 + 1.2 * stride);
            pose.reset();
            mixer.update(dt);
            pose.update(dt,stride,alert);
          }
        };
      },
      vehicle() {
        const group = instance(carFrame);
        instances.set(group, null);
        return group;
      },
      dispose
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
