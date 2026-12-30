import {parseDialogueManifest,type DialogueLine} from './voiceManager'
export type CivicVoiceLine=DialogueLine&{sha256:string;voiceProfile:'edon-generic-male'}
function parseBank(raw:unknown,first:number,length:number):CivicVoiceLine[]{
 const base=parseDialogueManifest(raw),lines=(raw as {lines?:unknown[]}).lines??[]
 if(base.length!==length)throw Error('Incomplete civic dialogue bank.')
 return base.map((l,i)=>{
  const meta=lines[i] as {id?:string;audioSha256?:string;voiceProfile?:string;synthetic?:boolean}
  const id='line-'+String(i+first).padStart(2,'0')
  if(l.id!==id||meta?.id!==id||meta.synthetic!==true||meta.voiceProfile!=='edon-generic-male'||
     !/^[a-f0-9]{64}$/.test(meta.audioSha256??''))throw Error('Invalid synthetic civic voice metadata.')
  return {...l,sha256:meta.audioSha256!,voiceProfile:'edon-generic-male'}
 })
}
export const parseCivicVoiceBank=(raw:unknown)=>parseBank(raw,7,12)
export const parseOfficerVoiceBank=(raw:unknown)=>parseBank(raw,39,8)
async function loadBank(file:'civic'|'officer',parse:(x:unknown)=>CivicVoiceLine[],signal?:AbortSignal){
 const response=await fetch('/assets/character-voice/'+file+'-alignment.json',{credentials:'same-origin',signal})
 if(!response.ok||Number(response.headers.get('content-length')||0)>150000)throw Error('Local civic dialogue unavailable.')
 const data=await response.text()
 if(data.length>150000)throw Error('Local civic dialogue exceeds budget.')
 return parse(JSON.parse(data))
}
export const loadCivicVoiceBank=(signal?:AbortSignal)=>loadBank('civic',parseCivicVoiceBank,signal)
export const loadOfficerVoiceBank=(signal?:AbortSignal)=>loadBank('officer',parseOfficerVoiceBank,signal)
