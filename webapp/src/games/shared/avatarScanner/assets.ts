// Scanner models are immutable, bundled application assets. No photo is fetched or uploaded.
export const SCANNER_ASSETS = '/assets/avatar-scanner/'
const allowed=/^(?:mesh|short)\/(?:model\.json|group1-shard1of1\.bin)$/
export async function asset(path:string){
 if(!allowed.test(path))throw Error('Unknown scanner asset')
 const r=await fetch(SCANNER_ASSETS+path,{credentials:'same-origin'})
 if(!r.ok)throw Error('Scanner model could not load. Try again.')
 return r.blob()
}
