import type {MeshStandardMaterial} from 'three';
type Install=(material:MeshStandardMaterial)=>void;
const scopedFinishes=new WeakMap<MeshStandardMaterial,Set<Install>>();

/** A registered exterior effect must survive the staged plaster replacement.
 * Do not copy arbitrary shader callbacks: a finish must explicitly be safe
 * with the replacement's maps, UVs and the target material's lifetime. */
export function installScopedWallFinish(material:MeshStandardMaterial,apply:Install){
 const finishes=scopedFinishes.get(material)??new Set<Install>();
 if(finishes.has(apply))return;
 apply(material);
 finishes.add(apply);
 scopedFinishes.set(material,finishes);
}
export function inheritScopedWallFinish(original:MeshStandardMaterial,plaster:MeshStandardMaterial){
 for(const apply of scopedFinishes.get(original)??[])installScopedWallFinish(plaster,apply);
}
