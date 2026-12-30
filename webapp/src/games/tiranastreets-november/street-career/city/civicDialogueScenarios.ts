import type {Emotion} from '../../../shared/characterFace/facialRig'

// Fictional scene dialogue for the approved visual cast. First names are
// character labels, not quotations, real-life beliefs or recordings.
export const CIVIC_NAMES:Readonly<Record<string,string>>=Object.freeze({
 turi:'Turi','venue-guest-1':'Agron','venue-guest-2':'Ana','venue-guest-3':'Arben','venue-guest-4':'Arvina',
 'venue-guest-5':'Bora','venue-guest-6':'Edison','venue-guest-7':'Iris','venue-guest-8':'Hekuran',
 'venue-guest-9':'Baca','venue-guest-10':'Ani','venue-guest-11':'Arbër','venue-guest-12':'Moku',
 'venue-guest-13':'Llani','venue-guest-14':'Andi','venue-guest-15':'Kristin','venue-guest-16':'Artenisa'
})
// Edon is a single generic male synthetic voice, not any character's voice.
// Explicit casting choices only. Other actors retain subtitles until a
// compatible licensed profile is available.
const edonRoles=new Set(['turi','venue-guest-1','venue-guest-3','venue-guest-6','venue-guest-8','venue-guest-9','venue-guest-10','venue-guest-11','venue-guest-12','venue-guest-13','venue-guest-14','venue-guest-15'])
export const civicEdonAllowed=(id:string)=>edonRoles.has(id)
type Line={id?:string;text:string;emotion:Emotion;strength:number;level?:number}
const line=(id:number,text:string,emotion:Emotion='neutral',strength=.4,level=.9):Line=>({id:'line-'+String(id).padStart(2,'0'),text,emotion,strength,level})
const address:Readonly<Record<string,Line>>={
 turi:line(7,'Mirëmëngjes, Turi! Sa mirë që të shoh.','happiness'),
 'venue-guest-2':line(8,'Përshëndetje, Ana! Si po të shkon dita?','happiness'),
 'venue-guest-4':line(9,'Hej, Arvina! A ke një minutë?'),
 'venue-guest-15':line(10,'Kristin, gëzohem që u pamë!','happiness'),
 'venue-guest-16':line(11,'Artenisa, a bëjmë një xhiro nga sheshi?'),
 'venue-guest-5':line(13,'Bora, hajde të ecim pak bashkë.'),
 'venue-guest-7':line(15,'Iris, a do një kafe apo një çaj?'),
 'venue-guest-3':line(16,'Arben, a ulemi diku për të biseduar?'),
 'venue-guest-1':line(19,'Agron, si mendon ta mbajmë sheshin të pastër?'),
 'venue-guest-6':line(22,'Edison, a i japim një dorë për pastrimin?'),
 'venue-guest-11':line(35,'Arbër, si je sot?'),
 'venue-guest-12':line(36,'Moku, hajde të ulemi pak.'),
 'venue-guest-13':line(37,'Llani, a e pe sheshin?'),
 'venue-guest-14':line(38,'Andi, të takohemi me miqtë.')
}
const casual=[line(12,'Shiko sa bukur duket qyteti sot!','happiness'),line(14,'Uau, paska ndryshuar kjo rrugë!','surprise'),line(17,'Sa mirë, këtu qenka qetësi!','happiness'),line(29,'Oh, sa shpejt kaloi koha!','surprise')]
const replies=[line(18,'Po, patjetër. Të dëgjoj me kënaqësi.','happiness'),line(21,'Sa bukur kur njerëzit ndihmojnë njëri-tjetrin!','happiness'),line(26,'U lehtësova shumë. Faleminderit!','happiness'),line(30,'Kalofshi bukur! Mirupafshim.','happiness')]
const civic=[line(20,"Le t'i dëgjojmë të gjithë me respekt.",'neutral'),line(31,'Drejtësi dhe dinjitet për të gjithë!','shouting',.5,1),line(32,'Zëri i qytetarëve duhet dëgjuar!','shouting',.5,1),line(33,'Paqe dhe respekt!','shouting',.45,1),line(34,'Të flasim, të dëgjojmë njëri-tjetrin!','neutral')]
const concern=[line(23,'O, çfarë ndodhi? Je mirë?','surprise'),line(24,'Mos u shqetëso, merr pak kohë.','neutral'),line(25,'A të sjell pak ujë?','neutral')]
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
  // Most encounters begin by name; peaceful civic phrases and ordinary
  // observations are interleaved instead of repeating one chant.
  const addressed=address[b.id]??{text:'Përshëndetje, '+CIVIC_NAMES[b.id]+'! Si je sot?',emotion:'happiness' as const,strength:.4}
  const first=scene==='civic'&&n%3===1?noRepeat(civic,n,this.recent):n%4===2?noRepeat(casual,n,this.recent):!this.recent.includes(byId(addressed))?addressed:noRepeat(casual,n,this.recent)
  const second=noRepeat(n%7===5?concern:replies,n,this.recent)
  const third=n%5===3?noRepeat(scene==='civic'?civic:casual,n+1,[...this.recent,byId(first),byId(second)]):null
  const result=[first,second,...(third?[third]:[])].map((l,i)=>({speaker:i%2?b.id:a.id,listener:i%2?a.id:b.id,clipId:l.id,text:l.text,emotion:l.emotion,strength:l.strength,level:l.level??.9}))
  this.recent.push(...[first,second,...(third?[third]:[])].map(byId));this.recent=this.recent.slice(-6)
  return result
 }
}
