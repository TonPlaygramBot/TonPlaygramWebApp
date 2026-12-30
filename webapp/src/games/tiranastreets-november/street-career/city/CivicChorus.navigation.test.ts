// @vitest-environment node
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {expect,it,vi} from 'vitest'
import {CivicChorus,parseCivicChorusBank} from './CivicChorus'
import type {CivicSpeaker} from './CivicDialogueRuntime'
const assets=new URL('../../../../../public/assets/character-voice/',import.meta.url)
const raw=()=>JSON.parse(readFileSync(new URL('chorus-alignment.json',assets),'utf8'))
const clips=parseCivicChorusBank(raw())
const guests:CivicSpeaker[]=[{id:'venue-guest-1',root:new T.Group(),group:'a',position:new T.Vector3(-1,0,0)},{id:'venue-guest-2',root:new T.Group(),group:'a',position:new T.Vector3(1,0,0)}]
const tick=()=>new Promise(r=>setTimeout(r,0))
function audioPort(){
 const stop=vi.fn()
 const audio={civicDialogueReady:true,prepareCivicDialogue:vi.fn(async()=>true),playCivicDialogue:vi.fn((url:string)=>({duration:clips.find(x=>x.audio===url)!.duration,currentTime:0,paused:false,ended:false,stop}))}
 return {audio,stop}
}
it('validates all 12 actual original phrases, WAVs, hashes and PCM duration, with five takes in each mixed chorus',()=>{
 expect(clips).toHaveLength(12)
 for(const c of clips){
  const wav=readFileSync(new URL(c.id+'.wav',assets));expect(wav.toString('ascii',0,4)).toBe('RIFF')
  expect(wav.readUInt16LE(22)).toBe(1);expect(wav.readUInt32LE(24)).toBe(22050);expect(wav.readUInt32LE(40)/2/22050).toBe(c.duration)
  expect(createHash('sha256').update(wav).digest('hex')).toBe(c.sha256)
 }
 expect(raw().lines.filter((l:any)=>l.kind==='chorus').every((l:any)=>l.takes===5)).toBe(true)
 const bad=raw();bad.lines[0].text='changed';expect(()=>parseCivicChorusBank(bad)).toThrow()
})
it('plays a single local call then a timed group-response recording without claiming a named speaker',async()=>{
 const {audio,stop}=audioPort(),c=new CivicChorus(audio,async()=>clips)
 c.update(true,guests,{x:0,z:0},0,false);await tick()
 c.update(true,guests,{x:0,z:0},4,true);expect(audio.playCivicDialogue).not.toHaveBeenCalled()
 c.update(true,guests,{x:0,z:0},4.1,false);await tick()
 expect(c.caption?.speaker).toBe('Thirrje fiktive');expect(c.caption?.voiced).toBe(true);expect(c.occupiesAudio).toBe(true)
 expect(audio.playCivicDialogue.mock.calls[0][0]).toContain('line-19')
 c.update(true,guests,{x:0,z:0},6,false);expect(c.occupiesAudio).toBe(true)
 c.update(true,guests,{x:0,z:0},7,false);await tick()
 expect(c.caption?.speaker).toBe('Kor fiktiv');expect(audio.playCivicDialogue.mock.calls[1][0]).toContain('line-20')
 c.update(false,guests,{x:0,z:0},7.1,false);expect(c.caption).toBeUndefined();expect(c.occupiesAudio).toBe(false);expect(stop).toHaveBeenCalledTimes(2)
 c.dispose()
})
it('suppresses chorus for an absent, single, or hidden group and supports muted captions',async()=>{
 const {audio}=audioPort(),c=new CivicChorus(audio,async()=>clips)
 c.update(true,[guests[0]],{x:0,z:0},0,false);c.update(true,[guests[0]],{x:0,z:0},20,false);expect(c.caption).toBeUndefined()
 c.update(false,guests,{x:0,z:0},21,false);expect(c.caption).toBeUndefined()
 audio.civicDialogueReady=false
 c.update(true,guests,{x:0,z:0},22,false);await tick();c.update(true,guests,{x:0,z:0},26.1,false)
 expect(c.caption?.voiced).toBe(false);expect(audio.playCivicDialogue).not.toHaveBeenCalled()
 c.dispose()
})
