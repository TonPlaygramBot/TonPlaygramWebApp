// @vitest-environment node
import {expect,it} from 'vitest'
import {rearPairBounds,registerRearOblique} from './rearOblique'
it('cuts two equal high-resolution rear portraits with no gaps',()=>{
 const a=rearPairBounds(1775,887,0),b=rearPairBounds(1775,887,1)
 expect(a).toEqual({x:0,y:0,w:887,h:887})
 expect(b).toEqual({x:887,y:0,w:888,h:887})
 expect(a.w+b.w).toBe(1775)
 for(const dims of [[887,1775],[600,400],[1000,1000]])expect(()=>rearPairBounds(dims[0],dims[1],0)).toThrow()
 expect(()=>rearPairBounds(1775,887,2)).toThrow()
})
it('fails closed for malformed projected geometry',()=>{
 const frame={w:640,h:640,inside:()=>true,span:()=>({l:100,r:500,width:400}),sample:()=>[180,150,120] as [number,number,number]}
 const input={frame,registration:{cx:.5,top:.02,width:.6,height:.7,aspect:.85},image:{} as HTMLCanvasElement,sign:1 as const}
 expect(registerRearOblique(input,[NaN,0,0])).toBeUndefined()
 expect(registerRearOblique(input,Array(300).fill(0))).toBeUndefined()
})
