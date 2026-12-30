import {describe,it,expect} from 'vitest'
import {makeTuriOralFit,installTuriOralSlit} from './turiOralSlit'
import {validTuriOralFit} from './turiOralAnatomy'
import {SkinnedMesh,BufferGeometry} from 'three'
describe('canonical Turi oral slit',()=>{
 it('fits measured neutral seam, constant upper lip and bounded asymmetric lower opening',()=>{
  const fit=makeTuriOralFit();expect(validTuriOralFit(fit)).toBe(true)
  expect(fit.upper).toHaveLength(17);expect(fit.lower).toEqual(fit.upper);expect(fit.poses.jawOpen.upper).toEqual(fit.upper)
  const open=fit.poses.jawOpen.lower;expect(open[0]).toEqual(fit.upper[0]);expect(open[16]).toEqual(fit.upper[16])
  const depths=fit.upper.map((v,i)=>v.y-open[i].y);expect(Math.min(...depths)).toBeGreaterThanOrEqual(0);expect(Math.max(...depths)).toBeGreaterThan(.009);expect(Math.max(...depths)).toBeLessThan(.011)
  expect(fit.poses.jawOpen.jawAngle).toBe(.12)
 })
 it('refuses noncanonical geometry without modifying it',()=>{
  const geometry=new BufferGeometry();const mesh=new SkinnedMesh(geometry)
  expect(()=>installTuriOralSlit(mesh)).toThrow();expect(mesh.geometry).toBe(geometry);expect(mesh.children).toHaveLength(0)
 })
})
