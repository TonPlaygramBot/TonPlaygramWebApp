// @vitest-environment node
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {expect,it,vi} from 'vitest'
import {CivicConversationSelector,CIVIC_NAMES,civicEdonAllowed} from './civicDialogueScenarios'
import {CivicDialogueRuntime,civicSpeakers,type CivicDialogueAudioPort} from './CivicDialogueRuntime'
import {OfficerAnnouncements} from './OfficerAnnouncements'
import {parseCivicVoiceBank,parseOfficerVoiceBank} from '../../../shared/characterFace/civicVoiceBank'
import {civicCaptionMotion} from '../../../shared/characterFace/civicCaptionMotion'
const bank=(kind:'civic'|'officer')=>JSON.parse(readFileSync(new URL('../../../../../public/assets/character-voice/'+kind+'-alignment.json',import.meta.url),'utf8'))
const civic=parseCivicVoiceBank(bank('civic')),officer=parseOfficerVoiceBank(bank('officer'))
function source(){
 const port={civicDialogueReady:true,prepareCivicDialogue:vi.fn(async()=>true),playCivicDialogue:vi.fn((url:string)=>{
  const line=[...civic,...officer].find(l=>l.audio===url)!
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
it('keeps Turi and the playable cast captioned without fetching or playing their voices in Career',async()=>{
 const runtime=new CivicDialogueRuntime()
 const group=new T.Group(),agron=guest('venue-guest-1',1,group),turi=new T.Group()
 const speakers=civicSpeakers([group],turi)
 const fetch=vi.fn()
 vi.stubGlobal('fetch',fetch)
 try{
  runtime.update('leisure',speakers,viewer,0,false);await tick()
  runtime.update('leisure',speakers,viewer,2.1,false);await tick()
  expect(runtime.caption).toEqual({speaker:'Agron',text:'Kujdes!',voiced:false})
  expect(agron.userData.civicDialogueRole).toBe('speaker')
  runtime.update('leisure',speakers,viewer,8,false)
  runtime.update('leisure',speakers,viewer,9,false);await tick()
  expect(runtime.caption).toMatchObject({speaker:'Turi',voiced:false})
  expect(turi.userData.civicDialogueRole).toBe('speaker')
  runtime.update('civic',speakers,viewer,10,true)
  runtime.update('civic',speakers,viewer,13,true);await tick()
  expect(runtime.caption?.voiced).toBe(false)
  expect(fetch).not.toHaveBeenCalled()
 }finally{
  runtime.dispose();vi.unstubAllGlobals()
 }
 expect(turi.userData.civicDialogueRole).toBeUndefined()
 expect(agron.userData.civicDialogueRole).toBeUndefined()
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
it('shows bounded police notices and one custody caption per phase without fetching audio or manifests',()=>{
 const runtime=new OfficerAnnouncements(),fetch=vi.fn()
 vi.stubGlobal('fetch',fetch)
 try{
  runtime.update('warning',0);expect(runtime.caption).toBeUndefined()
  for(const [n,index] of [0,1,2,3,4,6,7,0].entries()){
   const time=.3+n*15
   runtime.update('warning',time)
   expect(runtime.caption).toEqual({text:officer[index].text,speaker:'Efektivi',voiced:false})
   runtime.update('warning',time+5);expect(runtime.caption).toBeUndefined()
  }
  runtime.update('custody',120);runtime.update('custody',120.3)
  expect(runtime.caption).toEqual({text:officer[5].text,speaker:'Efektivi',voiced:false})
  runtime.update('custody',180);expect(runtime.caption).toBeUndefined()
  runtime.update(null,181);runtime.update('custody',182);runtime.update('custody',182.3)
  expect(runtime.caption?.text).toBe(officer[5].text)
  runtime.stop();expect(runtime.caption).toBeUndefined()
  expect(fetch).not.toHaveBeenCalled()
 }finally{runtime.dispose();vi.unstubAllGlobals()}
})

it('mirrors only exact approved clip id, text and timing, without audio fields',()=>{
 expect(civic).toHaveLength(12)
 for(const l of civic){
  const timing=civicCaptionMotion(l.id,l.text)
  expect(timing).toEqual({id:l.id,text:l.text,duration:l.duration,cues:l.cues})
  expect(timing).not.toHaveProperty('audio')
  expect(civicCaptionMotion(l.id,l.text+'!')).toBeUndefined()
 }
 expect(civicCaptionMotion('line-01',civic[0].text)).toBeUndefined()
 expect(civicCaptionMotion(undefined,civic[0].text)).toBeUndefined()
})
it('animates actual available speech morphs during the default silent Turi caption and clears on reduced motion, completion and stop',()=>{
 const group=new T.Group(),listener=new T.Group(),turi=new T.Group()
 listener.position.x=1;listener.userData.civicDialogueGuestId='venue-guest-1';listener.userData.civicDialogueReady=true;group.add(listener)
 const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
 mesh.morphTargetDictionary={jawOpen:0};mesh.morphTargetInfluences=[0];turi.add(mesh)
 const speakers=civicSpeakers([group],turi),fetch=vi.fn(),loadBank=vi.fn(async()=>civic)
 const runtime=new CivicDialogueRuntime(undefined,loadBank)
 vi.stubGlobal('fetch',fetch)
 try{
  for(const t of [0,2.1,4,4.9])runtime.update('leisure',speakers,viewer,t,false)
  expect(runtime.caption).toEqual({speaker:'Turi',text:'Pak ujë, të lutem.',voiced:false})
  runtime.update('leisure',speakers,viewer,5.1,false)
  expect(mesh.morphTargetInfluences[0]).toBeGreaterThan(.1)
  runtime.update('leisure',speakers,viewer,5.12,true)
  expect(mesh.morphTargetInfluences[0]).toBe(0)
  runtime.update('leisure',speakers,viewer,5.45,false)
  expect(mesh.morphTargetInfluences[0]).toBeGreaterThan(.2)
  runtime.update('leisure',speakers,viewer,6.85,false)
  expect(mesh.morphTargetInfluences[0]).toBe(0)
  expect(runtime.caption).toBeUndefined()
  expect(turi.userData.civicDialogueRole).toBeUndefined()
  expect(listener.userData.civicDialogueRole).toBeUndefined()
  expect(loadBank).not.toHaveBeenCalled();expect(fetch).not.toHaveBeenCalled()
  runtime.stop();expect(mesh.morphTargetInfluences[0]).toBe(0)
 }finally{runtime.dispose();vi.unstubAllGlobals()}
})
it('clears silent facial motion when the same actor leaves the scene or the clock rewinds',()=>{
 const g=new T.Group();guest('venue-guest-1',1,g)
 const turi=new T.Group(),m=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
 m.morphTargetDictionary={jawOpen:0};m.morphTargetInfluences=[0];turi.add(m)
 const r=new CivicDialogueRuntime(),s=civicSpeakers([g],turi)
 for(const t of [0,2.1,4,4.9,5.1])r.update('leisure',s,viewer,t,false)
 expect(m.morphTargetInfluences[0]).toBeGreaterThan(0)
 r.update('leisure',s.filter(a=>a.id!=='turi'),viewer,5.12,false)
 expect(m.morphTargetInfluences[0]).toBe(0)
 expect(r.caption).toBeUndefined()
 r.update('leisure',s,viewer,1,false)
 expect(m.morphTargetInfluences[0]).toBe(0)
 r.dispose()
})
