import * as T from 'three';
import { prepareCareerVest } from './forceVestDetail';

const UNITS = new Set(['shqiponja_officer', 'fnsh_officer', 'renea_officer']);

/** Correct the service-uniform markings on the original authored meshes.
 * Run before building force LODs so the new colour attribute is shared by both
 * resolutions. Positions, indices, UVs, fabric maps and skinning stay intact.
 * See docs/tirana-uniform-markings.md for the photographed uniform variants. */
export function prepareForceUniform(root: T.Object3D, id: string, careerDetail = false) {
  if (careerDetail) prepareCareerVest(root, id);
  if (id === 'patrol_officer' || (careerDetail && id === 'traffic_officer')) {
    // The outer ends on this GLB were left on the rectangular construction
    // plane. Fold both bands back around the vest, preserving skin and UVs.
    root.traverse(mesh => {
      if (!(mesh instanceof T.SkinnedMesh) || mesh.material.name !== 'Reflective marking') return;
      const p=mesh.geometry.getAttribute('position');
      let changed=false;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        // Keep the lower band outside the blue and yellow vests at the turn of the hip.
        if(careerDetail && Math.abs(Math.abs(x)-.14)<.0001 && y>1.16 && y<1.2){
          const fitted=z>0 ? (y<1.18 ? .177 : .17) : (y<1.18 ? -.095 : -.084);
          if(Math.abs(z-fitted)>.0001){p.setZ(i,fitted);changed=true;}
        }
        if(y<1.16||y>1.38||Math.abs(Math.abs(x)-.185)>.0001||Math.abs(Math.abs(z)-.205)>.0001)continue;
        // The nearest stitched point along the same hem has the actual
        // front/back curvature. Tuck the very last edge just under the cloth.
        for(let j=0;j<p.count;j++){
          if(Math.abs(p.getX(j)-Math.sign(x)*.14)>.0001||Math.abs(p.getY(j)-y)>.0001||p.getZ(j)*z<=0)continue;
          const hem = careerDetail && y < 1.2
            ? (z > 0 ? .151 : (y < 1.18 ? -.075 : -.062))
            : p.getZ(j)-.035*Math.sign(z);
          p.setXYZ(i,Math.sign(x)*.16,y,hem);
          changed=true;break;
        }
      }
      if(changed){p.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingSphere();}
    });
    return;
  }
  if (!UNITS.has(id) || root.userData.forceUniformMarkings === 1) return;
  root.userData.forceUniformMarkings = 1;
  const materials = new Set<T.MeshStandardMaterial>();
  root.traverse(object => {
    if (!(object instanceof T.Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material])
      if (material instanceof T.MeshStandardMaterial) materials.add(material);
  });
  const navy = [...materials].find(material => material.name === 'Woven navy uniform');
  const originals = new Map([...materials].map(material => [material, material.color.clone()]));

  // Keep the authored woven normal/roughness maps: no extra texture or
  // vertex stream. Restrict this finish to the existing explicit fabric slots.
  for (const material of materials) {
    if (material.name !== 'Woven navy uniform' && material.name !== 'Shqiponjat red fabric' && material.name !== 'Ballistic nylon') continue;
    material.metalness = 0;
    // Mapped roughness remains authored. A high scalar keeps flat legacy
    // color-only cloth from looking like varnished plastic.
    if (!material.roughnessMap) material.roughness = Math.max(.82, material.roughness);
    if (material.normalMap && material.userData.tpgForceClothRelief !== 1) {
      // The material marker survives Three.js clones and prevents shared cloth
      // from receiving the same enhancement again through another root.
      // Strengthen subtle authored fabric relief without introducing texture
      // detail that is not present, or overriding an intentional zero scale.
      const relief = (value: number) => Math.sign(value) * Math.min(.75, Math.abs(value) * 4 / 3);
      material.normalScale.x = relief(material.normalScale.x);
      material.normalScale.y = relief(material.normalScale.y);
      material.userData.tpgForceClothRelief = 1;
    }
    material.needsUpdate = true;
  }

  for (const material of materials) {
    // These slots are lettering and its backing on the people only. They were
    // exported as metallic vehicle paint, which made the name strips glint.
    if (material.name === 'Pearl white paint') {
      material.metalness = 0;
      material.roughness = .9;
    } else if (material.name === 'Graphite') {
      material.metalness = 0;
      material.roughness = .88;
    }
    if (id === 'shqiponja_officer' && navy && material.name === 'Reflective marking') {
      // The pack's broad horizontal shin bands are not the narrow longitudinal
      // motorcycle panels. Use the plain-trouser red/navy service variant.
      material.color.copy(navy.color);
      material.metalness = navy.metalness;
      material.roughness = navy.roughness;
      material.normalMap = navy.normalMap;
      material.normalScale.copy(navy.normalScale);
      material.roughnessMap = navy.roughnessMap;
      material.metalnessMap = navy.metalnessMap;
    }
    material.needsUpdate = true;
  }

  if (id !== 'shqiponja_officer' || !navy) return;
  root.traverse(object => {
    if (!(object instanceof T.Mesh) || Array.isArray(object.material)) return;
    const material = object.material as T.MeshStandardMaterial;
    if (material.name !== 'Shqiponjat red fabric') return;
    const positions = object.geometry.getAttribute('position');
    if (!positions) return;
    const red = originals.get(material);
    if (!red) return;
    const colours = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      // Pack bind-pose coordinates are metres and Y-up. The red upper garment
      // starts above 1 m; only incorrectly coloured lower legs are corrected.
      const colour = positions.getY(i) < .8 ? navy.color : red;
      colour.toArray(colours, i * 3);
    }
    object.geometry.setAttribute('color', new T.BufferAttribute(colours, 3));
    material.color.setRGB(1, 1, 1);
    material.vertexColors = true;
    material.needsUpdate = true;
  });
}
