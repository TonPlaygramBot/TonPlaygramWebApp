// @vitest-environment node
import {it,expect} from 'vitest'
import {MASTER_REFERENCE_PANELS,MASTER_REFERENCE_PROMPT,masterReferenceBlocks,masterImageDimensions} from './masterReference'
import {AI_COMPLETE_PANELS} from './aiReferencePrompt'
import {EXPRESSION_REFERENCE_PANELS} from './expressionEvidence'
import {ORAL_REFERENCE_PANELS} from './oralEvidence'
import {photoBounds} from './photoLayout'
import {closeupSheetBounds} from './closeupSheetLayout'
it('defines exactly 28 views in the existing scanner orders',()=>{
 expect(MASTER_REFERENCE_PANELS).toEqual([...AI_COMPLETE_PANELS,...EXPRESSION_REFERENCE_PANELS,...ORAL_REFERENCE_PANELS])
 expect(MASTER_REFERENCE_PANELS).toHaveLength(28)
 expect(MASTER_REFERENCE_PROMPT).toMatch(/exactly ONE tall high-resolution/)
 expect(MASTER_REFERENCE_PROMPT).toContain('four equal columns and seven equal rows')
 expect(MASTER_REFERENCE_PROMPT).toContain('an estimate, not a real captured photograph')
})
it('passes the example 1776 × 3108 without any pixel resizing',()=>{
 const blocks=masterReferenceBlocks(1776,3108)
 expect(blocks.map(x=>[x.key,x.y,x.width,x.height,x.outputWidth,x.outputHeight])).toEqual([
  ['neutral',0,1776,1332,1776,1332],['expression',1332,1776,888,1776,888],['oral',2220,1776,888,1776,888]
 ])
 expect(photoBounds(blocks[0].outputWidth,blocks[0].outputHeight,'aiSheetComplete',11)).toEqual({x:1332,y:888,w:444,h:444})
 expect(closeupSheetBounds(blocks[1].outputWidth,blocks[1].outputHeight,7)).toEqual({x:1332,y:444,w:444,h:444})
})
it('applies each scanner pixel limit separately, retaining much more than a tall 4096 decode',()=>{
 const blocks=masterReferenceBlocks(4096,7168)
 expect(blocks[0].outputWidth/4).toBeGreaterThan(810)
 expect(blocks[1].outputWidth/4).toBeGreaterThan(990)
 expect(blocks[2].outputWidth/4).toBeGreaterThan(990)
 for(const s of blocks)expect(s.outputWidth*s.outputHeight).toBeLessThanOrEqual(8_000_000)
 expect(blocks[2].y+blocks[2].height).toBe(7168)
})
it('partitions odd dimensions and rejects landscape, too small, too large or elongated panels',()=>{
 const a=masterReferenceBlocks(1777,3109)
 expect(a[0].height).toBe(a[1].y)
 expect(a[1].y+a[1].height).toBe(a[2].y)
 expect(a[2].y+a[2].height).toBe(3109)
 for(const [w,h] of [[1774,887],[1199,2100],[4400,7700],[6000,10500],[1448,3108],[Infinity,3108]])expect(()=>masterReferenceBlocks(w,h)).toThrow()
})
it('reads bounded dimensions before browser decode',()=>{
 const png=new Uint8Array(24);png[0]=137;png.set([80,78,71],1);png.set([73,72,68,82],12)
 const d=new DataView(png.buffer);d.setUint32(16,1776);d.setUint32(20,3108)
 expect(masterImageDimensions(png,'image/png')).toEqual([1776,3108])
 d.setUint32(16,100000);expect(()=>masterReferenceBlocks(...masterImageDimensions(png,'image/png'))).toThrow()
 const jpeg=new Uint8Array([255,216,255,192,0,7,8,0x0c,0x24,0x06,0xf0,255,217])
 expect(masterImageDimensions(jpeg,'image/jpeg')).toEqual([1776,3108])
 expect(()=>masterImageDimensions(new Uint8Array(8),'image/png')).toThrow()
})
