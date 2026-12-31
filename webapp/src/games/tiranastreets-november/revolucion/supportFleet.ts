import {finishCareerForceVehicle} from '../forceVehicleFinish';
import { pyramidVans } from './pyramidVans';
import { scorch } from './vehicleFire.mjs';
import { scorchedBody } from './scorchedBody';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { loadCityAssetBytes } from '../cityAssetBytes.mjs';
import { FORCE_ASSET_BY_ID } from '../shared/albanianForces.mjs';
import { COLLECTION_BY_ID } from '../shared/vehicleCollection.mjs';
import { custodyBayFor, vanBay, vanBayFor, vanPose, vanLit, vanLightSeconds, supportRange, type VanState } from './parkedVan.mjs';
import { modelFractures } from './paneFracture';
import { createVanDoor } from './vanDoor';
import { plume, plumeNoise } from './patrolScene';
import { prepareVehicleMaterials } from '../vehicleMaterials';
import { disposeWeaponResources as disposeModels } from '../weaponModelResources';

// Two white Career Sprinters share one shell and the original door pivots. Neither
// vehicle enters the playable strip (|x| <= 8.7) or a moving truck's bay.
// Both GLBs keep their original scale, livery, embedded maps and attribution.
const spaces = [
  { name: 'FNSH', ...vanBay, url: FORCE_ASSET_BY_ID.get(vanBay.id)!.url },
  { name: 'Operacionalja', x: 11.45, z: -6.3, yaw: Math.PI - .29,
    url: COLLECTION_BY_ID.get('benz')!.url }
];

type Frame = { elapsed: number; session?: { mode: string; config?: {pyramidStart?:boolean} } | null; duel?: { van?: VanState } };
type Display = {
  root: THREE.Group; shade: THREE.Mesh;
  light?: ReturnType<typeof addBeacon>; van?: ReturnType<typeof vanDisplay>; custody?:boolean;
};

// The GLB is reused across districts. Only this view owns the decals and
// smoke, and the clock and condition always come from the current street.
function vanDisplay(root: THREE.Group, model: THREE.Group) {
  const door = model.getObjectByName('Sprinter_coachwork') ? createVanDoor(root,model) : undefined;
  const soot=scorchedBody(root);
  const wheels: THREE.Object3D[] = [];
  model.traverse(o=>{ if (o.name.startsWith('Wheel_')) wheels.push(o); });
  const radius=Number(FORCE_ASSET_BY_ID.get(vanBay.id)!.wheelRadius);
  let glass: ReturnType<typeof modelFractures>;
  let grain: THREE.DataTexture | undefined;
  const wisps: ReturnType<typeof plume>[] = [];
  return {
    update(state: VanState | undefined, time: number, calm: boolean) {
      soot.update(scorch(state));
      const roll=state?.transit ? (state.transit.z-vanBayFor(state.district).z)*Math.cos(state.transit.yaw)/radius : 0;
      for (const wheel of wheels) wheel.rotation.z=roll;
      if (state?.cracked && !glass) {
        glass = modelFractures(model,'Sprinter_windows','FNSH · frosted cracks');
        if (glass) root.add(glass.group);
      }
      if (glass) {
        model.updateWorldMatrix(true,false);
        glass.update(state?.cracked ? state.glassHits ?? [glass.staged] : [],time,calm);
      }
      door?.(state?.doorOpen ?? 0,glass?.group,state?.glassHits);
      if (!state || !vanLit(state,time)) {
        for (const w of wisps) w.mesh.visible = false;
        return;
      }
      if (!grain) {
        grain = plumeNoise();
        for (let i=0;i<3;i++) {
          const w = plume(grain,.28*i);
          w.mesh.name = 'FNSH · festival plume';
          w.mesh.position.set(i===1 ? 0 : -1.11, i===1 ? 2.3 : .48, (i-1)*1.85);
          root.add(w.mesh);
          wisps.push(w);
        }
      }
      const age = state.fire?.age ?? time-state.litAt;
      const fade = THREE.MathUtils.smoothstep(vanLightSeconds-age,0,1.8);
      for (const w of wisps) {
        w.mesh.visible = true;
        w.strength.value = (1-(state.fire?.suppression ?? 0))*fade*(calm ? .72 : 1);
        w.time.value = calm ? .6 : age;
        w.heat.value = THREE.MathUtils.smoothstep(vanLightSeconds-age,.9,3.4);
      }
    },
    dispose() { soot.dispose(); glass?.dispose(); grain?.dispose(); }
  };
}

function insideVan(eye: THREE.Vector3, bay: ReturnType<typeof vanBayFor | typeof custodyBayFor>) {
  const {x,z,yaw,height,halfWidth,halfDepth} = bay;
  if (eye.y > height) return false;
  const dx = eye.x-x, dz = eye.z-z, c = Math.cos(yaw), sn = Math.sin(yaw);
  return Math.abs(dx*c-dz*sn) < halfWidth && Math.abs(dx*sn+dz*c) < halfDepth;
}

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

