// Shared original anonymised cap material. The source footprint/height and
// all walls stay untouched; this is not a survey of any actual roof.
const simpleClasses=new Set(['city-neutral','city-apartment','city-low-rise']);
export function centralAnonymousRoofEligible(b,character) {
 const t=b?.tags||{};
 return !!b && !b.neighbourhood && !b.eastern && !b.name && !b.special && !b.part &&
   !b.sourceBuildingId && !b.reviewedCentralRelation && b.reviewedWall==null && b.reviewedElevation==null &&
   b.originalHeight==null && b.visualLevels==null && !b.roofHeight && !b.minHeight && !b.holes?.length &&
   Number.isFinite(b.h) && b.h>=5.1 && Array.isArray(b.p) && b.p.length>=3 && b.p.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)) &&
   (!b.roofShape||b.roofShape==='flat') &&
   !Object.keys(t).some(k=>k.startsWith('roof:')||k.startsWith('addr:')||
    ['name','operator','official_name','emergency','police','security','access','military','government','healthcare','amenity','historic','building:material','building:colour','building:color','building:part','construction','tourism','shop','office','brand','entrance'].includes(k)) &&
   simpleClasses.has(character?.id);
}
// The caller's known ordinary owner gate remains outside this pure geometry
// helper. No shell positions, topology, collision or window data change.
export function partitionCentralAnonymousRoof(T,source) {
 if(source.index||Object.keys(source.morphAttributes).length)return null;
 // Existing reviewed frontage markers retain their original complete shell.
 for(const name of ['bllokuFrontage','cokoFrontage','samiLanaFinish']){
  const marker=source.getAttribute(name);if(marker&&marker.array.some(v=>v!==0))return null;
 }
 const p=source.getAttribute('position'),n=source.getAttribute('normal'),u=source.getAttribute('uv');
 if(!p||!n||!u||p.count!==n.count||p.count!==u.count||p.count%3)return null;
 const attrs=Object.entries(source.attributes);
 if(attrs.some(([,a])=>a.isInterleavedBufferAttribute||a.count!==p.count))return null;
 const roof=[],shell=[];
 for(let i=0;i<p.count;i+=3) {
  const top=[i,i+1,i+2].every(j=>n.getY(j)>.999);
  (top?roof:shell).push(i,i+1,i+2);
 }
 if(!roof.length||!shell.length)return null;
 function take(indices,keys) {
  const geo=new T.BufferGeometry();
  for(const key of keys) {
   const a=source.getAttribute(key),v=new a.array.constructor(indices.length*a.itemSize);
   for(let i=0;i<indices.length;i++)for(let j=0;j<a.itemSize;j++)v[i*a.itemSize+j]=a.array[indices[i]*a.itemSize+j];
   geo.setAttribute(key,new T.BufferAttribute(v,a.itemSize,a.normalized));
  }
  return geo;
 }
 const walls=take(shell,attrs.map(([k])=>k));
 const cap=take(roof,['position','normal','uv']);
 const cp=cap.getAttribute('position'),cu=cap.getAttribute('uv');
 // Existing CC0 rough_concrete scan represents 1.2 metres, identical to
 // the retained regional anonymous flat-roof cap scale.
 for(let i=0;i<cp.count;i++)cu.setXY(i,cp.getX(i)/1.2,cp.getZ(i)/1.2);
 return {shell:walls,roof:cap};
}
