// @vitest-environment node
import {expect,it} from 'vitest'
import {combineTorso,projectedTorso} from './bodyReferenceFit'
import type {BodyMask} from './bodySilhouette'

function fixture(width:number,joinArms=false):BodyMask{
 const w=256,h=256,data=new Uint8Array(w*h)
 const add=(l:number,r:number,t:number,b:number)=>{for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)data[y*w+x]=1}
 add(115,141,16,48)
 add(128-width/2,128+width/2-1,49,155)
 add(80,90,60,144);add(165,175,60,144)
 add(90,110,60,71);add(145,165,60,71)
 add(106,120,156,236);add(136,150,156,236)
 if(joinArms)add(90,166,49,155)
 return {width:w,height:h,data}
}
it('derives three torso-width ratios from central separated silhouettes',()=>{
 const front=fixture(42),back=fixture(44)
 expect(projectedTorso(front)).toHaveLength(3)
 const result=combineTorso(front,back)
 expect(result?.source).toBe('generated-front-back')
 expect(result?.spans.every(v=>v>.18&&v<.21)).toBe(true)
})
it('rejects joined arms, clipping and inconsistent opposite-view widths',()=>{
 expect(projectedTorso(fixture(42,true))).toBeNull()
 const clipped=fixture(42);clipped.data[0]=1
 expect(projectedTorso(clipped)).toBeNull()
 expect(combineTorso(fixture(32),fixture(56))).toBeNull()
})
