import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Molded, two-sided game disc. Keep the previous disc's nominal rotational
 * envelope: cylinder radius, middle rim radius and flattened face dome height.
 * The actual face groove, edge crown and chamfers are now one continuous mesh.
 */
export function createMoldedTokenGeometry(slotRadius, thickness, boost = 1) {
  const r = Math.max(slotRadius * 0.94 * boost, slotRadius * 0.9 * boost + thickness * 0.1 * boost);
  const h = thickness;
  // Radial cap / shallow face crown / inset identification groove / rounded lip.
  // The slight crown and groove are mirrored on both faces, including the
  // reserve tokens that are picked up by the existing human animation.
  const bottom = [
    [0, -.535], [.40, -.531], [.65, -.520],
    [.72, -.510], [.745, -.498], [.776, -.498], [.800, -.514],
    [.845, -.528], [.892, -.535], [.925, -.529],
    [.953, -.506], [.978, -.465], [.990, -.380],
    [.997, -.24], [1, -.08]
  ];
  const profile = [...bottom, [1, .08], ...bottom.slice(0, -1).reverse().map(([x, y]) => [x, -y])];
  const geometry = new THREE.LatheGeometry(profile.map(([x,y]) => new THREE.Vector2(x*r,y*h)), 48);
  // LatheGeometry includes degenerate triangles at zero-radius end rings.
  // Keep the topology indexed and drop those two redundant sets of triangles.
  const position = geometry.getAttribute('position');
  const kept = [];
  const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3();
  const idx=geometry.index.array;
  for (let i=0;i<idx.length;i+=3) {
    a.fromBufferAttribute(position,idx[i]); b.fromBufferAttribute(position,idx[i+1]); c.fromBufferAttribute(position,idx[i+2]);
    if (b.sub(a).cross(c.sub(a)).lengthSq() > 1e-24) kept.push(idx[i],idx[i+1],idx[i+2]);
  }
  geometry.setIndex(kept);
  const normal=geometry.getAttribute('normal');
  for(let i=0;i<normal.count;i++) {
    if (Math.hypot(position.getX(i),position.getZ(i)) < 1e-9) a.set(0,Math.sign(position.getY(i)),0);
    else a.fromBufferAttribute(normal,i).normalize();
    normal.setXYZ(i,a.x,a.y,a.z);
  }
  // Neutral, linear-space vertex tint for the shallow molded groove and rim.
  // The actual player/rival color remains the original material, including its
  // existing win highlight; no texture allocations or extra material passes.
  const colors = new Float32Array(position.count*3);
  for(let i=0;i<position.count;i++) {
    const radius=Math.hypot(position.getX(i),position.getZ(i))/r;
    const face=Math.abs(position.getY(i))/h;
    const groove=face>.48 ? Math.max(0,1-Math.abs(radius-.761)/.039) : 0;
    const edge=face<.40 ? .035 : 0;
    colors.fill(1-.11*groove-edge,i*3,i*3+3);
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Keep the preexisting board outline and hole throat, bevel only inwards. */
export function createChamferedBoardFaceGeometry(shape, thickness) {
  const bevel = thickness * 0.22;
  // Offset -bevelSize means the largest section stays the input contour;
  // the front and rear planes inset the outside and widen the hole mouths.
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - bevel * 2,
    bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel,
    bevelOffset: -bevel, bevelSegments: 1, curveSegments: 42
  });
  geometry.translate(0,0,bevel);
  return geometry;
}

/** Real rounded edges within the original wood component box dimensions. */
export function createRoundedBoardFrameGeometry(width,height,depth) {
  return new RoundedBoxGeometry(width,height,depth,1,Math.min(width,height,depth)*0.085);
}

/** Both slot mouths have one material and identical geometry. Batch their
 * static, translation-only transforms without changing a single rim vertex. */
export function createBoardHoleRims(geometry, material, rows, cols, worldFromCell, mouthZ) {
  const rims = new THREE.InstancedMesh(geometry, material, rows * cols * 2);
  const transform = new THREE.Matrix4();
  let index = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const [x, y] = worldFromCell(r, c);
      rims.setMatrixAt(index++, transform.makeTranslation(x, y, mouthZ));
      rims.setMatrixAt(index++, transform.makeTranslation(x, y, -mouthZ));
    }
  }
  rims.instanceMatrix.needsUpdate = true;
  rims.computeBoundingBox();
  rims.computeBoundingSphere();
  return rims;
}
