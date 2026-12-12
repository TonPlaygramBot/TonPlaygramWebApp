import { createArcadePose } from './arcadePose';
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

// The source lettering is physical geometry. Place stitched tabs over both
// name strips in bind space so they follow the same spine joint while walking.
function nameTabs(label: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#111921';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#455b68';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, 500, 84);
  ctx.font = 'bold 63px sans-serif';
  ctx.fillStyle = '#e2eef4';
  ctx.textAlign = 'center';
  ctx.fillText(label, 256, 70, 470);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const tab = new THREE.Mesh(new THREE.PlaneGeometry(.244, .047),
    new THREE.MeshStandardMaterial({ map, roughness: .91 }));
  const back = tab.clone();
  tab.position.set(0, 1.432, .202);
  back.position.set(0, 1.408, -.135);
  back.rotation.y = Math.PI;
  const tabs = new THREE.Group();
  tabs.add(tab, back);
  return tabs;
}

/** The same uniform, vehicle, rig and compact mesh used by Street Career.
 * Instances share their source geometry and maps for the whole campaign. */
export async function loadPolice(signal = new AbortController().signal) {
  const uniform = FORCE_ASSET_BY_ID.get('fnsh_officer')!;
  const car = FORCE_ASSET_BY_ID.get('patrol_hatch')!;
  const support = FORCE_ASSET_BY_ID.get('shqiponja_officer')!;
  const [personBytes, carBytes, supportBytes] = await Promise.all([
    loadCityAssetBytes(uniform.url, { signal }),
    loadCityAssetBytes(car.url, { signal }),
    loadCityAssetBytes(support.url, { signal }).catch(() => undefined)
  ]);
  const loader = new GLTFLoader();
  const sources: THREE.Group[] = [];
  const instances = new Map<THREE.Group, THREE.AnimationMixer | null>();
  const materials: (() => void)[] = [];
  const lods: ForceLOD[] = [];

  function dispose() {
    for (const [group, mixer] of instances) {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(group);
      group.removeFromParent();
      releaseRig(group);
    }
    instances.clear();
    for (const release of materials.splice(0)) release();
    for (const lod of lods.splice(0)) lod.forEach(g => g.dispose());
    releaseModels(sources);
    sources.length = 0;
  }

  async function uniformRig(bytes: ArrayBuffer, id: string) {
    const person = await loader.parseAsync(bytes, '');
    sources.push(person.scene);
    signal.throwIfAborted();
    prepareForceUniform(person.scene, id);
    const lod = await loadForceLOD(person, id, bytes, signal).catch(() => undefined);
    if (lod) lods.push(lod);
    signal.throwIfAborted();
    fitSleeves(person.scene, lod);
    const root = frame(person.scene, Math.PI);
    materials.push(prepareHumanMaterials(root));
    return { root, lod, idle: motion(root, person.animations, 'Idle'), walk: motion(root, person.animations, 'Walk') };
  }

  try {
    const fnsh = await uniformRig(personBytes, uniform.id);
    const supportRig = supportBytes ? await uniformRig(supportBytes, support.id).catch(() => fnsh) : fnsh;
    signal.throwIfAborted();
    // Reuse the bike unit's skeleton, fabric maps, and compact indices. A
    // separate woven blue jacket keeps the two unshielded units distinct.
    const blueTabs = nameTabs('OPERACIONALJA');
    const redTabs = supportRig === fnsh ? nameTabs('SHQIPONJAT') : undefined;
    sources.push(blueTabs);
    if (redTabs) sources.push(redTabs);
    let jacket: THREE.BufferGeometry | undefined;
    const fallbackCoats = new Map<string, THREE.MeshStandardMaterial>();
    function dress(group: THREE.Group, red: boolean) {
      const tabs = (red ? redTabs : blueTabs)?.clone();
      if (!tabs) return;
      const scene = group.children[0].children[0];
      scene.add(tabs);
      scene.getObjectByName('spine02')!.attach(tabs);
      group.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        const m = part.material;
        if (m.name === 'Shqiponjat red fabric') {
          // Retain the source's navy trousers and all the skin weights.
          if (!jacket) {
            const g = part.geometry.clone() as THREE.BufferGeometry;
            const positions = g.getAttribute('position'), colors = g.getAttribute('color');
            const tint = new THREE.Color(0x204975);
            for (let i = 0; i < colors.count; i++) {
              if (positions.getY(i) > .8) colors.setXYZ(i, tint.r, tint.g, tint.b);
            }
            jacket = g;
            materials.push(() => g.dispose());
          }
          part.geometry = jacket;
        } else if (supportRig === fnsh && m.name === 'Woven navy uniform') {
          // Continue with a local colour variant if the extra GLB was absent.
          if (!fallbackCoats.has(group.name)) {
            const coat = m.clone() as THREE.MeshStandardMaterial;
            coat.color.set(red ? 0xa91823 : 0x204975);
            fallbackCoats.set(group.name, coat);
            materials.push(() => coat.dispose());
          }
          part.material = fallbackCoats.get(group.name)!;
        }
      });
    }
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
      officer(seed: number, unit: 'fnsh' | 'shqiponjat' | 'operacionalja' = 'fnsh') {
        const { root, lod, idle, walk } = unit === 'fnsh' ? fnsh : supportRig;
        const group = instance(root);
        group.name = unit;
        if (lod) applyForceLOD(group, lod, true);
        if (unit !== 'fnsh') dress(group, unit === 'shqiponjat');
        prepareOfficerRig(group);
        const mixer = new THREE.AnimationMixer(group);
        instances.set(group, mixer);
        const stand = mixer.clipAction(idle).play();
        const step = mixer.clipAction(walk).setEffectiveWeight(0).play();
        mixer.setTime(seed * .37);
        const shield = unit === 'fnsh' ? shieldTemplate.clone() : undefined;
        const pose = shieldPose(group.children[0], shield, seed);
        if (shield) group.add(shield);
        const extra = createArcadePose(group,group.children[0],'police',shield);
        pose.update(0,0,0);
        return {
          group, arcade:extra.arcade, walkDuration: walk.duration,
          animate(dt: number, stride: number, alert = 0, surrender = 0, passAge = -1) {
            extra.restore();
            const weight = THREE.MathUtils.clamp(stride * 3, 0, 1);
            stand.setEffectiveWeight(1 - weight);
            step.setEffectiveWeight(weight).setEffectiveTimeScale(.5 + 1.2 * stride);
            pose.reset();
            mixer.update(dt);
            pose.update(dt,stride,alert,surrender,passAge);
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
