/** Metric UVs for the mapped building shells, without modifying their geometry.
 * Walls use the face tangent and elevation; roofs keep the ground-plane mapping.
 * Projecting every surface onto x/z collapses vertical walls into a single row.
 */
export function buildingSurfaceUV(x, y, z, nx, ny, nz, metresPerTile = 4) {
  if (!Number.isFinite(metresPerTile) || metresPerTile <= 0) {
    throw new RangeError('metresPerTile must be positive and finite');
  }
  if (Math.abs(ny) > .5) return [x / metresPerTile, z / metresPerTile];
  const horizontalLength = Math.hypot(nx, nz);
  if (horizontalLength < 1e-8) return [x / metresPerTile, y / metresPerTile];
  return [(-nz * x + nx * z) / horizontalLength / metresPerTile, y / metresPerTile];
}

const REPEAT = Object.freeze({
  'ali-demi':1.07, 'myslym-shyri':1.02, blloku:.96,
  'city-apartment':1.06, 'city-retail':.92, 'city-low-rise':1.10, 'city-neutral':1.0
});
/** Small material scale/phase variation only, not a claim about installed building
 * material. Offset is stable for the entire shell and identical in both games. */
export function facadeTextureVariant(buildingId,archetype){
  if(!Object.hasOwn(REPEAT,archetype))return null;
  let hash=2166136261;
  for(const c of String(buildingId))hash=Math.imul(hash^c.charCodeAt(0),16777619);
  return {scale:REPEAT[archetype],u:(hash&255)/256,v:((hash>>>8)&255)/256};
}

export function facadeTextureUV(x,y,z,nx,ny,nz,metresPerTile,variant){
  if(!variant||Math.abs(ny)>.5)return buildingSurfaceUV(x,y,z,nx,ny,nz,metresPerTile);
  const [u,v]=buildingSurfaceUV(x,y,z,nx,ny,nz,metresPerTile/variant.scale);
  return [u+variant.u,v+variant.v];
}
