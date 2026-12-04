// South-east Tirana mapped bench variants. Position/backrest/material source:
// © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
// Artwork is original, approximate, and does not claim surveyed finish or dimensions.
// Applies to existing ParkFurniture pins only. Fall back to the current GLB elsewhere.
const SOURCE_ZONE = Object.freeze({minX:700,minZ:400,maxX:3600,maxZ:3100});
// Frozen author palette for a single vertex-coloured rough material. Where OSM
// has no colour, hue is an art choice rather than a map claim.
export const SE_BENCH_PALETTE = Object.freeze({timber:0x785b44,'painted-steel':0x4c5152,neutral:0x68645d,'dark-frame':0x404242});
export const SE_BENCH_BUDGET = Object.freeze({nearRadius:80,maxInstances:24,maxBatches:4,verticesPerTriangle:3,materialCount:1,castShadow:false});
export const SE_BENCH_STYLES = Object.freeze(['wood-backed','wood-backless','neutral-backless','metal-backed']);
export function southEastBenchStyle(place) {
 const point=place?.point, tags=place?.tags;
 if(!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite)||tags?.amenity!=='bench')return null;
 const [x,z]=point;
 if(x<SOURCE_ZONE.minX||z<SOURCE_ZONE.minZ||x>SOURCE_ZONE.maxX||z>SOURCE_ZONE.maxZ||tags.access==='private'||tags.access==='no')return null;
 if(tags.backrest==='no')return tags.material==='wood'?'wood-backless':!tags.material?'neutral-backless':null;
 if(tags.backrest!=='yes')return null;
 return tags.material==='wood'?'wood-backed':tags.material==='metal'?'metal-backed':null;
}
const box=(material,x,y,z,width,height,depth)=>Object.freeze({material,x,y,z,width,height,depth});
// Coordinates are in metres from the anchor. The two material groups may be
// batched per variant; each box has ≤12 triangles, with no shadows/driver logic.
export function southEastBenchParts(style, simplified = false) {
 if(!SE_BENCH_STYLES.includes(style))return [];
 const wood=style.startsWith('wood'),metal=style==='metal-backed',backed=style.endsWith('-backed');
 const slatsMaterial=wood?'timber':metal?'painted-steel':'neutral';
 const supportsMaterial=metal?'painted-steel':'dark-frame';
 const pieces=[];
 const W=1.72;
 // Mode switches at the renderer's budget boundary. The low mesh preserves
 // the seat silhouette and backrest with ≤48 triangles, without small slats.
 if(simplified){
  pieces.push(box(slatsMaterial,0,.461,0,W,.046,.445));
  for(const x of [-.64,.64])pieces.push(box(supportsMaterial,x,.218,0,.068,.436,.34));
  if(backed)pieces.push(box(slatsMaterial,0,.76,-.235,W,.34,.059));
  return pieces;
 }
 for(let i=0;i<5;i++)pieces.push(box(slatsMaterial,0,.461,-.181+i*.091,W,.046,.077));
 for(const x of [-.64,.64]){
  for(const z of [-.135,.135])pieces.push(box(supportsMaterial,x,.218,z,.068,.436,.072));
  pieces.push(box(supportsMaterial,x,.405,0,.095,.063,.445));
  if(backed)pieces.push(box(supportsMaterial,x,.674,-.232,.062,.474,.068));
 }
 if(backed)for(let i=0;i<4;i++)pieces.push(box(slatsMaterial,0,.605+i*.101,-.235,W,.078,.041));
 return pieces;
}

// Run this on the original, already-curated pin list. No move, no new pin.
// A renderer missing its local road/circuit guard gets no replacements.
export function southEastBenchVariant(place, isClear) {
 const key=southEastBenchStyle(place);
 if(!key||typeof isClear!=='function')return null;
 const [x,z]=place.point;
 return isClear(x,z,1.1)===true?key:null;
}
