import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import AvatarStudio from './AvatarStudio'

const api=vi.hoisted(()=>({scan:vi.fn(),split:vi.fn(),body:vi.fn(),expression:vi.fn(),oral:vi.fn(),bodyAngles:vi.fn(),save:vi.fn(),dispose:vi.fn()}))
vi.mock('./scan',()=>({scanSet:api.scan}))
vi.mock('./masterReference',async importOriginal=>({...await importOriginal(),splitMasterReference:api.split}))
vi.mock('./expressionEvidence',async importOriginal=>({...await importOriginal(),scanExpressionEvidence:api.expression}))
vi.mock('./oralEvidence',async importOriginal=>({...await importOriginal(),scanOralEvidence:api.oral}))
vi.mock('./masterBodyEvidence',()=>({reviewFullBodyMaster:api.bodyAngles}))
vi.mock('./bodyReferenceFit',()=>({referenceFromSheet:api.body}))
vi.mock('./headViews',()=>({renderHeadViews:vi.fn()}))
vi.mock('./portrait',()=>({createHead:()=>({uuid:'test-head'})}))
vi.mock('./inspectionCamera',()=>({saveDirections:vi.fn()}))
vi.mock('./headModel',()=>({disposeHead:api.dispose,exportHead:async()=>new Blob(['head'])}))
vi.mock('./storage',()=>({avatarScope:()=> 'test',readAvatar:async()=>null,saveAvatarHead:api.save}))
vi.mock('../../tiranastreets-november/street-career/careerChoice',()=>({rememberCareerChoice:vi.fn()}))
vi.mock('./HeadInspector',()=>({default:()=> <div data-testid="review"/>}))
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
beforeEach(async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
 vi.stubGlobal('URL',class extends URL {static createObjectURL=()=> 'blob:local';static revokeObjectURL=vi.fn()})
 api.bodyAngles.mockResolvedValue({views:[{angle:15,elevation:'waist',status:'reviewed',observedStations:32}],usableViews:1,contourPoints:64,cardinalPairedWidths:11,cardinalPairedDepths:12})
 node=document.createElement('div');root=createRoot(node)
 await act(async()=>root.render(<AvatarStudio accountId="test" onClose={()=>{}}/>))
})
afterEach(async()=>{await act(async()=>root?.unmount());vi.clearAllMocks();vi.unstubAllGlobals()})
async function choose(){
 await click(button('Import one 36-view full-body image'))
 expect(files()).toHaveLength(1);expect(files()[0].disabled).toBe(true)
 await click(node.querySelector('input[type=checkbox]'))
 const f=new File(['example'],'one-sheet.png',{type:'image/png'})
 Object.defineProperty(files()[0],'files',{value:[f],configurable:true})
 await act(async()=>files()[0].dispatchEvent(new Event('change',{bubbles:true})))
 return f
}
it('reviews one full-body file locally without face scan, save or additional uploads',async()=>{
 const f=await choose();await click(button('Review 36 body views'))
 expect(api.bodyAngles).toHaveBeenCalledWith(f,expect.any(Function),expect.any(AbortSignal))
 expect(api.scan).not.toHaveBeenCalled()
 expect(api.expression).not.toHaveBeenCalled();expect(api.oral).not.toHaveBeenCalled();expect(api.save).not.toHaveBeenCalled()
 expect(files()).toHaveLength(1);expect(button('Review 36 body views').disabled).toBe(true)
 expect(node.textContent).toContain('1/36 projected outlines reviewed')
 expect(node.textContent).toContain('64 contour edge samples')
 expect(node.textContent).toContain('does not alter the avatar')
 await click(button('Clear body evidence'));expect(node.textContent).not.toContain('1/36 projected')
})
it('keeps malformed reference in photo step with retry',async()=>{
 api.bodyAngles.mockRejectedValueOnce(Error('Use one 6 × 6 full-body sheet'))
 await choose();await click(button('Review 36 body views'))
 expect(node.textContent).toContain('Use one 6 × 6 full-body sheet')
 expect(files()).toHaveLength(1)
 expect(button('Review 36 body views').disabled).toBe(false)
})
it('copies body prompt and cancels in-progress review on unmount',async()=>{
 await choose()
 const writeText=vi.fn().mockResolvedValue(undefined)
 Object.defineProperty(navigator,'clipboard',{value:{writeText},configurable:true})
 await click(button('Copy 36-view prompt'))
 expect(writeText).toHaveBeenCalledWith(expect.stringContaining('ONE high-resolution'))
 let complete
 api.bodyAngles.mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve}))
 await act(async()=>button('Review 36 body views').click())
 await act(async()=>vi.dynamicImportSettled())
 const signal=api.bodyAngles.mock.calls[0][2]
 expect(signal.aborted).toBe(false)
 await act(async()=>root.unmount());root=null
 expect(signal.aborted).toBe(true)
 await act(async()=>complete({views:[],usableViews:0,contourPoints:0}))
 expect(api.scan).not.toHaveBeenCalled()
 delete navigator.clipboard
})
