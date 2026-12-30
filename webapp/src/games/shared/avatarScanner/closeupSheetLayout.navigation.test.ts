// @vitest-environment node
import {expect,it} from 'vitest'
import {closeupSheetBounds} from './closeupSheetLayout'
it.each([[1536,1024],[1600,800],[1774,887],[1537,1025]])('keeps all 8 portrait/square panels separate and covers every pixel %s×%s',(w,h)=>{
 const bounds=Array.from({length:8},(_,i)=>closeupSheetBounds(w,h,i))
 expect(bounds.reduce((s,b)=>s+b.w*b.h,0)).toBe(w*h)
 for(const [i,a] of bounds.entries())for(const b of bounds.slice(i+1))expect(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y).toBe(true)
})
it('rejects vertical, square, too small, excessively wide, or invalid grids',()=>{
 for(const [w,h] of [[1024,1536],[1024,1024],[768,512],[3072,1024],[0,1024],[800.5,400]])expect(()=>closeupSheetBounds(w,h,0)).toThrow()
 for(const i of [-1,8,1.5])expect(()=>closeupSheetBounds(1536,1024,i)).toThrow()
})