export function createSupportFleet(shadeTemplate: THREE.Mesh,careerDetail=false) {
  const group = new THREE.Group();
  group.name = 'Revolucion · parked units';
  group.visible = false;
  const displays: Display[] = [];
  const controller = new AbortController();
  let pending: Promise<void> | undefined;
  let reserves: ReturnType<typeof pyramidVans> | undefined;

  async function park(space: typeof spaces[number], loader: GLTFLoader) {
    const { signal } = controller;
    let owned: THREE.Group | undefined;
    try {
      let bytes: ArrayBuffer;
      try {
        bytes = await loadCityAssetBytes(space.url, { signal });
      } catch (error) {
        // The shared transfer has its own timeout. A long first render can
        // exhaust it even when the scene is still open. Rejoin the cache
        // once, with the same cancellation signal, before giving up.
        if (signal.aborted || (error as Error)?.name !== 'AbortError') throw error;
        bytes = await loadCityAssetBytes(space.url, { signal });
      }
      if (signal.aborted) return;
      const model = (await loader.parseAsync(bytes,'')).scene;
      const root = owned = new THREE.Group();
      root.add(model);
      if (signal.aborted) return;
      prepareVehicleMaterials(model);
      if(careerDetail&&space.name==='FNSH')finishCareerForceVehicle(model,vanBay.id);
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
      // One GLB download and one set of body textures. Clone before the
      // first door is cut so both displays own their moving pieces.
      const twin=space.name==='FNSH' ? model.clone() : undefined;
      const van = twin ? vanDisplay(root,model) : undefined;
      displays.push({root,shade,light,van});
      group.add(root);
      owned = undefined;
      if (twin) {
        const other=new THREE.Group(), shadow=shade.clone();
        other.name='FNSH · custody';
        other.visible=false;
        other.add(twin,shadow);
        displays.push({root:other,shade:shadow,van:vanDisplay(other,twin),custody:true});
        group.add(other);
      }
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

  function update({session,elapsed,duel}: Frame, calm: boolean, eye?: THREE.Vector3,
      district?: {index?:number; x:number; y:number; z:number; yaw:number; van?:VanState}) {
    const active = session?.mode === 'free' || session?.mode === 'sandbox';
    group.visible = active && !controller.signal.aborted;
    if (!group.visible) return;
    // In transit only one gathering can be inside the GLB visibility
    // radius. Move its original models together, still using a local eye.
    group.position.set(district?.x ?? 0, district?.y ?? 0, district?.z ?? 0);
    group.rotation.y = district?.yaw ?? 0;
    pending ??= load();
    const fleet = district ? district.van : duel?.van;
    // A streamed street may be visible before it has a live van state.
    const index=district?.index ?? fleet?.district;
    const pyramid=index===1 && session?.mode==='free' && session.config?.pyramidStart;
    let farMedical=true, farCustody=true;
    for (const { root,light,van,custody } of displays) {
      if (custody && session?.mode!=='free') { root.visible=false; continue; }
      const bay=custody ? custodyBayFor(index) : vanPose(fleet,index);
      const state=custody ? fleet?.custody : fleet;
      if (van) {
        root.position.set(bay.x,0,bay.z);
        root.rotation.y=bay.yaw;
      }
      const distance = eye ? eye.distanceToSquared(root.position) : 0;
      root.visible = !eye || (distance < supportRange*supportRange &&
        (van ? (state?.doorOpen ?? 0)>0 || !insideVan(eye,bay) : distance > 3.3*3.3 || eye.y > 3.3));
      if (van && distance<supportRange*supportRange) {
        if (custody) farCustody=false;
        else farMedical=false;
      }
      if (van && root.visible) van.update(state,elapsed,calm);
      if (light) light.value = calm ? .75 : elapsed*4.4;
    }
    if (pyramid && !reserves) {
      reserves=pyramidVans(shadeTemplate,careerDetail);
      group.add(reserves.group);
    }
    if (reserves) {
      reserves.group.visible=!!pyramid;
      if (pyramid) reserves.update(fleet,farMedical,farCustody);
    }
  }

  return {
    group, update, whenIdle: () => pending ?? Promise.resolve(),
    dispose() {
      controller.abort();
      group.removeFromParent();
      // Shadows borrow the shared city texture and geometry. The GLB scenes
      // and beacon decorations are owned by this layer alone.
      for (const {shade,van} of displays) {
        shade.removeFromParent();
        van?.dispose();
      }
      reserves?.dispose();
      disposeModels([group]);
      group.clear();
      displays.length = 0;
    }
  };
}
