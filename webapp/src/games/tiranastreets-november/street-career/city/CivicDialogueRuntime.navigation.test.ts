// @vitest-environment node
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {expect,it,vi} from 'vitest'
import {CivicConversationSelector,CIVIC_NAMES,civicEdonAllowed,civicVoiceProfileFor} from './civicDialogueScenarios'
import {CivicDialogueRuntime,civicSpeakers,type CivicDialogueAudioPort} from './CivicDialogueRuntime'
import {OfficerAnnouncements} from './OfficerAnnouncements'
import {parseCivicVoiceBank,parseOfficerVoiceBank} from '../../../shared/characterFace/civicVoiceBank'
const bank=(kind:'civic'|'officer')=>JSON.parse(readFileSync(new URL('../../../../../public/assets/character-voice/'+kind+'-alignment.json',import.meta.url),'utf8'))
const civic=parseCivicVoiceBank(bank('civic')),officer=parseOfficerVoiceBank(bank('officer'))
function source(lines=[...civic,...officer]){
 const port={civicDialogueReady:true,prepareCivicDialogue:vi.fn(async()=>true),playCivicDialogue:vi.fn((url:string)=>{
  const line=lines.find(l=>l.audio===url)!
  return {duration:line.duration,currentTime:.2,paused:false,ended:false,stop:vi.fn()}
 })} satisfies CivicDialogueAudioPort
 return port
}
function guest(id:string,x:number,group:T.Group){
 const g=new T.Group();g.position.x=x;g.userData.civicDialogueGuestId=id;g.userData.civicDialogueReady=true
 const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());mesh.morphTargetDictionary={viseme_aa:0,mouthSmileLeft:1};mesh.morphTargetInfluences=[0,0];g.add(mesh);group.add(g)
 return g
}
const viewer={x:0,z:0}
const tick=()=>new Promise(resolve=>setTimeout(resolve,0))
it('uses 16 explicit labels, varied civic calls and care prompts, and never chooses separate distant groups',()=>{
 const selector=new CivicConversationSelector(),speakers=[{id:'venue-guest-1',group:'a',x:1,z:0},{id:'venue-guest-2',group:'a',x:2,z:0},{id:'venue-guest-3',group:'other',x:2.5,z:0}]
 const initial=selector.select(speakers,'leisure')
 expect(initial[0].text).toBe('Kujdes!');expect(initial[0].speaker).toBe('venue-guest-1');expect(initial[1].speaker).toBe('venue-guest-2')
 const sequences=Array.from({length:12},()=>selector.select(speakers,'civic').map(t=>t.text))
 expect(new Set(sequences.flat()).size).toBeGreaterThan(7)
 const allowed=new Set(civic.map(l=>l.text));expect(sequences.flat().every(text=>allowed.has(text))).toBe(true)
 expect(sequences.flat().some(text=>/kafe|Mirëmëngjes|xhiro|Kalofshi/.test(text))).toBe(false)
 expect(sequences.flat().some(text=>/Drejtësi|Zëri i qytetarëve|Paqe dhe respekt|dëgjojmë/.test(text))).toBe(true)
 expect(selector.select([{id:'venue-guest-1',group:'a',x:0,z:0},{id:'venue-guest-2',group:'b',x:1,z:0}],'civic')).toEqual([])
 expect(Object.keys(CIVIC_NAMES)).toHaveLength(17);expect(civicEdonAllowed('venue-guest-2')).toBe(false)
})
it('starts automatic paired fictional turn with exact voice only on compatible actor; next incompatible role stays caption-only; stop clears actor roles',async()=>{
 const group=new T.Group(),male=guest('venue-guest-1',1,group),female=guest('venue-guest-2',2,group)
 const audio=source(),runtime=new CivicDialogueRuntime(audio,async()=>civic)
 runtime.update('leisure',civicSpeakers([group]),viewer,0,false);await tick()
 expect(audio.playCivicDialogue).not.toHaveBeenCalled()
 runtime.update('leisure',civicSpeakers([group]),viewer,2.1,false);await tick()
 expect(runtime.caption?.speaker).toBe('Agron');expect(runtime.caption?.text).toBe('Kujdes!');expect(runtime.caption?.voiced).toBe(true)
 expect(audio.playCivicDialogue.mock.calls[0][0]).toMatch(/line-11/)
 expect(male.userData.civicDialogueRole).toBe('speaker');expect(female.userData.civicDialogueRole).toBe('listener')
 runtime.update('leisure',civicSpeakers([group]),viewer,8,false);runtime.update('leisure',civicSpeakers([group]),viewer,9,false);await tick()
 expect(runtime.caption?.speaker).toBe('Ana');expect(runtime.caption?.voiced).toBe(false)
 expect(audio.playCivicDialogue).toHaveBeenCalledTimes(1)
 group.visible=false;runtime.update(null,[],viewer,9.1,false);expect(runtime.caption).toBeUndefined()
 expect(male.userData.civicDialogueRole).toBeUndefined();expect(female.userData.civicDialogueRole).toBeUndefined();runtime.dispose()
})
it('muted, hidden, or no same-group actors never start unsolicited voice',async()=>{
 const g=new T.Group();guest('venue-guest-1',1,g);guest('venue-guest-2',2,g)
 const audio=source();audio.civicDialogueReady=false
 const runtime=new CivicDialogueRuntime(audio,async()=>civic)
 runtime.update('civic',civicSpeakers([g]),viewer,0,false);await tick()
 runtime.update('civic',civicSpeakers([g]),viewer,3,false);await tick()
 expect(runtime.caption).toBeDefined();expect(runtime.caption?.voiced).toBe(false);expect(audio.prepareCivicDialogue).not.toHaveBeenCalled()
 runtime.stop();expect(runtime.caption).toBeUndefined();runtime.dispose()
})
it('procedural officer notices use bounded cadence, megaphone warning only, and one custody line per phase',async()=>{
 const audio=source(),runtime=new OfficerAnnouncements(audio,async()=>officer),p={x:1,z:2}
 runtime.update('warning',p,0);await tick();runtime.update('warning',p,.3);await tick()
 expect(runtime.caption?.text).toBe(officer[0].text)
 expect(audio.playCivicDialogue.mock.calls[0]).toEqual([officer[0].audio,p,1,true])
 runtime.update('warning',p,5);expect(audio.playCivicDialogue).toHaveBeenCalledTimes(1)
 runtime.update('custody',p,6);runtime.update('custody',p,6.3);await tick()
 expect(runtime.caption?.text).toBe(officer[5].text)
 expect(audio.playCivicDialogue.mock.calls[1]).toEqual([officer[5].audio,p,1,false])
 runtime.update('custody',p,60);expect(audio.playCivicDialogue).toHaveBeenCalledTimes(2)
 runtime.update(null,null,61);expect(runtime.caption).toBeUndefined();runtime.dispose()
})

