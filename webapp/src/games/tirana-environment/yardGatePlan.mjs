// Four distinct metal profiles let the distant instanced box keep its
// cutouts without a second material, texture, vertex attribute or draw.
export const DISTANT_IRON=Object.freeze({bars:.068,lattice:.070,pickets:.059,cross:.062});

// A planted corner and a pedestrian door cannot share one side of a plot.
// Keep the garden's original four seeded draws and pass the final state on
// to its foliage generator so existing gardens stay in exactly the same place.
export function yardGatePlan(length,gate,seed) {
  const run=(length-gate)/2;
  if (!(run>=1.65 && gate>=1.4 && Number.isFinite(length) && Number.isSafeInteger(seed)))return;
  let state=Math.imul(seed^(seed>>>16),0x45d9f3b)>>>0;
  const pattern=state;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const planted=rand()>=.30;
  const span=Math.min(run-.79,1.85+rand()*1.15);
  const corner=.36+span/2+Math.min(1.05,run-.79-span)*rand();
  const left=rand()<.5;
  const garden=planted ? {origin:left ? corner : length-corner,span,state} : undefined;

  // Preserve a proper wall bay at the outer corner. Both snug and more
  // generous frontages use the original two piers of the driveway.
  const width=[.96,1.04,1.12][(pattern>>>8)%3];
  const pitch=width+.249;
  if (gate<3 || run-pitch<1.25 || pattern%5===0)return {garden};
  const side=left ? 1 : -1;
  const inner=length/2+side*(gate/2+.151);
  const center=inner+side*pitch/2;
  return {garden,wicket:{side,center,width,pitch,inner}};
}
