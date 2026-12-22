import * as T from 'three';

type Plan={shape:string;lod:number;capacity:number;alias?:string};
/** Only the two identical opaque far-fallback meshes can share a batch.
 * Near/medium profiles, materials, and LOD selection remain unchanged.
 * The existing global visible-tree cap bounds the combined far instances. */
export function treeBatchPlan(shapes:readonly string[],counts:ReadonlyMap<string,number>,maxTrees:number):Plan[]{
 const shared=shapes.includes('upright')&&shapes.includes('garden')&&
  (counts.get('upright')??0)>0&&(counts.get('garden')??0)>0;
 const plan:Plan[]=[];
 for(const shape of shapes)for(const lod of [0,1,2]){
  if(shared&&lod===2&&shape==='garden')continue;
  const alias=shared&&lod===2&&shape==='upright'?'garden':undefined;
  const count=(counts.get(shape)??0)+(alias?counts.get(alias)??0:0);
  const capacity=Math.min(count,lod===0?64:lod===1?384:maxTrees);
  if(capacity)plan.push({shape,lod,capacity,alias});
 }
 return plan;
}

/** 30 triangles per distant tree instead of hundreds of crown/branch triangles. */
export function distantTreeGeometry(shape:string){
 const column=shape==='column',umbrella=shape==='umbrella';
 // The old fixed .62 trunk ended below the .73 underside of an
 // umbrella crown. Use the lowest point of this actual mesh, including
 // the polyhedron's reduced vertical span, and bury the tip inside it.
 const leaves=new T.IcosahedronGeometry(1,0).scale(column?.2:.48,umbrella?.13:.32,column?.2:.43).translate(0,umbrella?.84:.7,0);
 leaves.computeBoundingBox();
 const top=Math.max(.62,leaves.boundingBox!.min.y+.055);
 const wood=new T.CylinderGeometry(.018,.035,top,5,1,true).translate(0,top*.5,0);
 return {wood,leaves};
}
