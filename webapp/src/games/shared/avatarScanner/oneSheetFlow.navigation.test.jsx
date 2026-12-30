import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import AvatarStudio from './AvatarStudio'

const api=vi.hoisted(()=>({scan:vi.fn(),split:vi.fn(),body:vi.fn(),expression:vi.fn(),oral:vi.fn(),save:vi.fn(),dispose:vi.fn()}))
vi.mock('./scan',()=>({scanSet:api.scan}))
vi.mock('./masterReference',async importOriginal=>({...await importOriginal(),splitMasterReference:api.split}))
vi.mock('./expressionEvidence',async importOriginal=>({...await importOriginal(),scanExpressionEvidence:api.expression}))
vi.mock('./oralEvidence',async importOriginal=>({...await importOriginal(),scanOralEvidence:api.oral}))
vi.mock('./bodyReferenceFit',()=>({referenceFromSheet:api.body}))
vi.mock('./headViews',()=>({renderHeadViews:vi.fn()}))
vi.mock('./portrait',()=>({createHead:()=>({uuid:'test-head'})}))
vi.mock('./inspectionCamera',()=>({saveDirections:vi.fn()}))
vi.mock('./headModel',()=>({disposeHead:api.dispose,exportHead:async()=>new Blob(['head'])}))
vi.mock('./storage',()=>({avatarScope:()=> 'test',readAvatar:async()=>null,saveAvatarHead:api.save}))
vi.mock('../../tiranastreets-november/street-career/careerChoice',()=>({rememberCareerChoice:vi.fn()}))
vi.mock('./HeadInspector',()=>({default:({masterEvidence})=><div data-testid="review">{masterEvidence.expression?'Expression report':''}{masterEvidence.oral?'Oral report':''}</div>}))
vi.mock('../../tiranastreets-november/PlayerPreview',async()=>{
 const {useEffect}=await import('react')
 return {PlayerPreview:({onHeadReady,onState,personalHead})=>{
  useEffect(()=>{onHeadReady({},personalHead);onState({ready:true,message:'Ready'})},[onHeadReady,onState,personalHead])
  return <div data-testid="body-preview"/>
 }}
})
let node,root
const button=text=>Array.from(node.querySelectorAll('button')).find(b=>b.textContent.trim()===text)
const click=async el=>{expect(el).toBeTruthy();await act(async()=>el.click());await act(async()=>{await vi.dynamicImportSettled()})}
const files=()=>node.querySelectorAll('input[type=file]')
let neutral,expression,oral
beforeEach(async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
 vi.stubGlobal('URL',class extends URL {static createObjectURL=()=> 'blob:local';static revokeObjectURL=vi.fn()})
 vi.stubGlobal('requestAnimationFrame',()=>0)
 neutral=new Blob(['neutral'],{type:'image/png'});expression=new Blob(['expression'],{type:'image/png'});oral=new Blob(['oral'],{type:'image/png'})
 api.split.mockResolvedValue({neutral,expression,oral})
 api.scan.mockResolvedValue({face:{},bodyMatch:{id:'classic'}})
 api.body.mockResolvedValue(null)
 api.expression.mockResolvedValue({source:'generated',panels:[{status:'calibrated'}]})
 api.oral.mockResolvedValue({source:'generated',panels:[{status:'measured'}]})
 api.save.mockResolvedValue(undefined)
 node=document.createElement('div');root=createRoot(node)
 await act(async()=>root.render(<AvatarStudio accountId="test" onClose={()=>{}}/>))
})
afterEach(async()=>{await act(async()=>root?.unmount());vi.clearAllMocks();vi.unstubAllGlobals()})
async function submit(){
 await click(button('Import one 28-view reference image'))
 expect(files()).toHaveLength(1);expect(files()[0].disabled).toBe(true)
 await click(node.querySelector('input[type=checkbox]'))
 const f=new File(['example'],'one-sheet.png',{type:'image/png'})
 Object.defineProperty(files()[0],'files',{value:[f],configurable:true})
 await act(async()=>files()[0].dispatchEvent(new Event('change',{bubbles:true})))
 await click(button('Create avatar'))
 return f
}
it('requires one original upload and analyzes all three portions locally under the same consent',async()=>{
 const f=await submit()
 expect(api.split).toHaveBeenCalledWith(f,expect.any(AbortSignal))
 expect(api.scan.mock.calls[0][0]).toEqual([neutral])
 expect(api.scan.mock.calls[0][2]).toEqual({layout:'aiSheetComplete',rear:3})
 expect(api.body).toHaveBeenCalledWith(neutral,'aiSheetComplete')
 expect(api.expression.mock.calls[0][0]).toBe(expression)
 expect(api.oral.mock.calls[0][0]).toBe(oral)
 expect(api.expression.mock.calls[0][4]).toBe('generated')
 expect(api.oral.mock.calls[0][3]).toBe('generated')
 expect(files()).toHaveLength(0)
 expect(node.textContent).toContain('1 expression targets measured.')
 expect(node.textContent).toContain('1/8 mouth views measured.')
 await click(button('Review expressions and mouth'))
 expect(node.querySelector('[data-testid=review]').textContent).toContain('Expression reportOral report')
 await click(button('Try on body'))
 await click(button('Save on this device'))
 expect(Object.keys(api.save.mock.calls[0][1]).sort()).toEqual(['blob','body','enabled','outfit'])
})
it('keeps neutral avatar usable when optional expression analysis fails',async()=>{
 api.expression.mockRejectedValueOnce(Error('invalid expression tile'))
 await submit()
 expect(api.oral).toHaveBeenCalledTimes(1)
 expect(node.textContent).toContain('Expression evidence unavailable')
 expect(node.querySelector('[data-testid=body-preview]')).toBeTruthy()
 expect(button('Save on this device').disabled).toBe(false)
})
it('does not advance past a bad master layout',async()=>{
 api.split.mockRejectedValueOnce(Error('Use one 4 × 7 reference image'))
 await submit()
 expect(api.scan).not.toHaveBeenCalled()
 expect(node.textContent).toContain('Use one 4 × 7 reference image')
 expect(files()).toHaveLength(1)
})

it('copies the master prompt locally and aborts an in-progress scan on close',async()=>{
 const writeText=vi.fn().mockResolvedValue(undefined)
 Object.defineProperty(navigator,'clipboard',{value:{writeText},configurable:true})
 await click(button('Import one 28-view reference image'))
 await click(button('Copy 28-view prompt'))
 expect(writeText).toHaveBeenCalledWith(expect.stringContaining('ONE tall high-resolution'))
 await click(node.querySelector('input[type=checkbox]'))
 const f=new File(['example'],'one-sheet.png',{type:'image/png'})
 Object.defineProperty(files()[0],'files',{value:[f],configurable:true})
 await act(async()=>files()[0].dispatchEvent(new Event('change',{bubbles:true})))
 let complete
 api.split.mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve}))
 await act(async()=>button('Create avatar').click())
 const signal=api.split.mock.calls[0][1]
 expect(signal.aborted).toBe(false)
 await act(async()=>root.unmount());root=null
 expect(signal.aborted).toBe(true)
 await act(async()=>complete({neutral,expression,oral}))
 expect(api.scan).not.toHaveBeenCalled()
 delete navigator.clipboard
})
