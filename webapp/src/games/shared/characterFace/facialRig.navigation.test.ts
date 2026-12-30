// @vitest-environment node
import {describe,it,expect} from 'vitest'
import {BoxGeometry,Mesh,MeshBasicMaterial,Group} from 'three'
import {alignedVisemes,phonemeToViseme,sampleVisemes,visemes,validateCues} from './visemes'
import {createFacialRig,emotions} from './facialRig'
describe('Albanian phonetic timeline',()=>{
 it.each([['ə','E'],['t͡ʃ','CH'],['ð','TH'],['θ','TH'],['ʃ','CH'],['ɟ','CH'],['d͡ʒ','CH'],['r','RR'],['ɫ','nn'],['p','PP'],['v','FF'],['y','ou']])('%s → %s',(p,v)=>expect(phonemeToViseme(p)).toBe(v))
 it('uses exact alignment samples and rejects mismatched durations',()=>{
  const chunks=[{phoneme:'m',num_samples:480},{phoneme:'ə',num_samples:1440},{phoneme:'_',num_samples:480}]
  expect(alignedVisemes(chunks,24000,2400)).toEqual([{start:0,end:.02,viseme:'PP'},{start:.02,end:.08,viseme:'E'},{start:.08,end:.1,viseme:'sil'}])
  expect(()=>alignedVisemes(chunks,24000,2401)).toThrow()
  expect(()=>alignedVisemes([{phoneme:'m',num_samples:-1}],24000,2400)).toThrow()
 })
 it('preserves closures and continuously blends adjacent cues',()=>{
  const cues=alignedVisemes([{phoneme:'m',num_samples:2400},{phoneme:'a',num_samples:2400}],24000,4800)
  const w=new Float32Array(visemes.length)
  sampleVisemes(cues,.05,w);expect(w[1]).toBe(1)
  const before=new Float32Array(w.length);sampleVisemes(cues,.099999,before);sampleVisemes(cues,.1,w)
  expect(Math.abs(before[1]-w[1])).toBeLessThan(.0001)
  sampleVisemes(cues,.15,w);expect(w[visemes.indexOf('aa')]).toBe(1)
  sampleVisemes(cues,.201,w);expect(w.every(n=>n===0)).toBe(true)
 })
 it('rejects invalid cue sequences',()=>expect(()=>validateCues([{start:.5,end:1,viseme:'aa'},{start:.3,end:.4,viseme:'PP'}],1)).toThrow())
})
describe('reusable authored morph controller',()=>{
 function actor(){
  const g=new Group(),m=new Mesh(new BoxGeometry(),new MeshBasicMaterial())
  m.morphTargetDictionary={viseme_PP:0,viseme_aa:1,jawOpen:2,browInnerUp:3,mouthSmileLeft:4,eyeBlinkLeft:5,unrelated:6}
  m.morphTargetInfluences=[0,0,0,0,0,0,.4];g.add(m);return m
 }
 it('animates the real named influences using the playback clock, preserves unrelated weights and clears distant actors',()=>{
  const m=actor(),rig=createFacialRig(m)
  const audio={currentTime:.1,paused:false,ended:false,duration:1}
  rig.emotion('surprise',.8);rig.speak(audio,[{start:0,end:.4,viseme:'PP'},{start:.4,end:1,viseme:'aa'}]);rig.update(1)
  expect(m.morphTargetInfluences![0]).toBe(1);expect(m.morphTargetInfluences![3]).toBe(.4)
  expect(m.morphTargetInfluences![2]).toBe(0)
  audio.currentTime=.7;rig.update(1.1);expect(m.morphTargetInfluences![0]).toBe(0);expect(m.morphTargetInfluences![1]).toBe(1)
  rig.update(1.2,19);expect(m.morphTargetInfluences!.slice(0,6)).toEqual([0,0,0,0,0,0]);expect(m.morphTargetInfluences![6]).toBe(.4)
  rig.update(1.3);audio.paused=true;rig.update(1.4);expect(m.morphTargetInfluences![1]).toBe(0);rig.dispose();expect(m.morphTargetInfluences![3]).toBe(0)
 })
 it('reports unsupported models without inventing shapes',()=>expect(createFacialRig(new Group()).capabilities.hasSpeech).toBe(false))
 it('bounds all expressions and handles an actor with a partial rig',()=>{
  const m=actor(),rig=createFacialRig(m)
  for(let i=0;i<emotions.length;i++){rig.emotion(emotions[i],2);rig.update(i+1);expect(m.morphTargetInfluences!.every(n=>n>=0&&n<=1)).toBe(true)}
  rig.dispose()
 })
})
