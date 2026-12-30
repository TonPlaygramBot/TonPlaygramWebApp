import {act} from 'react'
import {createRoot} from 'react-dom/client'
import {afterEach,beforeEach,expect,it,vi} from 'vitest'
import AvatarStudio from './AvatarStudio'

const api=vi.hoisted(()=>({
 scan:vi.fn(), views:vi.fn(), save:vi.fn(), selectCareer:vi.fn(), dispose:vi.fn()
}))
vi.mock('./scan',()=>({scanSet:api.scan}))
vi.mock('./headViews',()=>({renderHeadViews:api.views}))
vi.mock('./portrait',()=>({createHead:()=>({})}))
vi.mock('./inspectionCamera',()=>({saveDirections:vi.fn()}))
vi.mock('./headModel',()=>({disposeHead:api.dispose,exportHead:async()=>new Blob(['head'])}))
vi.mock('./storage',()=>({avatarScope:()=> 'test',readAvatar:async()=>null,saveAvatarHead:api.save}))
vi.mock('../../tiranastreets-november/street-career/careerChoice',()=>({rememberCareerChoice:api.selectCareer}))
vi.mock('../../tiranastreets-november/PlayerPreview',async()=>{
 const {useEffect}=await import('react')
 return {PlayerPreview:({onHeadReady,onState,personalHead})=>{
  useEffect(()=>{
   onHeadReady({},personalHead)
   onState({ready:true,message:'Ready'})
  },[onHeadReady,personalHead,onState])
  return <div data-testid="body-preview"/>
 }}
})

let node,root
const button=text=>Array.from(node.querySelectorAll('button')).find(b=>b.textContent.trim()===text)
const click=async el=>{expect(el).toBeTruthy();await act(async()=>el.click())}
const files=()=>node.querySelectorAll('input[type=file]')
const consent=()=>node.querySelector('input[type=checkbox]')
const choose=async()=>{
 const photo=new File(['test'],'front.png',{type:'image/png'})
 const input=files()[0]
 Object.defineProperty(input,'files',{value:[photo],configurable:true})
 await act(async()=>input.dispatchEvent(new Event('change',{bubbles:true})))
 return photo
}
beforeEach(async()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
 vi.stubGlobal('URL',class extends URL {
  static createObjectURL=()=> 'blob:local'
  static revokeObjectURL=vi.fn()
 })
 vi.stubGlobal('requestAnimationFrame',()=>0)
 api.scan.mockResolvedValue({face:{},bodyMatch:{id:'classic'}})
 api.views.mockReturnValue(['1','2','3','4'])
 node=document.createElement('div')
 root=createRoot(node)
 await act(async()=>root.render(<AvatarStudio accountId="test" onClose={()=>{}}/>))
})
afterEach(async()=>{
 await act(async()=>root?.unmount())
 vi.restoreAllMocks()
 vi.unstubAllGlobals()
 vi.clearAllMocks()
})

it('keeps body review available without a synthetic player voice tool',async()=>{
 await click(button('More photo options'))
 await click(button('Studio tools'))
 expect(node.textContent).not.toMatch(/voice lab|test turi voice/i)
 await act(async()=>{await vi.dynamicImportSettled()})
 expect(node.querySelector('.tpg-body-coverage')).toBeTruthy()
})

it('opens a single consent-gated picker and previews the suggested body without generating angle images',async()=>{
 expect(files()).toHaveLength(1)
 expect(files()[0].disabled).toBe(true)
 expect(button('Separate photos')).toBeUndefined()
 await click(consent())
 const photo=await choose()
 expect(api.scan).not.toHaveBeenCalled()
 await click(button('Create avatar'))
 expect(api.scan.mock.calls[0][0]).toEqual([photo])
 expect(files()).toHaveLength(0)
 expect(node.querySelector('[data-testid=body-preview]')).toBeTruthy()
 expect(api.views).not.toHaveBeenCalled()
 expect(consent().checked).toBe(false)
 await click(button('Save on this device'))
 expect(api.save).toHaveBeenCalledWith('test',expect.objectContaining({enabled:false,body:'classic'}))
 expect(api.selectCareer).not.toHaveBeenCalled()
 await click(button('Photos'))
 await click(button('Back to preview'))
 expect(api.scan).toHaveBeenCalledTimes(1)
 await click(button('Customize'))
 expect(api.views).toHaveBeenCalledTimes(1)
 expect(node.querySelectorAll('.tpg-studio-angles img')).toHaveLength(4)
 await click(consent())
 await click(button('Save on this device'))
 expect(api.selectCareer).toHaveBeenCalledTimes(1)
})

it('retains the front file when adding angles, but clears incompatible layouts and withdrawn consent',async()=>{
 await click(consent())
 await choose()
 const mode=async name=>{await click(button('More photo options')||button('Change photo format'));await click(button(name))}
 await mode('Separate photos')
 expect(files()).toHaveLength(4)
 expect(node.querySelectorAll('.tpg-studio-photos img')).toHaveLength(1)
 expect(button('Create avatar').disabled).toBe(true)
 await mode('Front only')
 expect(button('Create avatar').disabled).toBe(false)
 await click(consent())
 expect(button('Create avatar')).toBeUndefined()
 await click(consent())
 await choose()
 await mode('Collage')
 expect(files()).toHaveLength(1)
 expect(button('Create avatar').disabled).toBe(true)
 await mode('AI reference sheet')
 expect(consent().checked).toBe(false)
 expect(api.scan).not.toHaveBeenCalled()
})
