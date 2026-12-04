import * as THREE from 'three';
import {landmarkNearDistance} from './landmarkVisibility.mjs';
import {buildNativeModel, MATERIALS} from './nativeModels.mjs';
import {pyramidRoofSign,PYRAMID_TPG_ICON,PYRAMID_TPG_RANGE} from './PyramidRoofSign';
import type {NativeLandmark} from './nativeLocations.mjs';

/** Synchronous, self-contained meshes: no download, decoder, credential or load
 * race. Each landmark is batched by material with near/far camera-selected LOD. */
export class NativeLandmarkLayer {
  readonly group = new THREE.Group();
  readonly lods: THREE.LOD[] = [];
  private disposed = false;
  private racing = false;
  private battery = false;
  private roofIcon?:THREE.Texture;
  constructor(readonly locations: readonly NativeLandmark[], showPyramidBrand=false) {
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
        const data = buildNativeModel(l.id, detail), group = new THREE.Group();
        group.name = `${l.id}:${detail}`;
        for (const part of data.meshes) {
          if (!materials.has(part.material)) materials.set(part.material,
            new THREE.MeshStandardMaterial(MATERIALS[part.material]));
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.positions, 3));
          geometry.setAttribute('normal', new THREE.Float32BufferAttribute(part.normals, 3));
          geometry.computeBoundingBox();
          geometry.computeBoundingSphere();
          const mesh = new THREE.Mesh(geometry, materials.get(part.material)!);
          mesh.name = `${l.id}:${detail}:${part.material}`;
          mesh.castShadow = detail === 'near';
          mesh.receiveShadow = true;
          group.add(mesh);
        }
        lod.addLevel(group, detail === 'near' ? 0 : landmarkNearDistance(l.id), .12);
      }
      // Tall silhouettes survive farther than small monuments. LOD updates are
      // performed by THREE.WebGLRenderer for the active game camera.
      lod.addLevel(new THREE.Group(), 2400, .08);
      if(l.id==='pyramid'&&showPyramidBrand){
        // Independent visibility keeps the same sign across near/far building geometry.
        const sign=new THREE.LOD();sign.name='Pyramid rooftop icon distance';
        const icon=new THREE.TextureLoader().load(PYRAMID_TPG_ICON,undefined,undefined,()=>{sign.visible=false;});
        icon.colorSpace=THREE.SRGBColorSpace;
        this.roofIcon=icon;
        sign.addLevel(pyramidRoofSign(icon),0);
        sign.addLevel(new THREE.Group(),PYRAMID_TPG_RANGE,.08);
        lod.add(sign);
      }
      this.group.add(lod);
      this.lods.push(lod);
    }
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
    this.roofIcon?.dispose();
    this.group.clear();
  }
}
