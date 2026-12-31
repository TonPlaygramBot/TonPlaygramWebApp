import type {CivicCaption} from './CivicDialogueRuntime'

export type OfficerNotice='warning'|'custody'
const warnings=[
  'Ju lutem, largohuni nga kjo zonë.',
  'Shpërndahuni me qetësi, ju lutem.',
  'Mbani distancën dhe ruani qetësinë.',
  'Kalimi këtu është përkohësisht i mbyllur.',
  'Ju lutem, ndiqni udhëzimet e efektivëve.',
  'Mos u grumbulloni këtu, ju lutem.',
  'Qëndroni të qetë. Lejoni kalimin.'
]
const custody='Personi do të shoqërohet në rajon.'

/** Text-only notices. No audio bank or spatial search is needed for a HUD caption. */
export class OfficerAnnouncements{
 private phase?:OfficerNotice
 private current?:CivicCaption
 private until=0
 private nextAt=0
 private cursor=0
 private now=0
 private disposed=false
 get caption(){return this.current}
 stop(){this.current=undefined;this.phase=undefined}
 dispose(){this.disposed=true;this.stop()}
 update(phase:OfficerNotice|null,time:number){
  if(this.disposed||!Number.isFinite(time))return
  if(time<this.now)this.stop()
  this.now=time
  if(!phase){if(this.phase)this.stop();return}
  if(phase!==this.phase){this.current=undefined;this.phase=phase;this.nextAt=time+.2}
  if(this.current&&time>=this.until)this.current=undefined
  if(time<this.nextAt)return
  this.nextAt=phase==='custody'?Infinity:time+14
  const text=phase==='custody'?custody:warnings[this.cursor++%warnings.length]
  this.current={speaker:'Efektivi',text,voiced:false}
  this.until=time+Math.max(2,text.length*.065)
 }
}
