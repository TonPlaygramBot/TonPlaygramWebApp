import * as THREE from 'three';
import {pyramidConcreteTile,pyramidConcreteUV,pyramidGlazing} from './PyramidConcrete';
import {clockStone,clockUVs} from './ClockFinish';
import {eyesFacadeMaterial,updateEyesFacadeSky} from './EyesFacadeFinish';
import {museumDistanceMaterial,museumFinish,museumMaterial,museumTile} from './MuseumFinish';
import {landmarkNearDistance} from './landmarkVisibility.mjs';
import {buildNativeModel, MATERIALS} from './nativeModels.mjs';
import type {NativeLandmark} from './nativeLocations.mjs';

/** Bake a continuous local-space finish once. Shared edge positions receive
 * the same grain, with patina in sheltered recesses and brighter high points. */
function sculptureFinish(p: number[], n: number[], bronze: boolean, reviewed: boolean) {
  const rgb = new Uint8Array(p.length);
  for (let i=0; i<p.length; i+=3) {
    const x=p[i], y=p[i+1], z=p[i+2];
    const grain = Math.sin(9*x+3*y+5*z)*Math.sin(7*y+17*z)+.4*Math.sin(25*x+31*y+7*z);
    const wash = Math.sin(2*x+1.3*z+3.7*y+.45*grain);
    if (bronze && reviewed) {
      // Mix weathered copper alloy in linear light. Broad oxidation and
      // shallow mottling remain visible without copying any reference pixels.
      const sheltered = .5-.5*n[i+1];
      const patina = THREE.MathUtils.smoothstep(.39+.26*wash+.09*grain+.17*sheltered,.22,.78);
      const exposure = .87+.19*(1-sheltered)+.06*grain;
      rgb[i]   = Math.round(exposure*THREE.MathUtils.lerp(44,16,patina));
      rgb[i+1] = Math.round(exposure*THREE.MathUtils.lerp(31,37,patina));
      rgb[i+2] = Math.round(exposure*THREE.MathUtils.lerp(21,31,patina));
    } else if (bronze) {
      const patina = .48+.24*wash+.13*grain-.12*n[i+1];
      const level = 1+.13*grain+.12*n[i+1];
      rgb[i]   = level*(37-21*patina);
      rgb[i+1] = level*(28+7*patina);
      rgb[i+2] = level*(20+10*patina);
    } else {
      const bed = Math.abs(y/.85-Math.round(y/.85));
      const level = .96+.075*grain+.037*wash-.16*Math.max(0,1-7*bed);
      rgb[i]   = level*188;
      rgb[i+1] = level*(168+4*wash);
      rgb[i+2] = level*(144+9*wash);
    }
  }
  return new THREE.Uint8BufferAttribute(rgb, 3, true);
}

/** Synchronous, self-contained meshes: no download, decoder, credential or load
 * race. Each landmark is batched by material with near/far camera-selected LOD. */
