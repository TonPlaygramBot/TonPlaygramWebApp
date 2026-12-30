import type {CivicCaption,CivicDialogueAudioPort,CivicSpeaker} from './CivicDialogueRuntime'
import type {CivicDialoguePlayback,SoundPoint} from '../../SceneSound'
type CueKind='call'|'chorus'|'reaction'
type ChorusCue={id:string;text:string;kind:CueKind;audio:string;duration:number;sha256:string}
const modelHash='d919777edf1c22d4cd34a34eae4f2e41fd5d3882c0d778d5c90b1832a079b912'
const entries=[
 ['Shqipëria e shqiptarëve!','call'],['Drejtësi për të gjithë!','chorus'],
 ['Policia e krimit!','chorus'],['O roje, o roje!','call'],
 ['Belino, Belino!','chorus'],['O pushtet, ku je?','call'],
 ['Na dëgjo, na dëgjo!','chorus'],['Mos më prek!','reaction'],
 ['Mos më shty!','reaction'],['Turp! Duam përgjegjësi!','chorus'],
 ['Kujdes! A je mirë?','reaction'],['A të duhet ndihmë?','reaction']
] as const
export function parseCivicChorusBank(value:unknown):ChorusCue[]{
 const d=value as {schemaVersion:number;model:string;sha256:string;sampleRate:number;lines:unknown[]}
 if(!d||d.schemaVersion!==1||d.model!=='sq_AL-edon-medium'||d.sha256!==modelHash||d.sampleRate!==22050||!Array.isArray(d.lines)||d.lines.length!==entries.length)throw Error('Invalid fictional chorus bank.')
 return d.lines.map((raw,i)=>{
  const l=raw as {id:string;text:string;kind:CueKind;audio:string;durationSamples:number;audioSha256:string;takes:number;synthetic:boolean},id='line-'+String(i+19)
  if(!l||l.id!==id||l.text!==entries[i][0]||l.kind!==entries[i][1]||l.audio!==id+'.wav'||!Number.isInteger(l.durationSamples)||l.durationSamples<=0||l.durationSamples>22050*8||l.synthetic!==true||l.takes!==(l.kind==='chorus'?5:1)||!/^[a-f0-9]{64}$/.test(l.audioSha256))throw Error('Invalid fictional chorus line.')
  return {id,text:l.text,kind:l.kind,audio:'/assets/character-voice/'+l.audio,duration:l.durationSamples/22050,sha256:l.audioSha256}
 })
}
async function load(signal:AbortSignal){
 const r=await fetch('/assets/character-voice/chorus-alignment.json',{credentials:'same-origin',signal})
 if(!r.ok||Number(r.headers.get('content-length')||0)>20000)throw Error('Missing local chorus')
 const s=await r.text();if(s.length>20000)throw Error('Oversized local chorus');return parseCivicChorusBank(JSON.parse(s))
}
// Deliberately staged local soundscape, not a real-person voice recording,
// escalation trigger, tactical cue, or action by a named character. A chorus
// clip consists of five separately synthesized takes of ONE generic voice.
const exchanges=[['line-19','line-20'],['line-21'],['line-22','line-23'],['line-24','line-25'],['line-28'],['line-29','line-30'],['line-26'],['line-27']] as const
type Current={caption:CivicCaption;until:number;start:number;abort:AbortController;playback?:CivicDialoguePlayback}
export class CivicChorus{
 private bank?:Map<string,ChorusCue>
 private loading?:AbortController
 private failed=false
 private active?:Current
 private pending:string[]=[]
 private cursor=0
 private activeSite=false
 private nextAt=0
 private now=0
 private disposed=false
 constructor(private readonly audio:CivicDialogueAudioPort,private readonly loadBank=load){}
 get caption(){return this.active?.caption}
 get occupiesAudio(){return !!this.active||this.pending.length>0}
 private clear(){this.active?.abort.abort();this.active?.playback?.stop();this.active=undefined}
 stop(){this.clear();this.pending=[];this.activeSite=false;this.nextAt=this.now+3}
 dispose(){if(this.disposed)return;this.disposed=true;this.stop();this.loading?.abort();this.bank=undefined}
 private prepare(){if(this.bank||this.loading||this.failed||this.disposed)return
  const a=this.loading=new AbortController();void this.loadBank(a.signal).then(b=>{if(!this.disposed&&!a.signal.aborted)this.bank=new Map(b.map(l=>[l.id,l]))}).catch(()=>{if(!a.signal.aborted)this.failed=true}).finally(()=>{if(this.loading===a)this.loading=undefined})
 }
 update(eligible:boolean,speakers:readonly CivicSpeaker[],viewer:{x:number;z:number},time:number,dialogueBusy:boolean){
  if(this.disposed||!Number.isFinite(time))return
  if(time<this.now)this.stop()
  this.now=time
  // Ambient presentation tracks the visible peaceful venue, never the
  // active protest, offence, custody or police simulation.
  const guests=speakers.filter(s=>s.id!=='turi'&&s.root.visible&&Math.hypot(s.position.x-viewer.x,s.position.z-viewer.z)<10)
  const group=guests.length>=2?guests:undefined; // caller passes a single square venue
  if(!eligible||!group){if(this.activeSite||this.active)this.stop();return}
  if(!this.activeSite){this.activeSite=true;this.nextAt=time+4}
  this.prepare()
  if(this.active&&(time>=this.active.until||this.active.playback?.ended)){this.clear();this.nextAt=time+(this.pending.length?.7:11)}
  if(this.active||!this.bank||time<this.nextAt||dialogueBusy)return
  if(!this.pending.length)this.pending=[...exchanges[this.cursor++%exchanges.length]]
  const line=this.bank.get(this.pending.shift()!)
  if(!line){this.pending=[];this.nextAt=time+11;return}
  const at:SoundPoint={x:group.reduce((n,g)=>n+g.position.x,0)/group.length,z:group.reduce((n,g)=>n+g.position.z,0)/group.length}
  const current:Current=this.active={caption:{speaker:line.kind==='chorus'?'Kor fiktiv':line.kind==='call'?'Thirrje fiktive':'Zë nga turma',text:line.text,voiced:false},until:time+line.duration+.2,start:time,abort:new AbortController()}
  if(this.audio.civicDialogueReady)void this.audio.prepareCivicDialogue(line.audio,line.duration,line.sha256,current.abort.signal).then(ready=>{
   if(!ready||this.active!==current||current.abort.signal.aborted||this.now-current.start>.9||!this.audio.civicDialogueReady)return
   const playing=this.audio.playCivicDialogue(line.audio,at,line.kind==='reaction'?.8:1)
   if(playing){current.playback=playing;current.caption.voiced=true;current.until=this.now+playing.duration+.15}
  }).catch(()=>{})
 }
}
