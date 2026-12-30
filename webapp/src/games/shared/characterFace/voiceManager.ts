import {alignedVisemes,type VisemeCue} from './visemes'
export type DialogueLine={id:string;text:string;audio:string;duration:number;cues:VisemeCue[]}
const ASSETS='/assets/character-voice/'
const modelHash='d919777edf1c22d4cd34a34eae4f2e41fd5d3882c0d778d5c90b1832a079b912'
// Strictly local, whitelisted prerecorded assets. No external inference,
// user text upload, microphone/camera access, account changes, or autoplay.
export function parseDialogueManifest(data:unknown):DialogueLine[]{
 const d=data as {schemaVersion?:number;model?:string;sha256?:string;sampleRate?:number;lines?:unknown[]}
 if(d?.schemaVersion!==1||d.model!=='sq_AL-edon-medium'||d.sha256!==modelHash||
    d.sampleRate!==22050||!Array.isArray(d.lines)||d.lines.length>32)throw Error('Invalid local dialogue manifest.')
 const seen=new Set<string>()
 return d.lines.map(raw=>{
  const l=raw as {id:string;text:string;audio:string;durationSamples:number;alignmentSource:string;cues:{startSample:number;endSample:number;phoneme:string}[]}
  if(!l||!/^line-\d\d$/.test(l.id)||seen.has(l.id)||l.audio!==l.id+'.wav'||
     typeof l.text!=='string'||l.text.length>240||l.alignmentSource!=='piper-model'||
     !Number.isInteger(l.durationSamples)||l.durationSamples<1||l.durationSamples>22050*30||
     !Array.isArray(l.cues)||!l.cues.length||l.cues.length>1500)throw Error('Invalid local dialogue line.')
  seen.add(l.id)
  let previous=0
  const chunks=l.cues.map(c=>{
   if(c.startSample!==previous||!Number.isInteger(c.endSample)||c.endSample<=previous)throw Error('Invalid alignment interval.')
   const count=c.endSample-previous;previous=c.endSample
   return {phoneme:c.phoneme,num_samples:count}
  })
  return {id:l.id,text:l.text,audio:ASSETS+l.audio,duration:l.durationSamples/22050,
    cues:alignedVisemes(chunks,22050,l.durationSamples)}
 })
}
export async function loadLocalDialogue(signal?:AbortSignal){
 const response=await fetch(ASSETS+'alignment.json',{credentials:'same-origin',signal})
 if(!response.ok)throw Error('Local dialogue cannot load.')
 return parseDialogueManifest(await response.json())
}
export type VoiceRig={speak:(clock:HTMLAudioElement,cues:ReadonlyArray<VisemeCue>)=>void;stop:()=>void}
// A single owned audio element per preview; existing game voice-chat streams
// are never modified. User gesture starts playback. A sequence token prevents
// stale metadata/play promises restarting a previously stopped voice.
export function createVoiceManager(audio:HTMLAudioElement,rig:VoiceRig){
 let generation=0
 let pending:(()=>void)|undefined
 function stop(){
  generation++;pending?.();pending=undefined;audio.pause();rig.stop()
 }
 const ended=()=>rig.stop(),error=()=>rig.stop()
 audio.addEventListener('ended',ended);audio.addEventListener('error',error)
 return {
  async speak(line:DialogueLine,rate=1,volume=1){
   stop();const token=generation
   if(!/^\/assets\/character-voice\/line-\d\d\.wav$/.test(line.audio))throw Error('Only bundled dialogue is supported.')
   audio.preload='auto';audio.src=line.audio
   audio.playbackRate=Math.min(1.25,Math.max(.8,Number.isFinite(rate)?rate:1))
   audio.volume=Math.min(1,Math.max(0,Number.isFinite(volume)?volume:1))
   // Call play synchronously in the initiating click so Android autoplay
   // permission is not consumed by a metadata await.
   const loaded=new Promise<void>((resolve,reject)=>{
    const cleanup=()=>{audio.removeEventListener('loadedmetadata',ready);audio.removeEventListener('error',fail);if(pending===cancel)pending=undefined}
    function ready(){cleanup();resolve()}
    function fail(){cleanup();reject(Error('Dialogue audio could not load.'))}
    function cancel(){cleanup();resolve()}
    pending=cancel
    audio.addEventListener('loadedmetadata',ready);audio.addEventListener('error',fail)
    if(audio.readyState>=1)ready()
   })
   const played=audio.play()
   try{
    await Promise.all([loaded,played])
    if(token!==generation)return
    if(Math.abs(audio.duration-line.duration)>.025)throw Error('Dialogue timing does not match audio.')
    rig.speak(audio,line.cues)
   }catch(e){if(token===generation){stop();throw e}}
  },
  stop,
  dispose(){stop();audio.removeEventListener('ended',ended);audio.removeEventListener('error',error);audio.removeAttribute('src');audio.load()}
 }
}
