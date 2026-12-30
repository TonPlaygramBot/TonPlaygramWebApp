import {act,createElement} from 'react'
import {createRoot} from 'react-dom/client'
import {BoxGeometry,Group,Mesh} from 'three'
import {expect,test,vi} from 'vitest'
import {captureReview} from './captureReview'
import HeadInspector from './HeadInspector'

vi.mock('three',async importOriginal=>({
 ...await importOriginal<typeof import('three')>(),
 WebGLRenderer:class {
  domElement=document.createElement('canvas')
  setPixelRatio(){} render(){} dispose(){} forceContextLoss(){}
 }
}))

const scan={
 indices:[3,0,2],angles:[-35,1,32],pixels:[270,319,284],depthChange:1,rear:true,
 blend:{left:.06,right:.14},neckViews:{front:true,left:true,right:false,rear:true}
}

test('head angle controls identify the original collage panel and separate face blend from neck sampling',()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true)
 const audio=vi.fn()
 vi.stubGlobal('Audio',audio)
 const neck={rear:true,width:1,contour:[1,1,1],rgb:[]}
 const capture=captureReview({scan,neck},1)
 const head=new Group().add(new Mesh(new BoxGeometry()))
 const node=document.createElement('div'),root=createRoot(node)
 const read=()=>node.querySelector('.tpg-map-check')?.textContent
 const angle=(name:string)=>node.querySelector<HTMLButtonElement>('button[aria-label="'+name+'"]')!
 try{
  act(()=>root.render(createElement(HeadInspector,{head,capture})))
  expect(audio).not.toHaveBeenCalled()
  expect(node.querySelector('[aria-label="Albanian voice preview"]')).toBeNull()
  expect(node.querySelector('[aria-label="Facial expressions"]')).toBeTruthy()
  expect(read()).toMatch(/Front · Panel 1.*319 px/)
  act(()=>angle('Left').click())
  expect(read()).toMatch(/Left · Panel 4.*6.0%.*Neck texture sampled.*Less than half/)
  act(()=>angle('Right').click())
  expect(read()).toMatch(/Right · Panel 3.*14.0%.*No neck texture.*below the ear/)
  act(()=>angle('Back').click())
  expect(read()).toMatch(/Back · Panel 2.*Neck texture sampled/)
  expect(node.querySelectorAll('[data-retake]')).toHaveLength(2)
  act(()=>root.render(createElement(HeadInspector,{head})))
  expect(read()).toBeUndefined()
  expect(node.querySelector('[data-retake]')).toBeNull()
 }finally{act(()=>root.unmount());vi.unstubAllGlobals()}
})

test('missing neck outline prompts a front or rear retake without blaming untested profiles',()=>{
 const neckViews={front:false,left:false,right:false,rear:false}
 const review=captureReview({scan:{...scan,indices:[1,2,0],neckViews,blend:{left:.12,right:.14}}})!
 expect(review.Front.source).toBe('Photo 3')
 expect(review.Front.retake).toMatch(/chin/)
 expect(review.Back.retake).toMatch(/nape/)
 expect(review.Right.retake).toBeUndefined()
 expect(review.Left.detail).not.toMatch(/neck/i)
 const single=captureReview({scan:{...scan,indices:[0],angles:[0],pixels:[319],rear:false,neckViews,blend:{left:0,right:0}}})!
 for(const check of [single.Left,single.Right,single.Back]){
  expect(check.source).toBe('Estimated')
  expect(check.retake).toBeUndefined()
 }
 expect(captureReview({})).toBeUndefined()
})

test('reports the sampled ear independently of cheek coverage and the input order',()=>{
 const pose={...scan,blend:{left:.14,right:.12}}
 const ear={height:62,centerY:-20,flare:14,lobe:.5,breadth:30,setback:10,
  tones:new Uint8ClampedArray(),oblique:false,outline:[]}
 const left={...ear,oblique:true,detail:new Uint8Array(64*96*4)}
 const review=captureReview({scan:pose,ears:{left,right:ear}},1)!
 expect(review.Left.source).toBe('Panel 4')
 expect(review.Left.detail).toContain('Ear texture sampled')
 expect(review.Left.retake).toBeUndefined()
 expect(review.Right.source).toBe('Panel 3')
 expect(review.Right.detail).toContain('Ear from front')
 expect(review.Right.retake).toContain('tip to lobe')
 const missing=captureReview({scan:pose,ears:{left}})!
 expect(missing.Right.detail).toContain('Ear estimated')
 expect(missing.Right.retake).toContain('front and side')
 expect(JSON.stringify(review)).not.toContain('tones')
})
