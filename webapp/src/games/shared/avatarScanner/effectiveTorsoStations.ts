import type { TorsoReference } from './bodyReferenceFit'
import type { DensePair } from './denseReference'

/** Exactly the bounded numeric constraints consumed by fitting and persistence.
 * Pose evidence is transient: only the accepted paired stations may be saved. */
export function effectiveTorsoStations(reference:TorsoReference):DensePair[]{
 const range=reference.pose?.torsoRange
 const rows=reference.dense?.paired?.slice(0,128)??[]
 const stations=rows.filter(v=>Number.isFinite(v.at)&&v.at>.30&&v.at<.53&&
   (!range||v.at>=range[0]&&v.at<=range[1])&&
   (v.width===null||Number.isFinite(v.width)&&v.width>=.10&&v.width<=.32)&&
   (v.depth===null||Number.isFinite(v.depth)&&v.depth>=.055&&v.depth<=.30)&&
   (v.width!==null||v.depth!==null)).sort((a,b)=>a.at-b.at)
 return stations.filter((v,i)=>i===0||v.at>stations[i-1].at).map(({at,width,depth})=>({at,width,depth}))
}
