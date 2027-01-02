// @vitest-environment node
import {it,expect} from 'vitest'
import {measureFullBodyView} from './masterBodyEvidence'
import type {BodyMask} from './bodySilhouette'
function mask():BodyMask{
 const width=320,height=400,data=new Uint8Array(width*height)
 // A deliberately synthetic connected, uncropped silhouette with narrow head/feet.
 for(let y=20;y<380;y++){
  let half=y<65?23:y<115?36:y<230?54:y<310?40:30
  for(let x=160-half;x<=160+half;x++)data[y*width+x]=1
 }
 return {width,height,data}
}
it('records bounded normalized contour evidence for a supplementary direction, without copying pixels',()=>{
 const m=mask(),before=m.data.slice()
 const report=measureFullBodyView(m,{angle:120,elevation:'waist'})
 expect(report.angle).toBe(120)
 expect(report.status).toBe('reviewed')
 expect(report.observedStations).toBeGreaterThan(80)
 expect(report.contourPoints).toBeGreaterThan(150)
 expect(report.contours.every(s=>s.edges>0&&s.boundary.every(Number.isFinite))).toBe(true)
 expect(m.data).toEqual(before)
 expect(report).not.toHaveProperty('data')
})
it('labels absent, clipped and fragmented supplemental projections unusable',()=>{
 expect(measureFullBodyView(null,{angle:15,elevation:'waist'}).status).toBe('unusable')
 const a=mask();a.data[160]=1
 expect(measureFullBodyView(a,{angle:30,elevation:'waist'}).status).toBe('unusable')
 const b=mask();b.data[10*320+20]=1
 expect(measureFullBodyView(b,{angle:60,elevation:'waist'}).contourPoints).toBe(0)
})
