import { createOfficerBaton } from './officerBaton.mjs';
import { createOfficerSprays } from './officerSpray';
import { createPepperSpray } from './fallenKit';
import { spraySocket } from './equipmentDrops.mjs';
import { createArcadePose } from './arcadePose';
import { legScuff } from './legScuff';
import { headwear, hoodie, type OfficerUnit } from './officerHeadwear';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { applyForceLOD, loadForceLOD, type ForceLOD } from '../forceLOD';
import { prepareForceUniform } from '../forceUniformMaterials';
import { attachFictionalBackCode, FictionalBackCodes } from '../fictionalBackCode';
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
// triangles on this scene's selected index buffer, including the dense
// facial surface hidden inside the opaque motorcycle helmet.
function fitUniform(model: THREE.Group, closedHelmet: boolean, lod?: ForceLOD) {
  const skin = model.getObjectByName('Anatomical_head_and_hands');
  if (!(skin instanceof THREE.SkinnedMesh)) return;
  const geometry = lod?.get(skin.geometry) ?? skin.geometry;
  const position = geometry.getAttribute('position');
  if (!geometry.index) return;
  const hidden = new Uint8Array(position.count);
  // Both rigs share the same head-and-hands texture. A bind-space fabric
  // tint keeps all finger weights, including the thumb and cuff, in one draw.
  const colours = new Uint8Array(position.count * 3).fill(255);
  for (let i = 0; i < hidden.length; i++) {
    const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i);
    if (x > .28 && y < 1.42) {
      const seam = z > .246 && z < .261;
      colours[i*3] = seam ? 30 : 7;
      colours[i*3+1] = seam ? 68 : 15;
      colours[i*3+2] = seam ? 136 : 34;
    }
    if ((x > .3 && z < .22) || (x > .085 && y > 1.47 && y < 1.61) ||
      y > (closedHelmet ? 1.672 : 1.8)) hidden[i] = 1;
  }
  geometry.setAttribute('color',new THREE.Uint8BufferAttribute(colours,3,true));
  if (!Array.isArray(skin.material)) skin.material.vertexColors = true;
  const indices = geometry.index.array, visible = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    if (!(hidden[a] && hidden[b] && hidden[c])) visible.push(a,b,c);
  }
  geometry.setIndex(visible);
}

// Both officers use the same two-island eye texture. Its source UVs land
// on the pale margin of the atlas. Centre the irises in the existing lids.
function alignEyes(model: THREE.Group) {
  const eyes = model.getObjectByName('Eyeballs');
  if (!(eyes instanceof THREE.SkinnedMesh)) return;
  const {position,uv} = eyes.geometry.attributes;
  if (!uv) return;
  for (let i=0;i<position.count;i++) {
    const x = position.getX(i);
    const u = (x > 0 ? .705 : .29) + (x - Math.sign(x)*.032)/.048;
    const v = (x > 0 ? .298 : .71) - (position.getY(i)-1.7365)/.048;
    uv.setXY(i,u,v);
  }
}

