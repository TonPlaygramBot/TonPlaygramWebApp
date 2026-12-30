// @vitest-environment node
import {expect,it} from 'vitest'
import {measureOralFrame,ORAL_REFERENCE_PANELS,type OralFrame} from './oralEvidence'
function fixture(gap=24):OralFrame{
 const width=300,height=300,points=Array.from({length:468},()=>({x:.5,y:.5,z:0}))
 const set=(index:number,x:number,y:number)=>{points[index]={x:x/width,y:y/height,z:0}}
 set(33,90,95);set(263,210,95);set(1,150,130)
 const us=[78,191,80,81,82,13,312,311,310,415,308],ls=[78,95,88,178,87,14,317,402,318,324,308]
 for(let i=0;i<11;i++){const x=120+6*i,shape=Math.sin(Math.PI*i/10);set(us[i],x,190-gap*shape/2);set(ls[i],x,190+gap*shape/2)}
 const pixels=new Uint8ClampedArray(width*height*4)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const o=(y*width+x)*4;pixels.set(x<150?[201,200,190,255]:[170,90,90,255],o)}
 return {width,height,points,pixels}
}
it('measures bounded 2D aperture and conservative color fractions without modifying frame data',()=>{
 const frame=fixture(),original=frame.pixels!.slice(),report=measureOralFrame(frame,ORAL_REFERENCE_PANELS[1])
 expect(report.status).toBe('measured')
 expect(report.apertureRatio).toBeCloseTo(.4)
 expect(report.apparentLightNeutral).toBeGreaterThan(.4)
 expect(report.apparentWarmPink).toBeGreaterThan(.4)
 expect(report.sampleCount).toBeLessThanOrEqual(4096)
 expect(frame.pixels).toEqual(original)
 expect(report).not.toHaveProperty('pixels')
 expect(report).not.toHaveProperty('points')
})
it('rejects invalid geometry, returns aperture only for closed lips and missing pixels',()=>{
 const frame=fixture(0)
 expect(measureOralFrame(null,ORAL_REFERENCE_PANELS[2]).status).toBe('rejected')
 expect(measureOralFrame(frame,ORAL_REFERENCE_PANELS[0]).status).toBe('limited')
 const invalid=fixture();invalid.points[13].x=NaN
 expect(measureOralFrame(invalid,ORAL_REFERENCE_PANELS[0]).status).toBe('rejected')
 const absent=fixture();delete absent.pixels
 const m=measureOralFrame(absent,ORAL_REFERENCE_PANELS[0])
 expect(m.status).toBe('limited');expect(m.apparentLightNeutral).toBeUndefined()
})
it('rejects excessive tilt and insufficient landmarks for safe measurement',()=>{
 const tilted=fixture();tilted.points[263].y+=.25
 expect(measureOralFrame(tilted,ORAL_REFERENCE_PANELS[2]).status).toBe('rejected')
 const tiny=fixture();tiny.points[263].x=tiny.points[33].x+.05
 expect(measureOralFrame(tiny,ORAL_REFERENCE_PANELS[2]).status).toBe('rejected')
})
