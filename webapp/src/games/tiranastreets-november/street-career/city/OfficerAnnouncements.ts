import {loadOfficerVoiceBank,type CivicVoiceLine} from '../../../shared/characterFace/civicVoiceBank'
import type {SoundPoint,CivicDialoguePlayback} from '../../SceneSound'
import type {CivicDialogueAudioPort,CivicCaption} from './CivicDialogueRuntime'

export type OfficerNotice='warning'|'custody'
type OfficerAudio=CivicDialogueAudioPort&{playCivicDialogue:(url:string,at:SoundPoint,level?:number,megaphone?:boolean)=>CivicDialoguePlayback|null}
type CurrentAnnouncement={caption:CivicCaption;until:number;start:number;abort:AbortController;playback?:CivicDialoguePlayback}
const warnings=['line-39','line-40','line-41','line-42','line-43','line-45','line-46']
/** Read-only fictional verbal cues, never commands or gameplay decisions.
 * One announcement at a time, source from an already existing officer or
 * scripted custody state. No real recordings, tactical or weapon orders. */
export class OfficerAnnouncements{
 private lines?:Map<string,CivicVoiceLine>
 private load?:AbortController
 private failed=false
 private phase?:OfficerNotice
 private current?:CurrentAnnouncement
 private nextAt=0
 private cursor=0
 private now=0
 private disposed=false
 constructor(private readonly audio:OfficerAudio,private readonly loadBank=loadOfficerVoiceBank){}
 get caption(){return this.current?.caption}
 private prepare(){
  if(this.lines||this.load||this.failed||this.disposed)return
  const a=this.load=new AbortController()
  void this.loadBank(a.signal).then(lines=>{if(!a.signal.aborted&&!this.disposed)this.lines=new Map(lines.map(l=>[l.id,l]))})
    .catch(()=>{if(!a.signal.aborted)this.failed=true}).finally(()=>{if(this.load===a)this.load=undefined})
 }
 private clear(){this.current?.abort.abort();this.current?.playback?.stop();this.current=undefined}
 stop(){this.clear();this.phase=undefined;this.nextAt=this.now+1}
 dispose(){if(this.disposed)return;this.disposed=true;this.stop();this.load?.abort();this.lines=undefined}
 update(phase:OfficerNotice|null,position:SoundPoint|null,time:number){
  if(this.disposed||!Number.isFinite(time))return
  if(time<this.now){this.stop();this.nextAt=time}
  this.now=time
  if(!phase||!position){if(this.phase||this.current)this.stop();return}
  this.prepare()
  if(phase!==this.phase){this.clear();this.phase=phase;this.nextAt=time+.2}
  if(this.current&&(time>=this.current.until||this.current.playback?.ended))this.clear()
  if(this.current||!this.lines||time<this.nextAt)return
  const id=phase==='custody'?'line-44':warnings[this.cursor++%warnings.length],line=this.lines.get(id)
  if(!line)return
  // One procedural cue per custody transition. Warning cadence is bounded
  // and unrelated to any weapon, movement, damage, or target.
  this.nextAt=phase==='custody'?Infinity:time+14
  const current:CurrentAnnouncement=this.current={caption:{speaker:phase==='warning'?'Efektivi · megafon':'Efektivi',text:line.text,voiced:false},
    until:time+line.duration+.3,start:time,abort:new AbortController()}
  if(this.audio.civicDialogueReady)void this.audio.prepareCivicDialogue(line.audio,line.duration,line.sha256,current.abort.signal).then(ready=>{
   if(!ready||this.current!==current||current.abort.signal.aborted||this.now-current.start>.9||!this.audio.civicDialogueReady)return
   const sound=this.audio.playCivicDialogue(line.audio,position,1,phase==='warning')
   if(sound){current.playback=sound;current.caption.voiced=true;current.until=this.now+sound.duration+.2}
  }).catch(()=>{})
 }
}
