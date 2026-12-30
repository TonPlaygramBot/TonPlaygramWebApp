// Explicitly local, owned actor preview. Does not access a mic, camera,
// account or online match. It renders only morph targets authored on the
// actual loaded actor and does not alter that actor's mesh or body rig.
import type {Mesh,Object3D} from 'three'
import {createFacialRig,type Emotion} from './facialRig'
import {createVoiceManager,type DialogueLine} from './voiceManager'

export function createActorVoicePreview(actor:Object3D,audio:HTMLAudioElement){
 const rig=createFacialRig(actor),voice=createVoiceManager(audio,rig)
 let disposed=false
 let inspected:{weights:number[];index:number;original:number}[]=[]
 const clearInspection=()=>{for(const item of inspected)item.weights[item.index]=item.original;inspected=[]}
 function stop(){
  if(disposed)return
  clearInspection();voice.stop()
  rig.emotion('neutral',0)
  rig.stop()
 }
 const finish=()=>{rig.emotion('neutral',0);rig.stop()}
 audio.addEventListener('ended',finish);audio.addEventListener('error',finish)
 const api={
  capabilities:rig.capabilities,
  async play(line:DialogueLine,emotion:Emotion,intensity:number,rate:number,volume:number){
   if(disposed)throw Error('Character preview is closed.')
   clearInspection();rig.emotion(emotion,intensity)
   await voice.speak(line,rate,volume)
  },
  express(emotion:Emotion,strength:number){
   if(disposed)return
   clearInspection();voice.stop()
   rig.emotion(emotion,strength)
  },
  inspect(name:string,strength:number){
   if(disposed||!rig.capabilities.morphs.includes(name)||!Number.isFinite(strength))return
   stop()
   const value=Math.min(1,Math.max(0,strength))
   actor.traverse(node=>{
    const mesh=node as Mesh,index=mesh.morphTargetDictionary?.[name],weights=mesh.morphTargetInfluences
    if(!mesh.isMesh||index===undefined||!weights||!Number.isInteger(index)||index<0||index>=weights.length)return
    inspected.push({weights,index,original:weights[index]});weights[index]=value
   });rig.syncOralVisibility()
  },
  stop
 }
 return {api,update(seconds:number){if(!disposed&&!inspected.length)rig.update(seconds)},dispose(){
  if(disposed)return
  stop();disposed=true;audio.removeEventListener('ended',finish);audio.removeEventListener('error',finish);voice.dispose();rig.dispose()
 }}
}
export type ActorVoicePreviewApi=ReturnType<typeof createActorVoicePreview>['api']
