import {parseDialogueManifest,type DialogueLine,type BundledVoiceProfile} from './voiceManager'
export type CivicVoiceProfile='edon-generic-male'|'arta-generic'|'arben-generic'|'dren-generic'
export type CivicVoiceLine=DialogueLine&{sha256:string;voiceProfile:CivicVoiceProfile}
const profiles:Readonly<Record<BundledVoiceProfile,CivicVoiceProfile>>=Object.freeze({edon:'edon-generic-male',arta:'arta-generic',arben:'arben-generic',dren:'dren-generic'})
function parseBank(raw:unknown,first:number,length:number,profile:BundledVoiceProfile='edon'):CivicVoiceLine[]{
 const base=parseDialogueManifest(raw,profile),lines=(raw as {lines?:unknown[]}).lines??[]
 if(base.length!==length)throw Error('Incomplete civic dialogue bank.')
 return base.map((l,i)=>{
  const meta=lines[i] as {id?:string;audioSha256?:string;voiceProfile?:string;synthetic?:boolean}
  const id='line-'+String(i+first).padStart(2,'0')
  if(l.id!==id||meta?.id!==id||meta.synthetic!==true||meta.voiceProfile!==profiles[profile]||
     !/^[a-f0-9]{64}$/.test(meta.audioSha256??''))throw Error('Invalid synthetic civic voice metadata.')
  return {...l,sha256:meta.audioSha256!,voiceProfile:profiles[profile]}
 })
}
export const parseCivicVoiceBank=(raw:unknown,profile:BundledVoiceProfile='edon')=>parseBank(raw,7,12,profile)
export const parseOfficerVoiceBank=(raw:unknown)=>parseBank(raw,39,8)
async function loadBank(file:string,parse:(x:unknown)=>CivicVoiceLine[],signal?:AbortSignal){
 const response=await fetch('/assets/character-voice/'+file,{credentials:'same-origin',signal})
 if(!response.ok||Number(response.headers.get('content-length')||0)>150000)throw Error('Local civic dialogue unavailable.')
 const data=await response.text()
 if(data.length>150000)throw Error('Local civic dialogue exceeds budget.')
 return parse(JSON.parse(data))
}
// No new bank is activated by a query string or local storage. This checked-in
// release allowlist remains empty until source rights and delivery are reviewed.
export const APPROVED_ADDITIONAL_CIVIC_VOICES:readonly Exclude<BundledVoiceProfile,'edon'>[]=Object.freeze([])
export async function loadCivicVoiceBank(signal?:AbortSignal){
 const edon=await loadBank('civic-alignment.json',parseCivicVoiceBank,signal)
 const voices=await Promise.allSettled(APPROVED_ADDITIONAL_CIVIC_VOICES.map(p=>loadBank(p+'/alignment.json',x=>parseCivicVoiceBank(x,p),signal)))
 return [...edon,...voices.flatMap(v=>v.status==='fulfilled'?v.value:[])]
}
export const loadOfficerVoiceBank=(signal?:AbortSignal)=>loadBank('officer-alignment.json',parseOfficerVoiceBank,signal)
export const civicVoiceKey=(profile:CivicVoiceProfile,lineId:string)=>profile+':'+lineId
