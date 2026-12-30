import * as T from 'three'
import {createFacialRig} from '../../../shared/characterFace/facialRig'
import {civicCaptionMotion} from '../../../shared/characterFace/civicCaptionMotion'
import {loadCivicVoiceBank,type CivicVoiceLine} from '../../../shared/characterFace/civicVoiceBank'
import type {CivicDialoguePlayback,SoundPoint} from '../../SceneSound'
import {CIVIC_NAMES,CivicConversationSelector,civicEdonAllowed,type CivicScenario,type CivicTurn} from './civicDialogueScenarios'

export type CivicDialogueAudioPort={
 readonly civicDialogueReady:boolean
 prepareCivicDialogue:(url:string,duration:number,sha256:string,signal:AbortSignal)=>Promise<boolean>
 playCivicDialogue:(url:string,at:SoundPoint,level?:number)=>CivicDialoguePlayback|null
}
export type CivicSpeaker={id:string;root:T.Object3D;group:string;position:T.Vector3}
export type CivicCaption={speaker:string;text:string;voiced:boolean}
const worldPosition=new T.Vector3()
/** Read only the approved neutral-visit groups. No raw simulation IDs, no
 * police/weapon/target data, no real-world participants or external prompts. */
export function civicSpeakers(groups:ReadonlyArray<T.Object3D|null|undefined>,turi?:T.Object3D):CivicSpeaker[]{
 const out:CivicSpeaker[]=[],seen=new Set<string>()
 for(const g of groups){
  if(!g?.visible)continue
  g.traverseVisible(o=>{
   const id=o.userData.civicDialogueGuestId
   if(typeof id!=='string'||!CIVIC_NAMES[id]||seen.has(id)||!o.userData.civicDialogueReady)return
   seen.add(id);out.push({id,root:o,group:o.parent?.uuid??g.uuid,position:o.getWorldPosition(new T.Vector3())})
  })
 }
 if(turi?.visible&&out.length){out.push({id:'turi',root:turi,group:'player',position:turi.getWorldPosition(new T.Vector3())})}
 return out
}
type Active={turn:CivicTurn;actor:CivicSpeaker;listener:CivicSpeaker;start:number;until:number;rig:ReturnType<typeof createFacialRig>;stop:AbortController;playback?:CivicDialoguePlayback;voiced:boolean}
const seconds=(s:string)=>Math.max(1.4,Math.min(5.2,s.length*.056))
/** Local scene conversation scheduler. It never moves or commands a player,
 * modifies gameplay or triggers an encounter. One conversation/voice at once;
 * text remains available for compatible/non-compatible rigs or muted audio. */
