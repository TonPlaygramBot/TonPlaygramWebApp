// @vitest-environment node
import {expect,it} from 'vitest'
import {REFERENCE_PACK,FULL_REFERENCE_PACK_PROMPT} from './referencePack'
import {AI_COMPLETE_PANELS} from './aiReferencePrompt'
import {EXPRESSION_REFERENCE_PANELS} from './expressionEvidence'
import {ORAL_REFERENCE_PANELS} from './oralEvidence'
it('uses the existing importer tile orders and exactly 28 views in three distinct files',()=>{
 expect(REFERENCE_PACK.map(s=>[s.columns,s.rows,s.panels.length])).toEqual([[4,3,12],[4,2,8],[4,2,8]])
 expect(REFERENCE_PACK.map(s=>s.panels)).toEqual([AI_COMPLETE_PANELS,EXPRESSION_REFERENCE_PANELS,ORAL_REFERENCE_PANELS])
 for(const s of REFERENCE_PACK)expect(FULL_REFERENCE_PACK_PROMPT).toContain(s.name)
 expect(FULL_REFERENCE_PACK_PROMPT).toContain('exactly THREE separate downloadable')
 expect(FULL_REFERENCE_PACK_PROMPT).toContain('Do not place the three sheets into a single image')
 expect(FULL_REFERENCE_PACK_PROMPT).toMatch(/estimate/i)
 expect(FULL_REFERENCE_PACK_PROMPT).toContain('subject’s anatomical left side is visible to the camera')
 expect(FULL_REFERENCE_PACK_PROMPT).toContain('subject’s anatomical right side is visible')
 expect(AI_COMPLETE_PANELS.slice(8)).toEqual(['Full body front','Full body left','Full body back','Full body right'])
})
