import { URBAN_ELEVATION, DELTA } from './urbanElevationData.mjs';

export { URBAN_ELEVATION };

// The offline filter stores quarter metres with signed byte 2-D differences.
// Decode once into one contiguous allocation. No loaders or runtime filtering.
const { x:x0, z:z0, nx, nz, step, first } = URBAN_ELEVATION;
function unpack() {
  const bytes = atob(DELTA);
  if (bytes.length !== nx * nz) throw new Error('Incomplete Tirana height grid');
  const heights = new Int16Array(bytes.length);
  heights[0] = first;
  for (let k = 1; k < heights.length; ++k) {
    const left = k % nx !== 0;
    const delta = bytes.charCodeAt(k) << 24 >> 24;
    heights[k] = delta + (left ? heights[k-1] : 0) + (k >= nx ? heights[k-nx] : 0)
      - (left && k >= nx ? heights[k-nx-1] : 0);
  }
  return heights;
}
const grid = unpack();

/** Filtered surface elevation in EGM2008 metres. Clamp at the outer apron. */
export function urbanElevation(x, z) {
  const u = Math.min(nx-1, Math.max(0, (x-x0)/step));
  const v = Math.min(nz-1, Math.max(0, (z-z0)/step));
  const i = Math.min(nx-2, Math.floor(u)), j = Math.min(nz-2, Math.floor(v));
  const k = j*nx+i, fx = u-i, fz = v-j;
  const north = grid[k] + fx*(grid[k+1]-grid[k]);
  const south = grid[k+nx] + fx*(grid[k+nx+1]-grid[k+nx]);
  return (north + fz*(south-north)) * .25;
}

const { latitude: lat0, longitude: lon0, metresPerDegreeLat: northScale } = URBAN_ELEVATION;
const eastScale = northScale * Math.cos(lat0 * Math.PI / 180);

/** Existing Tirana map frame, local metres east/south of the WGS84 origin. */
export function geoToStreet(latitude, longitude) {
  return { x: (longitude - lon0) * eastScale, z: (lat0 - latitude) * northScale };
}

export function streetToGeo(x, z) {
  return { latitude: lat0 - z / northScale, longitude: lon0 + x / eastScale };
}
