// @vitest-environment node
import {expect,it} from 'vitest'
import {observedHairConfidence} from './hairlineEvidence'
it('retains dark observed hair against clear skin without painting the skin or ear',()=>{
 const hair=[36,29,25],skin=[181,133,100]
 expect(observedHairConfidence([42,34,29],hair,skin)).toBeGreaterThan(.95)
 expect(observedHairConfidence(skin,hair,skin)).toBe(0)
 expect(observedHairConfidence([150,104,83],hair,skin)).toBe(0)
})
it('abstains in low-contrast or invalid photos instead of arbitrarily darkening skin',()=>{
 expect(observedHairConfidence([96,74,60],[86,70,56],[111,88,72])).toBe(0)
 expect(observedHairConfidence([NaN,0,0],[0,0,0],[150,100,90])).toBe(0)
 expect(observedHairConfidence([80,75,70],[195,170,110],[170,120,90])).toBe(0)
})
