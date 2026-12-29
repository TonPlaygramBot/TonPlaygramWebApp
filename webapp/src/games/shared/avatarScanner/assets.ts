// Scanner models are immutable, bundled application assets. No photo is fetched or uploaded.
export const SCANNER_ASSETS = '/assets/avatar-scanner/'
const allowed=/^(?:mesh|short)\/(?:model\.json|group1-shard1of1\.bin)$/
export async function asset(path:string){
 if(!allowed.test(path))throw Error('Unknown scanner asset')
 const r=await fetch(SCANNER_ASSETS+path,{credentials:'same-origin'})
 if(!r.ok)throw Error('Scanner model could not load. Try again.')
 return r.blob()
}

type GraphNode = {
 name:string
 op:string
 attr?:{ T?:{type:string},transpose_a?:{b:boolean},transpose_b?:{b:boolean} }
}

// The attention mesh repeats interpolation indices with three int32 outer
// products, [N, 1] × [1, 256]. TFJS WASM only supports float32 MatMul.
// Broadcast multiplication is identical here and keeps the indices integral.
export function prepareMeshForWasm(nodes:GraphNode[]){
 for(const node of nodes){
  if(node.op!=='MatMul'||!node.name.endsWith('/interpolate/repeat/MatMul'))continue
  const attr=node.attr
  if(attr?.T?.type!=='DT_INT32'||attr.transpose_a?.b!==false||attr.transpose_b?.b!==false)continue
  node.op='Mul'
  node.attr={T:attr.T}
 }
}
