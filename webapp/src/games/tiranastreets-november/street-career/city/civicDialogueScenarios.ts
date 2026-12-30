import type {CivicVoiceProfile} from '../../../shared/characterFace/civicVoiceBank'
import type {Emotion} from '../../../shared/characterFace/facialRig'

// Fictional scene dialogue for the approved visual cast. First names are
// character labels, not quotations, real-life beliefs or recordings.
export const CIVIC_NAMES:Readonly<Record<string,string>>=Object.freeze({
 turi:'Turi','venue-guest-1':'Agron','venue-guest-2':'Ana','venue-guest-3':'Arben','venue-guest-4':'Arvina',
 'venue-guest-5':'Bora','venue-guest-6':'Edison','venue-guest-7':'Iris','venue-guest-8':'Hekuran',
 'venue-guest-9':'Baca','venue-guest-10':'Ani','venue-guest-11':'Arbër','venue-guest-12':'Moku',
 'venue-guest-13':'Llani','venue-guest-14':'Andi','venue-guest-15':'Kristin','venue-guest-16':'Artenisa'
})
// Stable fictional casting profiles, never claimed as the real people's
// voices. A missing female profile must never fall back to a male recording.
const casting:Readonly<Record<string,CivicVoiceProfile>>=Object.freeze({
 turi:'edon-generic-male',
 'venue-guest-1':'arben-generic','venue-guest-2':'arta-generic','venue-guest-3':'dren-generic',
 'venue-guest-4':'arta-generic','venue-guest-5':'arta-generic','venue-guest-6':'edon-generic-male',
 'venue-guest-7':'arta-generic','venue-guest-8':'arben-generic','venue-guest-9':'edon-generic-male',
 'venue-guest-10':'dren-generic','venue-guest-11':'arben-generic','venue-guest-12':'dren-generic',
 'venue-guest-13':'dren-generic','venue-guest-14':'edon-generic-male','venue-guest-15':'arben-generic',
 'venue-guest-16':'arta-generic'
})
export const civicVoiceProfileFor=(id:string):CivicVoiceProfile|undefined=>Object.hasOwn(casting,id)?casting[id]:undefined
export const civicEdonAllowed=(id:string)=>!!civicVoiceProfileFor(id)&&civicVoiceProfileFor(id)!=='arta-generic'
type Line={id?:string;text:string;emotion:Emotion;strength:number;level?:number}
const line=(id:number,text:string,emotion:Emotion='neutral',strength=.4,level=.9):Line=>({id:'line-'+String(id).padStart(2,'0'),text,emotion,strength,level})
const civic=[line(7,'Drejtësi dhe dinjitet për të gjithë!','shouting',.8,1),line(8,'Zëri i qytetarëve duhet dëgjuar!','shouting',.8,1),line(9,'Paqe dhe respekt!','shouting',.8,1),line(10,'Duam drejtësi!','shouting',.8,1)]
const concern=[line(11,'Kujdes!','fear',.7),line(12,'A je mirë?','stress',.5),line(13,'A të duhet gjë?'),line(14,'A të sjell pak ujë?'),line(15,'Qetësohu, jam këtu.'),line(16,'Të duhet ndihmë?')]
const replies=[line(17,'Po, jam mirë. Faleminderit!'),line(18,'Pak ujë, të lutem.','exhaustion')]
export type CivicSpeakerPosition={id:string;group:string;x:number;z:number}
export type CivicTurn={speaker:string;listener:string;clipId?:string;text:string;emotion:Emotion;strength:number;level:number}
export type CivicScenario='leisure'|'civic'
const byId=(l:Line)=>l.id??l.text
const noRepeat=(lines:readonly Line[],cursor:number,recent:readonly string[])=>{
 const available=lines.filter(l=>!recent.includes(byId(l))),pool=available.length?available:lines
 return pool[Math.abs(cursor)%pool.length]
}
export class CivicConversationSelector{
 private sequence=0
 private recent:string[]=[]
 private recentPairs:string[]=[]
 reset(){this.sequence=0;this.recent=[];this.recentPairs=[]}
 select(speakers:readonly CivicSpeakerPosition[],scene:CivicScenario):CivicTurn[]{
  const unique=[...new Map(speakers.filter(s=>!!CIVIC_NAMES[s.id]).map(s=>[s.id,s])).values()]
  const pairs:{a:CivicSpeakerPosition;b:CivicSpeakerPosition;distance:number;key:string}[]=[]
  for(let i=0;i<unique.length;i++)for(let j=i+1;j<unique.length;j++){
   const a=unique[i],b=unique[j],distance=Math.hypot(a.x-b.x,a.z-b.z)
   if(distance>5||!Number.isFinite(distance)||distance<.6)continue
   if(a.group!==b.group&&a.id!=='turi'&&b.id!=='turi')continue
   pairs.push({a,b,distance,key:[a.id,b.id].sort().join('|')})
  }
  if(!pairs.length)return []
  const candidates=pairs.filter(p=>!this.recentPairs.includes(p.key))
  const ordered=(candidates.length?candidates:pairs).sort((a,b)=>a.distance-b.distance||a.key.localeCompare(b.key))
  const pair=ordered[this.sequence%ordered.length],a=this.sequence%2?pair.b:pair.a,b=this.sequence%2?pair.a:pair.b,n=this.sequence++
  this.recentPairs.push(pair.key);if(this.recentPairs.length>4)this.recentPairs.shift()
  // Only peaceful civic calls and welfare check-ins; no unrelated conversations.
  // A chant never receives an unrelated welfare reply; checks receive a brief answer.
  const chant=scene==='civic'&&n%3!==2
  const first=noRepeat(chant?civic:concern,n,this.recent)
  const second=noRepeat(chant?civic:replies,n+1,[...this.recent,byId(first)])
  const result=[first,second].map((l,i)=>({speaker:i%2?b.id:a.id,listener:i%2?a.id:b.id,clipId:l.id,text:l.text,emotion:l.emotion,strength:l.strength,level:l.level??.9}))
  this.recent.push(...[first,second].map(byId));this.recent=this.recent.slice(-6)
  return result
 }
}
