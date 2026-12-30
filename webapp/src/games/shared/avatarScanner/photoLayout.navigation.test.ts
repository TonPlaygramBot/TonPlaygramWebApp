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

it('uses exactly the first four head panels of a generated six-panel sheet, with body panels excluded',()=>{
 expect(inputPlan(1,{layout:'aiSheet',rear:3})).toEqual({faces:[0,1,2],rear:3})
 for(const rear of [0,1,2,4,5])expect(()=>inputPlan(1,{layout:'aiSheet',rear})).toThrow()
 const tiles=Array.from({length:6},(_,i)=>photoBounds(3073,2049,'aiSheet',i))
 expect(tiles.reduce((area,t)=>area+t.w*t.h,0)).toBe(3073*2049)
 expect(tiles[3]).toEqual({x:0,y:1024,w:1024,h:1025})
 expect(()=>photoBounds(3073,2049,'aiSheet',6)).toThrow()
 expect(()=>photoBounds(900,600,'aiSheet',0)).toThrow()
})

it('keeps two stronger profiles separate from the primary fitting and body reference panels',()=>{
 expect(inputPlan(1,{layout:'aiSheetExtended',rear:3})).toEqual({faces:[0,1,2],rear:3,profiles:[6,7]})
 expect(()=>inputPlan(1,{layout:'aiSheetExtended',rear:7})).toThrow()
 const tiles=Array.from({length:8},(_,i)=>photoBounds(1774,887,'aiSheetExtended',i))
 expect(tiles.reduce((area,t)=>area+t.w*t.h,0)).toBe(1774*887)
 expect(tiles[6]).toEqual({x:887,y:443,w:443,h:444})
 expect(()=>photoBounds(2048,3072,'aiSheetExtended',0)).toThrow()
 expect(()=>photoBounds(2048,3072,'aiSheet',0)).toThrow()
 expect(()=>photoBounds(1774,887,'aiSheetExtended',8)).toThrow()
})
