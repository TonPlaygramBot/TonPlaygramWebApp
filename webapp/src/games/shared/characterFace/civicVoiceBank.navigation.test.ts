// @vitest-environment node
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {expect,it} from 'vitest'
import {parseCivicVoiceBank,parseOfficerVoiceBank,APPROVED_ADDITIONAL_CIVIC_VOICES} from './civicVoiceBank'
import {alignedVisemes} from './visemes'
const root=new URL('../../../../public/assets/character-voice/',import.meta.url)
const raw=(name:string)=>JSON.parse(readFileSync(new URL(name+'-alignment.json',root),'utf8'))
it('validates all twenty actual local PCM dialogue files and exact Piper timing / integrity',()=>{
 const bank=[...parseCivicVoiceBank(raw('civic')),...parseOfficerVoiceBank(raw('officer'))]
 expect(bank).toHaveLength(20)
 for(const [i,line] of bank.entries()){
  expect(line.id).toBe('line-'+String(i<12?i+7:i-12+39).padStart(2,'0'))
  const wav=readFileSync(new URL(line.id+'.wav',root))
  expect(wav.toString('ascii',0,4)).toBe('RIFF');expect(wav.readUInt32LE(24)).toBe(22050)
  expect(wav.readUInt16LE(22)).toBe(1);expect(wav.readUInt16LE(34)).toBe(16)
  expect(wav.readUInt32LE(40)/2/22050).toBe(line.duration);expect(line.cues.at(-1)?.end).toBe(line.duration)
  expect(createHash('sha256').update(wav).digest('hex')).toBe(line.sha256)
 }
})
it('keeps real timed eɪ as a vowel transition and rejects nonlocal or mislabeled voice metadata',()=>{
 expect(alignedVisemes([{phoneme:'eɪ',num_samples:1000}],10000,1000)).toEqual([{start:0,end:.065,viseme:'E'},{start:.065,end:.1,viseme:'ih'}])
 const changed=raw('civic');changed.lines[0].voiceProfile='real-person';expect(()=>parseCivicVoiceBank(changed)).toThrow()
 const tampered=raw('officer');tampered.lines[0].audioSha256='bad';expect(()=>parseOfficerVoiceBank(tampered)).toThrow()
})

it('pins optional manifest models and path per voice; availability is release-controlled',()=>{
 const f=raw('civic')
 f.model='sq_AL-arta-medium';f.sha256='5f03253a2f248754595a259fd1bb366fb5c3259b8dd1e299142c2f253a861fb8'
 for(const l of f.lines)l.voiceProfile='arta-generic'
 expect(parseCivicVoiceBank(f,'arta')[0].audio).toBe('/assets/character-voice/arta/line-07.wav')
 expect(()=>parseCivicVoiceBank(f,'arben')).toThrow()
 f.lines[0].audio='../line-07.wav';expect(()=>parseCivicVoiceBank(f,'arta')).toThrow()
 expect(APPROVED_ADDITIONAL_CIVIC_VOICES).toEqual([])
})
