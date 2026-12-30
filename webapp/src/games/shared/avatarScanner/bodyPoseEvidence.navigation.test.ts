// @vitest-environment node
import {expect,test} from 'vitest'
import {fusePoseCaptures,type PoseCapture} from './bodyPoseEvidence'
const fake=(direction:'front'|'back'|'left'|'right'):PoseCapture=>Array.from({length:33},(_,i)=>i<11?null:{x:direction==='front'?(i%2?.1:-.1):direction==='back'?(i%2?-.1:.1):.02,y:i<13?.2:i<23?.35:.47+(i-23)*.04,visibility:.99})
test('joins consistent opposite front and back with the visible near-side projection',()=>{
 const r=fusePoseCaptures({front:fake('front'),back:fake('back'),left:fake('left'),right:fake('right')})
 expect(r.observations).toBe(88);expect(r.joints.slice(0,11).every(v=>v===null)).toBe(true)
 expect(r.joints[11]).toEqual({index:11,x:.1,y:.2,z:-.02,depthViews:1})
 expect(r.joints[12]?.z).toBe(.02);expect(r.lengths.shoulders).toBeCloseTo(Math.hypot(.2,.04))
})
test('never fills missing side or contradictory opposite-view evidence',()=>{
 const f=fake('front'),b=fake('back'),l=fake('left');b[11]!.x=.3
 expect(fusePoseCaptures({front:f,back:b,left:l}).joints[11]).toBeNull()
 expect(fusePoseCaptures({front:f,back:b,left:l}).joints[12]).toBeNull()
 expect(fusePoseCaptures({front:f}).joints.every(v=>v===null)).toBe(true)
})
