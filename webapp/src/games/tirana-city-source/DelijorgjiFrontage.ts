import * as T from 'three';
import type {FacadeEdge} from './sourceCore.mjs';

export const DELIJORGJI_BRICK = 0xa05d47;
export const DELIJORGJI_WAY = '659792494';
const west = [-2026.58, 510.1];
const east = [-2013.15, 505.21];
const at = (p: readonly number[], q: readonly number[]) =>
  Math.hypot(p[0] - q[0], p[1] - q[1]) < .025;
type Wall = (e: FacadeEdge, color: number, u: number, y: number, w: number, h: number, d: number, offset?: number) => void;
type Add = (color: number, geometry: T.BufferGeometry) => void;

// Coordinates come from the checked-in OSM footprint, not the panoramas.
export function isDelijorgjiStreetFace(id: string | undefined, edge: FacadeEdge) {
  return id === DELIJORGJI_WAY && (
    (at(edge.a, west) && at(edge.b, east)) ||
    (at(edge.a, east) && at(edge.b, west))
  );
}

export function delijorgjiFrontage(e: FacadeEdge, height: number, trim: number, add: Add, wall: Wall) {
  const flip = at(e.a, east);
  const uFromWest = (t: number) => e.length * (flip ? 1 - t : t);
  const glazing = 0x365867, rail = 0x647270;
  const panel = new T.PlaneGeometry(e.length - .08, height - .18);
  const uv = panel.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * e.length / .56, uv.getY(i) * height / .32);
  const yaw = Math.atan2(e.nx, e.nz);
  add(DELIJORGJI_BRICK, panel.rotateY(yaw).translate(e.x + e.nx * .022, height / 2, e.z + e.nz * .022));

  // Keep the ground trim between the glazed bays and behind the existing
  // shop fronts. The reference does not establish tenant changes.
  wall(e, trim, uFromWest(.53), .31, e.length * .25, .12, .18, .09);
  // Unbranded glazing behind the separately drawn shop layer.
  for (const u of [uFromWest(.24), uFromWest(.84)]) {
    wall(e, rail, u, 1.55, 3.22, 2.88, .12, .11);
    wall(e, glazing, u, 1.35, 2.92, 2.42, .10, .19);
    wall(e, trim, u, 1.35, .075, 2.4, .09, .25);
    wall(e, rail, u, 2.94, 3.33, .14, .19, .14);
  }
  const windowU = uFromWest(.57), balconyU = uFromWest(.255);
  for (let floor = 0, y = 5; y + 1.1 < height - .24; floor++, y += 3.2) {
    wall(e, rail, windowU, y, 1.63, 1.67, .08, .055);
    wall(e, glazing, windowU, y, 1.46, 1.51, .08, .102);
    const shutter = floor === 1 || floor === 2 ? .58 : 1.27;
    wall(e, trim, windowU, y + .74 - shutter / 2, 1.45, shutter, .06, .171);
    wall(e, trim, windowU, y - .80, 1.76, .10, .19, .11);

    wall(e, glazing, balconyU, y - .09, 2.70, 2.28, .14, .075);
    wall(e, trim, balconyU, y - 1.22, 2.94, .19, .88, .45);
    wall(e, rail, balconyU, y - .50, 2.82, .06, .08, .84);
    for (let k = -2; k <= 2; k++) wall(e, rail, balconyU + k * .66, y - .82, .035, .64, .045, .84);
    // The full roof plant and cloth on upper levels are not confirmed.
    // Five visible awning rows reference the street view; none below are shops.
    if (floor < 5) {
      const awning = new T.PlaneGeometry(2.79, .92)
        .rotateX(-Math.PI / 3.1).rotateY(yaw);
      awning.translate(e.a[0] + e.ux * balconyU + e.nx * .49, y + .71,
        e.a[1] + e.uz * balconyU + e.nz * .49);
      add(trim, awning);
      wall(e, trim, balconyU, y + .451, 2.79, .10, .08, .87);
    }
  }
}

/** Small authored repeating brick tile; contains no pixels from the sources. */
export function delijorgjiBrickTexture() {
  const size = 64, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = y >> 4, xOffset = (x + (row % 2) * 16) % 32;
    const mortar = y % 16 < 2 || xOffset < 2;
    const variation = ((x * 17 + y * 23) % 13) - 6;
    const course = ((row * 14 + Math.floor((x + (row % 2) * 16) / 32) * 9) % 17) - 8;
    const i = (y * size + x) * 4;
    const base = mortar ? [147, 113, 98] : [160, 92, 68];
    for (let channel = 0; channel < 3; channel++) data[i + channel] = base[channel] + variation + (mortar ? 0 : course);
    data[i + 3] = 255;
  }
  const texture = new T.DataTexture(data, size, size, T.RGBAFormat);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