// Suppress the cap and its small embroidered letters in this scene's
// selected index buffers. The same meshes also contain clothing and name
// strips, so hiding entire mesh nodes would remove most of the uniform.
function removeCap(model: THREE.Group, lod?: ForceLOD) {
  model.traverse(part => {
    if (!(part instanceof THREE.SkinnedMesh) || Array.isArray(part.material)) return;
    if (!['Woven navy uniform','Pearl white paint'].includes(part.material.name)) return;
    const geometry = lod?.get(part.geometry) ?? part.geometry;
    if (!geometry.index) return;
    const index = geometry.index.array, y = geometry.getAttribute('position');
    const visible: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      if (y.getY(index[i]) < 1.70) visible.push(index[i],index[i+1],index[i+2]);
    }
    geometry.setIndex(visible);
  });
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
  const sources: THREE.Object3D[] = [];
  const instances = new Map<THREE.Group, THREE.AnimationMixer | null>();
  const materials: (() => void)[] = [];
  const lods: ForceLOD[] = [];
  const backCodes = new FictionalBackCodes();
  const backReleases = new Map<THREE.Group,()=>void>();
  let visualSerial = 0;

  function dispose() {
    for (const release of backReleases.values()) release();
    backReleases.clear();
    backCodes.dispose();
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
    alignEyes(person.scene);
    const lod = await loadForceLOD(person, id, bytes, signal).catch(() => undefined);
    if (lod) lods.push(lod);
    signal.throwIfAborted();
    fitUniform(person.scene, id === support.id, lod);
    removeCap(person.scene, lod);
    const root = frame(person.scene, Math.PI);
    materials.push(prepareHumanMaterials(root));
    return { root, lod, idle: motion(root, person.animations, 'Idle'), walk: motion(root, person.animations, 'Walk') };
  }

  try {
    const fnsh = await uniformRig(personBytes, uniform.id);
    const supportRig = supportBytes ? await uniformRig(supportBytes, support.id).catch(() => fnsh) : fnsh;
    signal.throwIfAborted();
    // Reuse the authored vest, eyes, face and skin weights. Headwear and
    // tabs are rigid bind-space pieces, sharing one source per role.
    const outfits = {
      fnsh: headwear('fnsh'), shqiponjat: headwear('shqiponjat'), operacionalja: headwear('operacionalja')
    };
    const blackTabs = nameTabs('OPERACIONALE');
    const redTabs = supportRig === fnsh ? nameTabs('SHQIPONJAT') : undefined;
    sources.push(...Object.values(outfits),blackTabs);
    if (redTabs) sources.push(redTabs);
    const coats = new Map<OfficerUnit,{geometry:THREE.BufferGeometry,material:THREE.MeshStandardMaterial}>();
    function dress(group: THREE.Group, unit: OfficerUnit) {
      const scene = group.children[0].children[0];
      const attach = (bone: string, template: THREE.Group) => {
        const item = template.clone();
        scene.add(item);
        scene.getObjectByName(bone)!.attach(item);
      };
      attach('head', outfits[unit]);
      if (unit === 'fnsh') return;
      const casual = unit === 'operacionalja';
      const tabs = casual ? blackTabs : redTabs;
      if (tabs) attach('spine02',tabs);
      scene.traverse(part => {
        if (!(part instanceof THREE.SkinnedMesh) || Array.isArray(part.material)) return;
        if (!casual && part.material.name === 'Brown eyes CC0') part.visible = false;
        if (!tabs || part.material.name !== 'Woven navy uniform') return;
        // This mesh carries both the jacket and trousers. Preserve its
        // weave and creases when tinting the denim and sweatshirt.
        if (!coats.has(unit)) {
          const geometry = part.geometry.clone();
          const material = part.material.clone() as THREE.MeshStandardMaterial;
          const position = geometry.getAttribute('position');
          const rgb = new Float32Array(position.count * 3);
          const jacket = new THREE.Color(casual ? hoodie : 0xa91823);
          const trousers = casual ? new THREE.Color(0x365475) : material.color;
          for (let i=0; i<position.count; i++) {
            const t = position.getY(i) < 1 ? trousers : jacket;
            t.toArray(rgb,i*3);
          }
          geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));
          material.color.setRGB(1,1,1);
          material.vertexColors = true;
          coats.set(unit,{geometry,material});
          materials.push(() => { geometry.dispose(); material.dispose(); });
        }
        const coat = coats.get(unit)!;
        part.geometry = coat.geometry;
        part.material = coat.material;
      });
    }
    const vehicle = await loader.parseAsync(carBytes, '');
    sources.push(vehicle.scene);
    signal.throwIfAborted();
    prepareVehicleMaterials(vehicle.scene);
    const carFrame = frame(vehicle.scene, Math.PI / 2);
    const shieldTemplate = createShield();
    const batonTemplate = createOfficerBaton();
    const sprayTemplate = createPepperSpray();
    sprayTemplate.name='FNSH · belt spray';
    sprayTemplate.position.copy(spraySocket);
    const bindSpray=createOfficerSprays(sprayTemplate,sources);
    sources.push(shieldTemplate,batonTemplate,sprayTemplate);

    function instance(frame: THREE.Group) {
      const group = new THREE.Group();
      group.add(clone(frame));
      return group;
    }

    function uniformInstance(unit: OfficerUnit) {
      const { root, lod, idle, walk } = unit === 'shqiponjat' ? supportRig : fnsh;
      const group = instance(root);
      group.name = unit;
      if (lod) applyForceLOD(group, lod, true);
      dress(group,unit);
      prepareOfficerRig(group);
      // Fictional costume art only. Instances have scene-local visual lifetimes.
      if (unit === 'fnsh') {
        const release = attachFictionalBackCode(group, backCodes.codeFor('costume-' + (++visualSerial)));
        if (release) backReleases.set(group, release);
      }
      return {group, idle, walk};
    }

    return {
      // The two first-aid seats drive their own IK. Borrow only the
      // uniform and retain skeleton ownership in this shared model pool.
      responder() {
        const {group} = uniformInstance('fnsh');
        instances.set(group,null);
        return group;
      },
      officer(seed: number, unit: OfficerUnit = 'fnsh') {
        const { group, idle, walk } = uniformInstance(unit);
        const mixer = new THREE.AnimationMixer(group);
        instances.set(group, mixer);
        const stand = mixer.clipAction(idle).play();
        const step = mixer.clipAction(walk).setEffectiveWeight(0).play();
        // Mount before the first idle sample. The belt follows the pelvis,
        // while the hand socket retains the authored grip during swings.
        const holster=unit==='fnsh' ? batonTemplate.clone() : undefined;
        const spray=unit==='fnsh' ? sprayTemplate.clone() : undefined;
        if (spray) group.getObjectByName('root')!.attach(spray);
        if (holster) {
          holster.name='FNSH · belt baton';
          holster.visible=true;
          holster.position.set(.231,1.025,.051);
          holster.rotation.set(2.76,0,-.22);
          group.getObjectByName('root')!.attach(holster);
        }
        mixer.setTime(seed * .37);
        const shield = unit === 'fnsh' ? shieldTemplate.clone() : undefined;
        const pose = shieldPose(group.children[0], shield, seed);
        if (shield) group.add(shield);
        const baton = batonTemplate.clone();
        group.getObjectByName('wristR')!.add(baton);
        const extra = createArcadePose(group,group.children[0],'police',shield,undefined,baton,holster,spray,bindSpray(baton));
        let mark:ReturnType<typeof legScuff>|undefined;
        pose.update(0,0,0);
        return {
          group, rescue:extra.rescue, walkDuration: walk.duration,
          arcade(...args:Parameters<typeof extra.arcade>) {
            const hit=args[4]?.legHit;
            if (hit) (mark??=legScuff(group,materials))(hit);
            extra.arcade(...args);
          },
          animate(dt: number, stride: number, alert = 0, surrender = 0, retreat = false, cycle?: number, idleTime?: number) {
            extra.restore();
            mark?.();
            // Free walkers already supply a normalized weight. The legacy
            // parade uses a speed fraction and maintains its original pace.
            const weight = THREE.MathUtils.clamp(cycle == null ? stride * 3 : stride, 0, 1);
            if (idleTime != null) stand.time=idleTime%idle.duration;
            stand.setEffectiveWeight(1-weight).setEffectiveTimeScale(idleTime == null ? 1 : 0);
            // Absolute cycle belongs to the actor, never the borrowed rig.
            if (cycle != null) step.time=cycle*walk.duration;
            step.setEffectiveWeight(weight).setEffectiveTimeScale(cycle != null ? 0 : (retreat ? -1 : 1) * (.5 + 1.2 * stride));
            pose.reset();
            mixer.update(dt);
            pose.update(dt,stride,alert,surrender);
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