it('casts all 17 actors with stable profiles and does not play male audio for female roles',()=>{
 expect(new Set(Object.keys(CIVIC_NAMES).map(id=>civicVoiceProfileFor(id))).size).toBe(4)
 for(const id of ['venue-guest-2','venue-guest-4','venue-guest-5','venue-guest-7','venue-guest-16']){
  expect(civicVoiceProfileFor(id)).toBe('arta-generic');expect(civicEdonAllowed(id)).toBe(false)
 }
 expect(civicVoiceProfileFor('unknown')).toBeUndefined()
})
it('routes exact per-role bank audio without substituting another voice, including a female turn',async()=>{
 const group=new T.Group();guest('venue-guest-1',1,group);guest('venue-guest-2',2,group)
 // Synthetic structural fixture only: real offline candidates are verified separately.
 const arben=civic.map(l=>({...l,voiceProfile:'arben-generic' as const,audio:l.audio.replace('/line-','/arben/line-')}));
 const arta=civic.map(l=>({...l,voiceProfile:'arta-generic' as const,audio:l.audio.replace('/line-','/arta/line-')}));
 const lines=[...civic,...arben,...arta],audio=source(lines),runtime=new CivicDialogueRuntime(audio,async()=>lines)
 runtime.update('leisure',civicSpeakers([group]),viewer,0,false);await tick()
 runtime.update('leisure',civicSpeakers([group]),viewer,2.1,false);await tick()
 expect(runtime.caption?.voiced).toBe(true);expect(audio.playCivicDialogue.mock.calls[0][0]).toMatch(/arben\/line-11/)
 runtime.update('leisure',civicSpeakers([group]),viewer,8,false);runtime.update('leisure',civicSpeakers([group]),viewer,9,false);await tick()
 expect(runtime.caption?.speaker).toBe('Ana');expect(runtime.caption?.voiced).toBe(true)
 expect(audio.playCivicDialogue.mock.calls[1][0]).toMatch(/arta\/line-18/)
 runtime.dispose()
})
