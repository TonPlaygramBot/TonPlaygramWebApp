import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { FORCE_ASSET_BY_ID } from '../shared/albanianForces.mjs';
import { COLLECTION_BY_ID } from '../shared/vehicleCollection.mjs';
import { prepareVehicleMaterials } from '../vehicleMaterials';
import { disposeWeaponResources as disposeModels } from '../weaponModelResources';

// Static scenery on the two outer verges of the gathering. Neither
// vehicle enters the playable strip (|x| <= 8.7) or a moving truck's bay.
// Both GLBs keep their original scale, livery, embedded maps and attribution.
const spaces = [
  { name: 'FNSH', x: -11.65, z: -9.5, yaw: Math.PI + .29,
    url: FORCE_ASSET_BY_ID.get('fnsh_armored_van')!.url },
  { name: 'Operacionalja', x: 11.45, z: -6.3, yaw: Math.PI - .29,
    url: COLLECTION_BY_ID.get('benz')!.url }
];

type Frame = { elapsed: number; session?: { mode: string } | null };
type Display = {
  root: THREE.Group; shade: THREE.Mesh;
  light?: ReturnType<typeof addBeacon>;
};

// A single ribbed blue lens and a rotating highlight. No extra scene lights
// or shadow passes, and the highlight freezes with the simulation clock.
function addBeacon(root: THREE.Group, roof: number) {
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.119,.143,.051,20),
    new THREE.MeshStandardMaterial({ color: 0x191c27, roughness: .37, metalness: .46 }));
  base.position.set(0,roof-.01,0);
  base.name = 'Operacionalja · beacon';
  const phase = {value: 0};
  const lens = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(.114,0), new THREE.Vector2(.11,.112),
    new THREE.Vector2(.087,.144), new THREE.Vector2(0,.149)
  ],24),new THREE.ShaderMaterial({
    uniforms: { phase }, toneMapped:false,
    vertexShader: `
      varying vec2 panel;
      void main(){
        panel = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float phase;
      varying vec2 panel;
      void main(){
        float a = panel.x * 6.2831853;
        float shine = pow(.5+.5*cos(a-phase),4.);
        float lens = .83+.13*sin(20.*a)+.04*cos(63.*panel.y);
        vec3 color = mix(vec3(.018,.12,.89),vec3(.39,.91,1.),shine);
        gl_FragColor = vec4(lens*color,1.);
        #include <colorspace_fragment>
      }`
  }));
  lens.position.y = .026;
  base.add(lens);
  root.add(base);

  return phase;
}

export function createSupportFleet(shadeTemplate: THREE.Mesh) {
  const group = new THREE.Group();
  group.name = 'Revolucion · parked units';
  group.visible = false;
  const displays: Display[] = [];
  const controller = new AbortController();
  let pending: Promise<void> | undefined;

  async function park(space: typeof spaces[number], loader: GLTFLoader) {
    const { signal } = controller;
    let owned: THREE.Group | undefined;
    try {
      const bytes = await loadCityAssetBytes(space.url, { signal });
      if (signal.aborted) return;
      const model = (await loader.parseAsync(bytes,'')).scene;
      const root = owned = new THREE.Group();
      root.add(model);
      if (signal.aborted) return;
      prepareVehicleMaterials(model);
      // Career vehicles face +X. Centre the complete imported scene without
      // altering the wheel pivots or the individual model transforms.
      root.name = space.name;
      model.rotation.y += Math.PI / 2;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      model.position.sub(center);
      model.position.y += size.y/2;
      const light = space.name === 'Operacionalja' ? addBeacon(root,size.y) : undefined;
      root.position.set(space.x,0,space.z);
      root.rotation.y = space.yaw;
      root.visible = false;

      // Loading can finish in transit while the local truck is hidden
      // or rotated. Only borrow its texture and geometry.
      const shade = shadeTemplate.clone();
      shade.visible = true;
      shade.rotation.set(0,0,0);
      shade.position.set(0,.035,0);
      shade.scale.set(size.x*.68,1,size.z*.59);
      root.add(shade);
      displays.push({root,shade,light});
      group.add(root);
      owned = undefined;
    } catch (error) {
      if (!signal.aborted) console.warn('Optional parked vehicle unavailable',space.name,error);
    } finally {
      if (owned) disposeModels([owned]);
    }
  }

  async function load() {
    // Only the collection car needs Draco. Let any in-flight worker finish
    // before termination, even if the player exits during model decoding.
    const draco = new DRACOLoader().setDecoderPath('/assets/tirana-streets/imported/draco/').setWorkerLimit(1);
    const loader = new GLTFLoader().setDRACOLoader(draco);
    try {
      await Promise.all(spaces.map(space => park(space, loader)));
    } finally {
      draco.dispose();
    }
  }

  function update({session,elapsed}: Frame, calm: boolean, eye?: THREE.Vector3,
      district?: {x:number; y:number; z:number; yaw:number}) {
    const active = session?.mode === 'free' || session?.mode === 'sandbox';
    group.visible = active && !controller.signal.aborted;
    if (!group.visible) return;
    // In transit only one gathering can be inside the GLB visibility
    // radius. Move its original models together, still using a local eye.
    group.position.set(district?.x ?? 0, district?.y ?? 0, district?.z ?? 0);
    group.rotation.y = district?.yaw ?? 0;
    pending ??= load();
    for (const { root,light } of displays) {
      const distance = eye ? eye.distanceToSquared(root.position) : 0;
      root.visible = !eye || (distance < 34*34 && (distance > 3.3*3.3 || eye.y > 3.3));
      if (light) light.value = calm ? .75 : elapsed*4.4;
    }
  }

  return {
    group, update, whenIdle: () => pending ?? Promise.resolve(),
    dispose() {
      controller.abort();
      group.removeFromParent();
      // Shadows borrow the shared city texture and geometry. The GLB scenes
      // and beacon decorations are owned by this layer alone.
      for (const {shade} of displays) shade.removeFromParent();
      disposeModels([group]);
      group.clear();
      displays.length = 0;
    }
  };
}
