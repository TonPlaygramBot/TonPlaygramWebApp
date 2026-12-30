// @vitest-environment node
import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'
import {parseDialogueManifest} from './voiceManager'
const root=new URL('../../../../public/assets/character-voice/',import.meta.url)
const source=JSON.parse(readFileSync(new URL('alignment.json',root),'utf8'))
it('validates all six real PCM WAV and Piper sample timelines, with no inferred timings',()=>{
 const lines=parseDialogueManifest(source)
 expect(lines).toHaveLength(6)
 for(const line of lines){
  const wav=readFileSync(new URL(line.id+'.wav',root))
  expect(wav.toString('ascii',0,4)).toBe('RIFF')
  expect(wav.readUInt32LE(24)).toBe(22050)
  expect(wav.readUInt16LE(22)).toBe(1)
  expect(wav.readUInt16LE(34)).toBe(16)
  expect(wav.readUInt32LE(40)/2/22050).toBe(line.duration)
  expect(line.cues.at(-1)?.end).toBe(line.duration)
  expect(line.cues.some(c=>c.viseme==='PP'||c.viseme==='FF')).toBe(true)
 }
})
it('refuses external audio URL and timing tampering',()=>{
 const bad=structuredClone(source);bad.lines[0].audio='https://outside.example/voice.wav'
 expect(()=>parseDialogueManifest(bad)).toThrow()
 const bad2=structuredClone(source);bad2.lines[0].cues[1].startSample++
 expect(()=>parseDialogueManifest(bad2)).toThrow()
})
