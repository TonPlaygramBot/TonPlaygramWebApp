// @vitest-environment node
import {it,expect} from 'vitest'
import {MASTER_BODY_VIEWS,MASTER_REFERENCE_PANELS,MASTER_REFERENCE_PROMPT,masterTileBounds,validateMasterDimensions,masterImageDimensions} from './masterReference'
it('defines exact body-only azimuth and elevation order',()=>{
 expect(MASTER_BODY_VIEWS.slice(0,24).map(v=>v.angle)).toEqual(Array.from({length:24},(_,i)=>i*15))
 expect(MASTER_BODY_VIEWS.slice(24,30).map(v=>v.angle)).toEqual([0,60,120,180,240,300])
 expect(MASTER_BODY_VIEWS.slice(30).map(v=>v.angle)).toEqual([0,60,120,180,240,300])
 expect(MASTER_BODY_VIEWS.map(v=>v.elevation)).toEqual([...Array(24).fill('waist'),...Array(6).fill('elevated'),...Array(6).fill('lowered')])
 expect(MASTER_REFERENCE_PANELS).toHaveLength(36)
 expect(MASTER_REFERENCE_PROMPT).toContain('six equal columns and six equal rows')
 expect(MASTER_REFERENCE_PROMPT).toContain('No head close-ups, expressions')
})
it('uses native per-tile bounds even in a 31.85MP example',()=>{
 expect(masterTileBounds(4608,6912,35)).toEqual({x:3840,y:5760,w:768,h:1152})
 expect(masterTileBounds(4609,6913,35)).toEqual({x:3840,y:5760,w:769,h:1153})
 const tiles=Array.from({length:36},(_,i)=>masterTileBounds(1921,2881,i))
 expect(tiles.reduce((s,t)=>s+t.w*t.h,0)).toBe(1921*2881)
})
it('rejects old layouts, invalid dimensions, and unsafe pixel count',()=>{
 for(const [w,h] of [[1776,3108],[2880,1920],[1535,2304],[6000,9000],[5000,7000],[Infinity,3108]])expect(()=>validateMasterDimensions(w,h)).toThrow()
 expect(()=>masterTileBounds(1920,2880,36)).toThrow()
})
it('reads pre-decode PNG and JPEG dimensions',()=>{
 const png=new Uint8Array(24);png[0]=137;png.set([80,78,71],1);png.set([73,72,68,82],12)
 const d=new DataView(png.buffer);d.setUint32(16,1920);d.setUint32(20,2880)
 expect(masterImageDimensions(png,'image/png')).toEqual([1920,2880])
 d.setUint32(16,100000);expect(()=>validateMasterDimensions(...masterImageDimensions(png,'image/png'))).toThrow()
 expect(masterImageDimensions(new Uint8Array([255,216,255,192,0,7,8,0x0b,0x40,0x07,0x80,255,217]),'image/jpeg')).toEqual([1920,2880])
})
