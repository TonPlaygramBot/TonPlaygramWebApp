// @vitest-environment node
import {expect,it} from 'vitest'
import {inputPlan,photoBounds,type Layout} from './photoLayout'

it('keeps front-only, legacy 3-angle and rear-assisted scans separate',()=>{
 expect(inputPlan(1)).toEqual({faces:[0],rear:null})
 expect(inputPlan(3)).toEqual({faces:[0,1,2],rear:null})
 expect(inputPlan(4)).toEqual({faces:[0,1,2],rear:3})
 for(const count of [0,2,5])expect(()=>inputPlan(count)).toThrow()
 for(const rear of [-1,4,.2])expect(()=>inputPlan(1,{layout:'grid',rear})).toThrow()
 expect(()=>inputPlan(4,{layout:'row',rear:2})).toThrow()
 expect(()=>photoBounds(480,640,'row',1)).toThrow()
})
it('covers odd-sized sheets in reading order and keeps the selected rear panel out of the landmark fit',()=>{
 for(const [layout,w,h] of [['row',1467,421],['grid',731,847],['column',363,1689]] as [Layout,number,number][]){
  const tiles=[0,1,2,3].map(i=>photoBounds(w,h,layout,i))
  expect(tiles.reduce((area,t)=>area+t.w*t.h,0)).toBe(w*h)
  for(const [i,t] of tiles.entries()){
   expect(inputPlan(1,{layout,rear:i})).toEqual({faces:[0,1,2,3].filter(j=>j!==i),rear:i})
   for(const u of tiles.slice(i+1))expect(u.x>=t.x+t.w||u.y>=t.y+t.h).toBe(true)
  }
 }
})
