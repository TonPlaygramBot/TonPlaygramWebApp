import type {CivicCaption,CivicSpeaker} from './CivicDialogueRuntime'

// Caption pairs stay in the same order as the square exchanges. No clip
// metadata, network request or audio clock participates in the scene.
const exchanges=[
 [['Thirrje fiktive','Shqipëria e shqiptarëve!'],['Kor fiktiv','Drejtësi për të gjithë!']],
 [['Kor fiktiv','Policia e krimit!']],
 [['Thirrje fiktive','O roje, o roje!'],['Kor fiktiv','Belino, Belino!']],
 [['Thirrje fiktive','O pushtet, ku je?'],['Kor fiktiv','Na dëgjo, na dëgjo!']],
 [['Kor fiktiv','Turp! Duam përgjegjësi!']],
 [['Nga turma','Kujdes! A je mirë?'],['Nga turma','A të duhet ndihmë?']],
 [['Nga turma','Mos më prek!']],
 [['Nga turma','Mos më shty!']]
] as const

function nearbyGroup(speakers:readonly CivicSpeaker[],viewer:{x:number;z:number}){
 let count=0
 for(const s of speakers){
  if(s.id==='turi'||!s.root.visible)continue
  const dx=s.position.x-viewer.x,dz=s.position.z-viewer.z
  if(dx*dx+dz*dz<100&&++count===2)return true
 }
 return false
}
export class CivicChorus{
 private current?:CivicCaption
 private response?:readonly [string,string]
 private cursor=0
 private activeSite=false
 private until=0
 private nextAt=0
 private now=0
 private disposed=false
 get caption(){return this.current}
 get occupiesCaption(){return !!this.current||!!this.response}
 stop(){this.current=undefined;this.response=undefined;this.activeSite=false}
 dispose(){this.disposed=true;this.stop()}
 update(eligible:boolean,speakers:readonly CivicSpeaker[],viewer:{x:number;z:number},time:number,dialogueBusy:boolean){
  if(this.disposed||!Number.isFinite(time))return
  if(time<this.now)this.stop()
  this.now=time
  if(!eligible||!nearbyGroup(speakers,viewer)){if(this.activeSite)this.stop();return}
  if(!this.activeSite){this.activeSite=true;this.nextAt=time+4}
  if(this.current&&time>=this.until){this.current=undefined;this.nextAt=time+(this.response ? .7 : 11)}
  if(this.current||time<this.nextAt||dialogueBusy)return
  const pair=this.response?[this.response]:exchanges[this.cursor++%exchanges.length]
  this.response=pair[1]
  const [speaker,text]=pair[0]
  this.current={speaker,text,voiced:false}
  this.until=time+Math.max(1.5,text.length*.07)
 }
}