export class CivicDialogueRuntime{
 private selector=new CivicConversationSelector()
 private bank?:Map<string,CivicVoiceLine>
 private load?:AbortController
 private loadFailed=false
 private active?:Active
 private queue:CivicTurn[]=[]
 private nextAt=0
 private now=0
 private scene?:CivicScenario
 private disposed=false
 constructor(private readonly audio?:CivicDialogueAudioPort,private readonly loadBank=loadCivicVoiceBank){}
 private prepare(){
  if(!this.audio?.civicDialogueReady||this.bank||this.load||this.loadFailed||this.disposed)return
  const controller=this.load=new AbortController()
  void this.loadBank(controller.signal).then(lines=>{
   if(!controller.signal.aborted&&!this.disposed)this.bank=new Map(lines.map(l=>[l.id,l]))
  }).catch(()=>{if(!controller.signal.aborted)this.loadFailed=true}).finally(()=>{if(this.load===controller)this.load=undefined})
 }
 private clearActive(){
  const a=this.active;if(!a)return
  a.stop.abort();a.playback?.stop();a.rig.emotion('neutral',0);a.rig.dispose()
  delete a.actor.root.userData.civicDialogueRole;delete a.listener.root.userData.civicDialogueRole
  this.active=undefined
 }
 stop(){this.clearActive();this.queue=[];this.scene=undefined;this.nextAt=this.now+3}
 dispose(){if(this.disposed)return;this.disposed=true;this.stop();this.load?.abort();this.bank=undefined}
 get caption():CivicCaption|undefined{
  const a=this.active
  return a?{speaker:CIVIC_NAMES[a.turn.speaker],text:a.turn.text,voiced:a.voiced}:undefined
 }
 private begin(turn:CivicTurn,speakers:readonly CivicSpeaker[]){
  const actor=speakers.find(s=>s.id===turn.speaker),listener=speakers.find(s=>s.id===turn.listener)
  if(!actor||!listener||actor.position.distanceTo(listener.position)>5)return false
  const rig=createFacialRig(actor.root);rig.emotion(turn.emotion,turn.strength)
  const a:Active={turn,actor,listener,rig,start:this.now,until:this.now+seconds(turn.text),stop:new AbortController(),voiced:false}
  this.active=a;actor.root.userData.civicDialogueRole='speaker';listener.root.userData.civicDialogueRole='listener'
  // Caption-only Career still owns the approved timing, without loading or
  // playing the clip. Use the actual render scene's elapsed seconds rather than
  // inventing phonemes from text or creating a muted audio element.
  const timing=rig.capabilities.hasSpeech?civicCaptionMotion(turn.clipId,turn.text):undefined
  if(timing){
   const elapsed=()=>Math.max(0,this.now-a.start)
   const clock={duration:timing.duration,paused:false,get currentTime(){return Math.min(timing.duration,elapsed())},get ended(){return elapsed()>=timing.duration}}
   rig.speak(clock,timing.cues)
   a.until=Math.max(a.until,a.start+timing.duration+.15)
  }
  const audio=this.audio,clip=turn.clipId&&this.bank?.get(turn.clipId)
  // A text-only fallback is explicit. Do not play a different line or
  // borrow a male synthetic voice for an unapproved role.
  if(clip&&clip.text===turn.text&&civicEdonAllowed(actor.id)&&audio?.civicDialogueReady){
   void audio.prepareCivicDialogue(clip.audio,clip.duration,clip.sha256,a.stop.signal).then(ready=>{
    if(!ready||this.active!==a||a.stop.signal.aborted||this.now-a.start>.9||!audio.civicDialogueReady)return
    const pos=actor.root.getWorldPosition(worldPosition)
    const playback=audio.playCivicDialogue(clip.audio,pos,turn.level)
    if(!playback)return
    a.playback=playback;a.voiced=true;a.until=this.now+clip.duration+.15
    // Only the actual actor's named morphs respond. A static scan remains
    // static at the lips; head/listening gestures can still play.
    a.rig.speak(playback,clip.cues)
   }).catch(()=>{/* Keep the already displayed fictional subtitle. */})
  }
  return true
 }
 update(scene:CivicScenario|null,speakers:readonly CivicSpeaker[],viewer:{x:number;z:number},time:number,calmMotion:boolean){
  if(this.disposed)return
  if(!Number.isFinite(time))return
  if(time<this.now){this.stop();this.selector.reset();this.now=time;this.nextAt=time+2}
  this.now=time
  // Admit only already displayed actors within an audible scene radius.
  const audible=speakers.filter(s=>Math.hypot(s.position.x-viewer.x,s.position.z-viewer.z)<10&&s.root.visible)
  if(!scene||audible.length<2){if(this.active||this.queue.length)this.stop();return}
  if(scene!==this.scene){this.stop();this.scene=scene;this.nextAt=time+2}
  this.prepare()
  const a=this.active
  if(a){
   // Exact identity and rendered object must still belong to the same scene.
   if(!audible.some(s=>s.id===a.actor.id&&s.root===a.actor.root)||!audible.some(s=>s.id===a.listener.id&&s.root===a.listener.root)||
      a.actor.root.getWorldPosition(worldPosition).distanceTo(audible.find(s=>s.id===a.listener.id)!.position)>6||
      time>=a.until||a.playback?.ended){
    this.clearActive();this.nextAt=time+(this.queue.length ? .8 : 4.5)
   }else{
    // Reduced motion disables automatic head expression overlays; the
    // subtitle and optional sound still communicate the dialogue.
    // Clear already-owned morphs if reduced motion is enabled mid-caption;
    // the scene clock keeps progressing without leaving the jaw stuck open.
    a.rig.update(time,Math.hypot(worldPosition.x-viewer.x,worldPosition.z-viewer.z),!calmMotion)
    return
   }
  }
  if(time<this.nextAt||this.active)return
  if(!this.queue.length)this.queue=this.selector.select(audible.map(s=>({id:s.id,group:s.group,x:s.position.x,z:s.position.z})),scene)
  const turn=this.queue.shift()
  if(!turn||!this.begin(turn,audible)){this.queue=[];this.nextAt=time+3}
 }
}
