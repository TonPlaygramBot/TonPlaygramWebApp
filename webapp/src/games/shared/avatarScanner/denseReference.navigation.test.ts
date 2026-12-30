// @vitest-environment node
import {expect,test} from 'vitest'
import {reviewDenseReference,garmentEvidence,DENSE_STATIONS} from './denseReference'
import type {BodyMask} from './bodySilhouette'
function fixture(torso=42,side=false):BodyMask{
 const w=256,h=280,data=new Uint8Array(w*h)
 const add=(l:number,r:number,t:number,b:number)=>{for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)data[y*w+x]=1}
 add(117,139,18,49);add(123,133,50,58)
 if(side){add(113,143,59,164);add(119,137,165,248)}
 else {add(128-torso/2,128+torso/2-1,59,164);add(79,92,63,151);add(164,177,63,151);add(92,110,63,74);add(146,164,63,74);add(104,122,165,248);add(134,152,165,248)}
 return {width:w,height:h,data}
}
test('128 stations over four valid silhouettes preserve individual edge evidence, not skeletal points',()=>{
 const r=reviewDenseReference({front:fixture(),back:fixture(),left:fixture(42,true),right:fixture(42,true)})
 expect(DENSE_STATIONS).toHaveLength(128)
 expect(r.contourPoints).toBeGreaterThan(750)
 expect(r.pairedWidths).toBeGreaterThan(10)
 expect(r.pairedDepths).toBeGreaterThan(30)
 expect(r.paired.find(p=>p.at>.39&&p.at<.41)?.width).toBeCloseTo(42/231,2)
 expect(JSON.stringify(r)).not.toContain('"data"')
})
test('no paired body measurement is manufactured for missing or inconsistent opposing captures',()=>{
 const r=reviewDenseReference({front:fixture(),back:fixture(58),left:fixture(42,true)})
 expect(r.pairedWidths).toBe(0)
 expect(r.pairedDepths).toBe(0)
 const no=reviewDenseReference({front:{...fixture(),width:999999}})
 expect(no.contourPoints).toBe(0)
})
test('clothing reference stores bounded local color samples, not source photo or pixels',()=>{
 const mask=fixture(),p=new Uint8ClampedArray(mask.data.length*4)
 for(let i=0;i<mask.data.length;i++){p[i*4]=90;p[i*4+1]=110;p[i*4+2]=40;p[i*4+3]=255}
 const e=garmentEvidence(p,mask)
 expect(e.torso).toEqual([90,110,40])
 expect(e.sampleCount).toBeGreaterThan(100)
 expect(e.sampleCount).toBeLessThanOrEqual(768)
 expect(JSON.stringify(e)).not.toMatch(/data|pixels/)
})
test('body-photo denoising only clears tiny threshold specks and never hides substantive disconnected subjects',async()=>{
 const {discardSensorSpecks}=await import('./bodyPhotoMask')
 const mask=fixture();mask.data[3*mask.width+3]=1;mask.data[3*mask.width+4]=1
 discardSensorSpecks(mask.data,mask.width,mask.height)
 expect(mask.data[3*mask.width+3]).toBe(0)
 const ambiguous=fixture();for(let y=4;y<8;y++)for(let x=4;x<8;x++)ambiguous.data[y*ambiguous.width+x]=1
 discardSensorSpecks(ambiguous.data,ambiguous.width,ambiguous.height)
 expect(ambiguous.data[4*ambiguous.width+4]).toBe(1)
})
