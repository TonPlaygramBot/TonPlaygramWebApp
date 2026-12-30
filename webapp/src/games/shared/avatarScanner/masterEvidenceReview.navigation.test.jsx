import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {expect,it,vi} from 'vitest'
import ExpressionEvidencePanel from './ExpressionEvidencePanel'
import OralReferencePanel from './OralReferencePanel'
it('shows already measured numeric evidence from one upload without needing a second file',async()=>{
 const host=document.createElement('div'),root=createRoot(host),preview=vi.fn()
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
 const expression={source:'generated',geometryCompatible:true,strengths:{viseme_aa:.7},panels:[{panel:'A / open vowel',status:'calibrated',target:'viseme_aa',strength:.7,observed:.2,capacity:.3,residual:.01,reason:'Fixture'}]}
 const oral={source:'generated',panels:[{panel:'Open A',status:'measured',apertureRatio:.3,apparentLightNeutral:.4,apparentWarmPink:.1,sampleCount:100,reason:'Fixture'}]}
 try{
  await act(async()=>root.render(<><ExpressionEvidencePanel head={{}} onPreview={preview} onClear={()=>{}} initialReport={expression}/><OralReferencePanel initialReport={oral}/></>))
  expect(host.textContent).toContain('1 target gains measured')
  expect(host.textContent).toContain('Central lip opening: 30%')
  expect([...host.querySelectorAll('input[type=file]')].every(x=>x.disabled)).toBe(true)
  expect([...host.querySelectorAll('details')].every(x=>x.open)).toBe(true)
  const btn=[...host.querySelectorAll('button')].find(b=>b.textContent==='Preview measured gain')
  await act(async()=>btn.click());expect(preview).toHaveBeenCalledWith('viseme_aa',.7)
 }finally{await act(async()=>root.unmount());vi.unstubAllGlobals()}
})
