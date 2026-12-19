import type {MeshStandardMaterial} from 'three';
type Install=(material:MeshStandardMaterial)=>void;
const scopedFinishes=new WeakMap<MeshStandardMaterial,Install>();

/** A registered exterior effect must survive the staged plaster replacement.
 * Do not copy arbitrary shader callbacks: a finish must explicitly be safe
 * with the replacement's maps, UVs and the target material's lifetime. */
export function installScopedWallFinish(material:MeshStandardMaterial,apply:Install){
 if(scopedFinishes.has(material))return;
 apply(material);
 scopedFinishes.set(material,apply);
}
export function inheritScopedWallFinish(original:MeshStandardMaterial,plaster:MeshStandardMaterial){
 const apply=scopedFinishes.get(original);
 if(apply)installScopedWallFinish(plaster,apply);
}
