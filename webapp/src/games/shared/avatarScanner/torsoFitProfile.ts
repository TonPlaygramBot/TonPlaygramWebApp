import { AVATAR_BODIES } from './bodies'
import type { Group } from 'three'
import type { TorsoReference } from './bodyReferenceFit'

/** Numeric local-only torso proportions, not a scan of anatomy. No images,
 * silhouette boundaries, garment samples, pose landmarks or mesh buffers. */
export type TorsoFitProfile={
 version:1;body:string;assetSha256:string;spans:[number,number,number];
 stations:[number,number|null,number|null][];contourPoints:number
}
const asset=(id:string)=>AVATAR_BODIES.find(body=>body.id===id)
const within=(v:unknown,lo:number,hi:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi
const span=(v:unknown):v is number=>within(v,.10,.29)
const width=(v:unknown):v is number|null=>v===null||within(v,.10,.32)
const depth=(v:unknown):v is number|null=>v===null||within(v,.055,.30)
const keys=['version','body','assetSha256','spans','stations','contourPoints']

// A body ID alone is insufficient: changing the actual authored GLB invalidates
// its fitting profile. Reconstruct a plain bounded object rather than spreading
// unknown IndexedDB data, and reject a malformed profile as a whole.
export function validateTorsoFitProfile(value:unknown,body:string):TorsoFitProfile|null{
 const model=asset(body)
 if(!model||!value||typeof value!=='object'||Array.isArray(value))return null
 const raw=value as Partial<TorsoFitProfile>
 if(Object.keys(raw).some(k=>!keys.includes(k))||raw.version!==1||raw.body!==body||raw.assetSha256!==model.sha256||
   !Array.isArray(raw.spans)||raw.spans.length!==3||![0,1,2].every(i=>span(raw.spans![i]))||
   !Array.isArray(raw.stations)||raw.stations.length>128||
   !within(raw.contourPoints,0,4096)||!Number.isInteger(raw.contourPoints))return null
 const stations:TorsoFitProfile['stations']=[]
 let previous=.30
 for(const s of raw.stations){
  if(!Array.isArray(s)||s.length!==3||!within(s[0],.30,.53)||s[0]<=previous||s[0]>=.53||!width(s[1])||!depth(s[2])||(s[1]===null&&s[2]===null))return null
  previous=s[0];stations.push([s[0],s[1],s[2]])
 }
 const spans=raw.spans as TorsoFitProfile['spans']
 return {version:1,body,assetSha256:model.sha256,spans:[...spans],stations,contourPoints:raw.contourPoints}
}

export function makeTorsoFitProfile(reference:TorsoReference|null|undefined,body:string):TorsoFitProfile|null{
 const model=asset(body)
 if(!model||reference?.source!=='generated-front-back'||!Array.isArray(reference.spans)||reference.spans.length!==3||![0,1,2].every(i=>span(reference.spans[i])))return null
 const stations:TorsoFitProfile['stations']=[]
 // Only the subset actually consumed by the existing torso fitter. Retain
 // unrounded numbers so the saved fit does not compound rounding each save.
 for(const p of reference.dense?.paired?.slice(0,128)??[]){
  if(within(p.at,.30,.53)&&p.at>.30&&p.at<.53&&width(p.width)&&depth(p.depth)&&(p.width!==null||p.depth!==null))stations.push([p.at,p.width,p.depth])
 }
 const points=reference.dense?.contourPoints
 return validateTorsoFitProfile({version:1,body,assetSha256:model.sha256,spans:[...reference.spans],stations,contourPoints:within(points,0,4096)?Math.floor(points):0},body)
}
export function restoreTorsoFitReference(value:unknown,body:string):TorsoReference|null{
 const p=validateTorsoFitProfile(value,body)
 if(!p)return null
 const paired=p.stations.map(([at,width,depth])=>({at,width,depth}))
 return {source:'generated-front-back',spans:[...p.spans],dense:{views:{front:[],back:[],left:[],right:[]},paired,contourPoints:p.contourPoints,
   pairedWidths:paired.filter(s=>s.width!==null).length,pairedDepths:paired.filter(s=>s.depth!==null).length}}
}

// The solo Career loader associates a validated local profile with its private
// parsed Group. Never use Object3D.userData (GLB export copies it to extras).
const careerProfiles=new WeakMap<Group,TorsoFitProfile>()
export function rememberCareerTorsoFit(head:Group,value:unknown,body:string){
 const fit=validateTorsoFitProfile(value,body)
 if(fit)careerProfiles.set(head,fit)
 else careerProfiles.delete(head)
}
export function careerTorsoReference(head:Group,body:string){
 return restoreTorsoFitReference(careerProfiles.get(head),body)
}
