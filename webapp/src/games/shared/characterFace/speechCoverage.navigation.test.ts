// @vitest-environment node
import {readFileSync} from 'node:fs'
import {SkinnedMesh,BufferGeometry,Mesh,MeshBasicMaterial} from 'three'
import {expect,it} from 'vitest'
import {authoredVisemePose,speechCoverage,createFacialRig} from './facialRig'
import {parseDialogueManifest} from './voiceManager'
const manifest=parseDialogueManifest(JSON.parse(readFileSync(new URL('../../../../public/assets/character-voice/alignment.json',import.meta.url),'utf8')))
it('uses exact authored targets before any fallback and never claims unbound mouth motion',()=>{
 expect(authoredVisemePose('aa',new Set(['jawOpen','viseme_aa']))).toEqual({viseme_aa:1})
 expect(authoredVisemePose('TH',new Set(['jawOpen']))).toEqual({jawOpen:.19})
 expect(authoredVisemePose('FF',new Set(['mouthSmileLeft']))).toEqual({})
 expect(authoredVisemePose('ou',new Set(['mouthOpen','mouthPucker']))).toEqual({mouthOpen:.13,mouthPucker:.75})
})
it('reports actual real Piper cue seconds separately for all six lines, including closed-lip Turi fallback',()=>{
 for(const line of manifest){
  const original=speechCoverage(line.cues,[])
  expect(original.direct).toBe(0);expect(original.approximate).toBe(0)
  expect(original.unsupported).toBeCloseTo(original.spoken,9)
  expect(original.spoken+original.silence).toBeCloseTo(line.duration,9)
  const limited=speechCoverage(line.cues,['mouthPressLeft','mouthPressRight','mouthPucker'])
  expect(limited.direct).toBe(0);expect(limited.approximate).toBeGreaterThan(0);expect(limited.unsupported).toBeGreaterThan(0)
  expect(limited.direct+limited.approximate+limited.unsupported).toBeCloseTo(limited.spoken,9)
  const authored=speechCoverage(line.cues,['viseme_PP','viseme_FF','viseme_TH','viseme_DD','viseme_kk','viseme_CH','viseme_SS','viseme_nn','viseme_RR','viseme_aa','viseme_E','viseme_ih','viseme_oh','viseme_ou'])
  expect(authored.unsupported).toBe(0);expect(authored.direct).toBeCloseTo(authored.spoken,9)
 }
})
it('Turi oral jaw and lip profile distinguishes vowels within the verified envelope; FF is not invented',()=>{
 const n=new Set(['jawOpen','mouthSmileLeft','mouthSmileRight','mouthPressLeft','mouthPressRight','mouthPucker'])
 const a=authoredVisemePose('aa',n,'turi-oral-v1'),e=authoredVisemePose('E',n,'turi-oral-v1'),i=authoredVisemePose('ih',n,'turi-oral-v1'),o=authoredVisemePose('oh',n,'turi-oral-v1'),u=authoredVisemePose('ou',n,'turi-oral-v1')
 expect(a.jawOpen).toBeGreaterThan(e.jawOpen)
 expect(i.mouthSmileLeft).toBeGreaterThan(e.mouthSmileLeft)
 expect(u.mouthPucker).toBeGreaterThan(o.mouthPucker)
 expect(authoredVisemePose('PP',n,'turi-oral-v1')).toEqual({mouthPressLeft:.45,mouthPressRight:.45})
 expect(authoredVisemePose('FF',n,'turi-oral-v1')).toEqual({})
})

it('keeps Turi lip families from conflicting during coarticulation and hides the estimated interior at neutral',()=>{
 const head=new SkinnedMesh(new BufferGeometry(),new MeshBasicMaterial())
 head.geometry.userData.turiOralSlit='c99d2b79-oral-v1'
 head.morphTargetDictionary={jawOpen:0,mouthSmileLeft:1,mouthSmileRight:2,mouthPucker:3,mouthPressLeft:4,mouthPressRight:5}
 head.morphTargetInfluences=[0,0,0,0,0,0]
 const teeth=new Mesh(new BufferGeometry(),new MeshBasicMaterial());teeth.name='TuriUpperTeeth';teeth.visible=false;teeth.userData={estimatedOralAnatomy:true,oralJawAngles:{jawOpen:.12}};head.add(teeth)
 const rig=createFacialRig(head),clock={currentTime:.45,paused:false,ended:false,duration:1}
 rig.emotion('happiness',1);rig.speak(clock,[{start:0,end:.5,viseme:'ih'},{start:.5,end:1,viseme:'oh'}])
 rig.update(1);expect(head.morphTargetInfluences[1]).toBeGreaterThan(0);expect(teeth.visible).toBe(true)
 clock.currentTime=.5;rig.update(1.1);expect(head.morphTargetInfluences.slice(1,4)).toEqual([0,0,0]);expect(head.morphTargetInfluences[0]).toBeGreaterThan(0)
 clock.currentTime=.55;rig.update(1.2);expect(head.morphTargetInfluences[3]).toBeGreaterThan(0);expect(head.morphTargetInfluences[1]).toBe(0)
 rig.stop();expect(teeth.visible).toBe(false)
 rig.dispose()
})
