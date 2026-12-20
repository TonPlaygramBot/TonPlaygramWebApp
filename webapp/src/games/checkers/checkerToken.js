import * as THREE from 'three';

const TOKEN_SCALE = 0.92;
const FOOT = 0.103;
export const CHECKER_PIECE_SURFACE_OFFSET_MULTIPLIER = FOOT * TOKEN_SCALE;
const SILVER = new THREE.Color('#e1e8ef');
const GOLD = new THREE.Color('#ffc150');

// A single continuous, turned surface. Third column is recess shading, applied
// in linear space to the player's selected finish. Dimensions are in tiles.
function turnedSurface(profile) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)), 56
  );
  const colors = [];
  for (let i = 0; i < geometry.attributes.position.count; i++) {
    const shade = profile[i % profile.length][2] ?? 1;
    colors.push(shade, shade, shade);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function crownRelief() {
  const crown = new THREE.Shape();
  crown.moveTo(-0.122, -0.104);
  crown.lineTo(0.122, -0.104);
  crown.lineTo(0.122, -0.082);
  crown.lineTo(-0.122, -0.082);
  crown.closePath();

  const peaks = new THREE.Shape();
  peaks.moveTo(-0.118, -0.054);
  peaks.lineTo(-0.17, 0.086);
  peaks.lineTo(-0.068, 0.025);
  peaks.lineTo(0, 0.143);
  peaks.lineTo(0.068, 0.025);
  peaks.lineTo(0.17, 0.086);
  peaks.lineTo(0.118, -0.054);
  peaks.closePath();
  return new THREE.ExtrudeGeometry([crown, peaks], {
    depth: 0.038, bevelSize: 0.006, bevelThickness: 0.007, bevelSegments: 2
  }).rotateX(-Math.PI / 2);
}

// Keep only CPU templates. Each token owns its disposable WebGL buffers, as
// board pieces, animated pieces and the capture strip have different lifetimes.
let body, inlay, crown;
export function createCheckerMesh({ tile, side, king, chipSet, checkerHeadPreset }) {
  body ??= turnedSurface([
    [0, -FOOT], [0.318, -FOOT], [0.343, -0.097], [0.363, -0.075],
    [0.368, -0.056], [0.368, -0.036], [0.351, -0.02, 0.52],
    [0.351, 0.031, 0.52], [0.368, 0.047], [0.368, 0.075],
    [0.36, 0.094], [0.345, 0.106], [0.319, 0.106], [0.303, 0.116],
    [0.291, 0.154], [0.278, 0.169], [0.259, 0.174],
    [0.245, 0.164], [0.219, 0.164], [0.204, 0.153, 0.19],
    [0.193, 0.158, 0.21], [0, 0.158, 0.21]
  ]);
  inlay ??= turnedSurface([
    [0.249, 0.164], [0.248, 0.172], [0.243, 0.178],
    [0.227, 0.178], [0.22, 0.171], [0.22, 0.163]
  ]);

  const token = new THREE.Group();
  token.scale.setScalar(tile * TOKEN_SCALE);
  if (side === 'dark') token.rotation.y = Math.PI;
  function add(name, geometry, material) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry().copy(geometry), material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    token.add(mesh);
    return mesh;
  }
  add('checker', body, new THREE.MeshPhysicalMaterial({
    color: chipSet[side],
    vertexColors: true,
    roughness: Math.max(0.3, checkerHeadPreset?.roughness ?? 0.38),
    metalness: Math.min(0.14, checkerHeadPreset?.metalness ?? 0.08),
    clearcoat: 0.08,
    clearcoatRoughness: 0.42,
    specularIntensity: 0.28
  }));
  add('rim', inlay, new THREE.MeshStandardMaterial({
    color: king ? GOLD : SILVER, vertexColors: true, metalness: 0.48, roughness: 0.28
  }));
  if (king) {
    crown ??= crownRelief();
    const relief = add('crown', crown, new THREE.MeshStandardMaterial({
      color: GOLD, metalness: 0.41, roughness: 0.31
    }));
    relief.position.y = 0.161;
  }
  return token;
}

// The hand lands at 0.82 and releases by 0.90. Raise the relief out of
// the recessed face, keeping the base and pinch anchors stationary.
export function setCrowningProgress(token, moveTime) {
  const rise = THREE.MathUtils.smoothstep(moveTime, 0.82, 0.99);
  const relief = token.getObjectByName('crown');
  relief.visible = rise > 0;
  relief.scale.setScalar(rise);
  const tint = token.getObjectByName('rim').material.color;
  if (rise === 1) tint.copy(GOLD);
  else tint.lerpColors(SILVER, GOLD, rise);
}
