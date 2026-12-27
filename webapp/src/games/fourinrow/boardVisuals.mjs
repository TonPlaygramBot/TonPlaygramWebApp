import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Molded, two-sided game disc. Keep the previous disc's nominal rotational
 * envelope: cylinder radius, middle rim radius and flattened face dome height.
 * The actual face groove, edge crown and chamfers are now one continuous mesh.
 */
export function createMoldedTokenGeometry(slotRadius, thickness, boost = 1, segments = 48) {
  const r = Math.max(slotRadius * 0.94 * boost, slotRadius * 0.9 * boost + thickness * 0.1 * boost);
  const h = thickness;
  // Radial cap / shallow face crown / inset identification groove / rounded lip.
  // The slight crown and groove are mirrored on both faces, including the
  // reserve tokens that are picked up by the existing human animation.
  const bottom = [
    [0, -.535], [.42, -.532], [.50, -.527],
    [.522, -.506], [.552, -.506], [.575, -.529], [.708, -.533],
    [.733, -.508], [.768, -.508], [.794, -.531],
    [.900, -.535], [.953, -.506], [.978, -.465],
    [.997, -.24], [1, -.08]
  ];
  const profile = [...bottom, [1, .08], ...bottom.slice(0, -1).reverse().map(([x, y]) => [x, -y])];
  const geometry = new THREE.LatheGeometry(profile.map(([x,y]) => new THREE.Vector2(x*r,y*h)), segments);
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
    const groove = face > .48 ? Math.max(0,1-Math.abs(radius-.537)/.033,1-Math.abs(radius-.7505)/.04) : 0;
    // Fine tooling around the circular edge stays in shading only: the
    // rotational contact envelope and all insertion dimensions are unchanged.
    const angle = Math.atan2(position.getZ(i),position.getX(i));
    const edge = face < .40 ? .035 + .018 * (.5+.5*Math.cos(angle*24)) : 0;
    colors.fill(1-.15*groove-edge,i*3,i*3+3);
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

/** Thin original monogram on the two exterior top rail faces. It cannot
 * enter the disc channel and adds no collision geometry or external asset. */
export function createFourInRowRailBrand(boardWidth, railHeight, railDepth, frontRail, backRail) {
  const canvas = document.createElement('canvas');
  canvas.width = 384; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,384,96);
  ctx.font = '700 62px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e9d9ae'; ctx.fillText('TPG',192,50);
  ctx.strokeStyle = '#bca57c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(35,50); ctx.lineTo(110,50); ctx.moveTo(274,50); ctx.lineTo(349,50); ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const height = railHeight * .63;
  const width = Math.min(boardWidth*.18,height*4);
  const geometry = new THREE.PlaneGeometry(width,height);
  const material = new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,toneMapped:false});
  const group = new THREE.Group();
  for(const [side,rail] of [[1,frontRail],[-1,backRail]]) {
    const mark = new THREE.Mesh(geometry,material);
    mark.position.copy(rail.position);
    mark.position.z += side*(railDepth/2+.00008);
    if(side===-1) mark.rotation.y = Math.PI;
    group.add(mark);
  }
  return {group,dispose(){geometry.dispose();material.dispose();texture.dispose();}};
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


/** The board is a tabletop game, not a floor-standing rack. Keep its
 * playfield and channel fixed while supporting both side posts on long
 * skids. A thin darker sole sits exactly on the authored playing surface. */
export function createGroundedBoardSupport({
  boardWidth, boardHeight, boardBottomY, tableHeight, frameThickness,
  sideWidth, frameDepth, visualScale, railMaterial, soleMaterial
}) {
  const group = new THREE.Group();
  group.name = 'grounded-four-in-row-support';
  const geometries = [];
  const add = (geometry, material, name, x, y, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    // Only the two long skids add a contact-shadow caster. The remaining
    // support receives the arena's existing shadows without extra passes.
    mesh.castShadow = name === 'stabilizer skid';
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const box = (w, h, d) => {
    const geometry = createRoundedBoardFrameGeometry(w, h, d);
    geometries.push(geometry);
    return geometry;
  };
  const sideOffset = boardWidth / 2 + sideWidth / 2;
  const soleHeight = 0.018 * visualScale;
  const railBottom = tableHeight + soleHeight;
  const bottomHeight = boardBottomY - railBottom;
  const sideTop = boardBottomY + boardHeight + frameThickness;
  // Unlike the former short feet, these extend forward and backward from
  // the channel to provide an actual stable footprint for the upright board.
  const footWidth = 0.54 * visualScale;
  const footDepth = Math.max(frameDepth * 2.5, boardHeight * 0.36);
  const footHeight = 0.065 * visualScale;
  add(box(boardWidth + sideWidth * 2, bottomHeight, frameDepth),
    railMaterial, 'bottom crossrail', 0, railBottom + bottomHeight / 2);
  const sideGeometry = box(sideWidth, sideTop - railBottom, frameDepth);
  const footGeometry = box(footWidth, footHeight, footDepth);
  const soleGeometry = box(footWidth * 0.93, soleHeight, footDepth * 0.96);
  for (const side of [-1, 1]) {
    const x = side * sideOffset;
    add(sideGeometry, railMaterial, 'side post', x, railBottom + (sideTop - railBottom) / 2);
    add(footGeometry, railMaterial, 'stabilizer skid', x, railBottom + footHeight / 2);
    add(soleGeometry, soleMaterial, 'table contact sole', x, tableHeight + soleHeight / 2);
  }
  let disposed = false;
  return {
    group,
    dispose() {
      if (disposed) return;
      disposed = true;
      geometries.forEach(geometry => geometry.dispose());
      group.removeFromParent();
    }
  };
}
