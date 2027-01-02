import * as T from 'three';

// Original stitching, mesh panels and pocket trims, guided by the FNSH
// handover and Shqiponja photographs in docs/tirana-uniform-markings.md
// and https://albaniandailynews.com/foto/2021/01/20210115141104_art.jpg.
// Bind-space millimetres refer to our GLBs, not real service specifications.
const SIZE = 128;

// Integrate diagonal edges over a texel instead of aliasing thin seams.
function piping(distance: number, halfWidth: number) {
  return T.MathUtils.smoothstep(Math.abs(distance), halfWidth - 2, halfWidth + 2);
}

function thread(x: number, y: number, back: boolean, armoured: boolean) {
  // A neutral gutter at each side also isolates the front and back UV islands.
  if (x > 164 || y < 1120 || y > 1538) return 190;
  const stitch = (mm: number) => mm % 10 < 6 ? 217 : 180;
  if (back && x < 120 && y >= 1382 && y < 1438) {
    // Contrast behind the actual raised letters, particularly on fluorescent cloth.
    const inset = Math.min(120 - x, y - 1382, 1438 - y);
    return inset < 4 ? 41 : inset < 7 ? 105 : armoured ? 143 : 63;
  }
  if (y < 1136 || (x > 148 && y < 1470)) {
    const seam = Math.min(y - 1120, 164 - x);
    return seam < 5 ? 121 : seam < 9 ? stitch(y < 1136 ? x : y) : 157;
  }
  if (y > 1457) {
    const seam = Math.abs(x - 133);
    return seam > 17 && seam < 22 ? 122 : seam > 13 && seam <= 17 ? stitch(y) : 174;
  }
  if (back) {
    const edge = Math.abs(x - (108 + Math.max(0, y - 1330) * .24));
    if (edge < 8) return T.MathUtils.lerp(134, stitch(y), piping(edge, 4));
    if (armoured && y < 1340 && y > 1180 && x < 108) {
      const row = (y - 1180) % 33;
      return row < 8 ? 121 : row < 12 ? 205 : (x + 18) % 36 < 4 ? 112 : 175;
    }
  } else if (y < 1430) {
    if (x < 3) return y % 9 < 5 ? 205 : 153;
    if (x < 9) return armoured ? 85 : 126;
    // Match the four raised pouch faces on ballistic nylon. The two lighter
    // jackets have slash pockets between their reflective bands instead.
    if (armoured && y >= 1180 && y <= 1310) {
      const edge = Math.min(29 - Math.abs(x - (x < 78 ? 39 : 117)), y - 1180, 1310 - y);
      if (edge < 1) return 135;
      if (edge < 5) return stitch(x + y);
      if (y > 1289) return 213;
      if (y > 1282) return 116;
      if (Math.abs(x - (x < 78 ? 39 : 117)) < 5 && Math.abs(y - 1269) < 5) return 241;
      return 182;
    }
    if (!armoured && y > 1208 && y < 1334) {
      const edge = x - (72 + (y - 1208) * .46);
      const cap = T.MathUtils.smoothstep(Math.min(y - 1208, 1334 - y), 0, 6);
      const welt = T.MathUtils.lerp(158, 190, piping(edge - 5, 8));
      const seam = T.MathUtils.lerp(stitch(y), welt, piping(edge - 15, 1.8));
      return T.MathUtils.lerp(190, T.MathUtils.lerp(112, seam, piping(edge, 3)), cap);
    }
  }
  // Recessed weave between the stitched panels. Mipmaps suppress shimmer.
  return armoured && y < 1390 && (x + y) % 8 < 4 ? 153 : 190;
}

function vestMap(armoured: boolean) {
  const pixels = new Uint8Array(SIZE * SIZE * 2 * 4);
  for (let v = 0; v < SIZE * 2; v++) {
    const y = 1100 + (v % SIZE + .5) * 450 / SIZE;
    for (let u = 0; u < SIZE; u++) {
      const x = Math.abs((u + .5) * 400 / SIZE - 200);
      const value = thread(x, y, v >= SIZE, armoured);
      const i = (v * SIZE + u) * 4;
      pixels[i] = pixels[i+1] = pixels[i+2] = value;
      pixels[i+3] = 255;
    }
  }
  const map = new T.DataTexture(pixels, SIZE, SIZE * 2);
  map.name = 'Career vest tailoring';
  map.channel = 1;
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** One small colour map per loaded template, shared by its clones and LODs.
 * The original woven normal/roughness maps still use their own UVs. */
export function prepareCareerVest(root: T.Object3D, id: string) {
  const armoured = id === 'fnsh_officer' || id === 'shqiponja_officer';
  const slot = armoured ? 'Ballistic nylon' : id === 'patrol_officer' ? 'Police blue vest'
    : id === 'traffic_officer' ? 'Traffic fluorescent vest' : null;
  if (!slot) return;
  const parts: T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
  root.traverse(mesh => {
    if (mesh instanceof T.SkinnedMesh && mesh.material instanceof T.MeshStandardMaterial &&
        mesh.material.name === slot) parts.push(mesh as typeof parts[number]);
  });
  const vest = parts.find(mesh => mesh.geometry.attributes.position?.count === (armoured ? 6024 : 488));
  if (!vest || vest.material.map || parts.some(part => part.geometry.hasAttribute('uv1'))) return;
  for (const part of parts) {
    if (part.material !== vest.material) continue;
    const g = part.geometry, p = g.attributes.position;
    const uv = new T.Uint16BufferAttribute(new Uint16Array(2 * p.count), 2, true);
    // Traffic sleeves share this material. Sample the neutral gutter there.
    if (part === vest) for (let i = 0; i < p.count; i++) {
      const u = T.MathUtils.clamp(.5 + p.getX(i) / .4, 0, 1);
      const v = (p.getY(i) - 1.1) / .9 + (p.getZ(i) < .035 ? .5 : 0);
      uv.setXY(i, u, v);
    }
    g.setAttribute('uv1', uv);
  }
  vest.material.map = vestMap(armoured);
  vest.material.color.multiplyScalar(1 / new T.Color(0xbebebe).r);
  vest.material.needsUpdate = true;
}