export class NativeLandmarkLayer {
  readonly group = new THREE.Group();
  readonly lods: THREE.LOD[] = [];
  private disposed = false;
  private racing = false;
  private battery = false;
  private pyramidGlass?:THREE.MeshStandardMaterial;
  private pyramidTile?:THREE.DataTexture;
  private clockTile?:THREE.DataTexture;
  private museumTile?:THREE.DataTexture;
  private museumDistance?:THREE.MeshStandardMaterial;
  private eyesFacade = new Map<'glass'|'slate'|'gold', THREE.MeshStandardMaterial>();
  constructor(readonly locations: readonly NativeLandmark[],
    {pyramidConcrete=false, eyesFacade=false, skanderbegFinish=false}: {pyramidConcrete?:boolean; eyesFacade?:boolean; skanderbegFinish?:boolean}={}) {
    this.group.name = 'Tirana:original-landmark-recreations';
    this.group.userData.provenance = 'Original approximate meshes; not Google Earth scans';
    const materials = new Map<string, THREE.MeshStandardMaterial>();
    for (const l of locations) {
      const lod = new THREE.LOD();
      lod.name = `Tirana:${l.id}`;
      lod.position.set(l.x, l.groundY, l.z);
      lod.rotation.y = l.yaw;
      lod.userData = {...l};
      for (const detail of ['near', 'far'] as const) {
        const reviewedStatue = l.id === 'skanderbeg' && skanderbegFinish;
        const data = buildNativeModel(l.id, detail, {skanderbegFinish:reviewedStatue}), group = new THREE.Group();
        group.name = `${l.id}:${detail}`;
        if (l.id === 'museum' && detail === 'near') this.museumDistance ??= museumDistanceMaterial(data);
        for (const part of data.meshes) {
          const bronze = part.material === 'bronze';
          const sculpture = l.id === 'skanderbeg' && (bronze || part.material === 'pale');
          const museum = l.id === 'museum';
          const shaft = l.id === 'clock' && part.material === 'stone';
          const reviewedPyramid=pyramidConcrete&&l.id==='pyramid'&&detail==='near';
          const concrete=reviewedPyramid&&part.material==='pale';
          const glass=reviewedPyramid&&part.material==='glass';
          if(glass)this.pyramidGlass??=pyramidGlazing(MATERIALS.glass);
          const key = concrete ? 'pyramid:closeConcrete' : sculpture || museum || shaft ? l.id + ':' + part.material : part.material;
          if(concrete&&!materials.has(key)){
            this.pyramidTile??=pyramidConcreteTile();
            materials.set(key,new THREE.MeshStandardMaterial({
              color:0xf2f1ea, roughness:.91, map:this.pyramidTile,bumpMap:this.pyramidTile,bumpScale:.014
            }));
          }
          if (shaft && !materials.has(key)) {
            this.clockTile ??= clockStone();
            materials.set(key, new THREE.MeshStandardMaterial({map:this.clockTile, color:0xdac3a9, roughness:.89}));
          }
          if (museum && !materials.has(key)) {
            this.museumTile ??= museumTile();
            materials.set(key,museumMaterial(part.material,this.museumTile));
          }
          if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial(sculpture
            ? {vertexColors:true, metalness:bronze ? (reviewedStatue ? .49 : .54) : .01, roughness:bronze ? (reviewedStatue ? .64 : .48) : .87}
            : MATERIALS[part.material]));
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
          geometry.setAttribute('normal', new THREE.Float32BufferAttribute(part.normals, 3));
          if(concrete)geometry.setAttribute('uv',pyramidConcreteUV(part));
          if (shaft) geometry.setAttribute('uv',clockUVs(part));
          if (museum) museumFinish(geometry,part,detail === 'far');
          if (sculpture) geometry.setAttribute('color', sculptureFinish(part.positions, part.normals, bronze, reviewedStatue));
          geometry.computeBoundingBox();
          geometry.computeBoundingSphere();
          let eyes: THREE.MeshStandardMaterial | undefined;
          const surface = part.material;
          if (eyesFacade && l.id === 'eyes' && (surface === 'glass' || surface === 'slate' || surface === 'gold')) {
            eyes = this.eyesFacade.get(surface);
            if (!eyes) {
              eyes = eyesFacadeMaterial(surface);
              this.eyesFacade.set(surface, eyes);
            }
          }
          const material = eyes ?? (glass ? this.pyramidGlass! : museum && detail === 'far' ? this.museumDistance! : materials.get(key)!);
          const mesh = new THREE.Mesh(geometry, material);
          mesh.name = `${l.id}:${detail}:${part.material}`;
          mesh.castShadow = detail === 'near';
          mesh.receiveShadow = true;
          group.add(mesh);
        }
        // The virtual mall remains a gameplay/UI destination. Its oversized
        // rooftop advertisement is not part of the real Tirana silhouette.
        lod.addLevel(group, detail === 'near' ? 0 : landmarkNearDistance(l.id), .12);
      }
      // Tall silhouettes survive farther than small monuments. LOD updates are
      // performed by THREE.WebGLRenderer for the active game camera.
      lod.addLevel(new THREE.Group(), 2400, .08);
      this.group.add(lod);
      this.lods.push(lod);
    }
  }
  // Sky reflection follows the existing atmosphere. No bright blue glazing
  // in a night street, and no extra time-of-day system.
  setPyramidSkyLight(daylight:number, cloud=0){
    if(!this.pyramidGlass)return;
    const day=THREE.MathUtils.clamp(daylight,0,1);
    this.pyramidGlass.userData.pyramidSkyGain.value=.16*Math.max(day,.04);
    this.pyramidGlass.userData.pyramidSkyWeather.value.set(THREE.MathUtils.clamp(cloud,0,1),1-day);
  }
  setEyesFacadeSkyLight(daylight: number, cloud: number) {
    for (const material of this.eyesFacade.values()) updateEyesFacadeSky(material, daylight, cloud);
  }
  setBatteryMode(enabled: boolean) {
    this.battery = enabled;
    for (const lod of this.lods) lod.levels[1].distance = landmarkNearDistance(lod.userData.id,this.racing,enabled);
  }
  setRacingVisibility(enabled: boolean) {
    this.racing = enabled;
    this.setBatteryMode(this.battery);
  }
  /** Detach before the owning scene's disposal to avoid duplicate disposal. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    const geos = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
    this.group.traverse(o => {
      if (o instanceof THREE.Mesh) {
        geos.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m);
      }
    });
    geos.forEach(g => g.dispose());
    materials.forEach(m => m.dispose());
    this.clockTile?.dispose();
    this.pyramidTile?.dispose();
    this.museumTile?.dispose();
    this.museumDistance?.map?.dispose();
    this.eyesFacade.clear();
    this.group.clear();
  }
}
