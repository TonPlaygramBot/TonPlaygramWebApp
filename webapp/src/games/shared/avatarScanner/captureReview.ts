import type {Direction} from './inspectionCamera'
import type {MultiSurface} from './multiView'

type Check={source:string, detail:string, retake?:string}
export type CaptureReview=Record<Direction,Check>

// Freeze the photo order and format at scan time. The editor can switch modes
// or re-style this head after releasing the files.
export function captureReview({scan,neck,ears}:Pick<MultiSurface,'scan'|'neck'|'ears'>,rearPanel?:number):CaptureReview|undefined{
 if(!scan?.indices||!scan.neckViews)return
 const {indices,neckViews,pixels,blend}=scan
 const source=(index:number)=>(rearPanel===undefined?'Photo ':'Panel ')+(index+1)
 const texture=(used:boolean)=>used?'Neck texture sampled':'No neck texture from this view'
 const front=indices.length===1?0:1
 function profile(side:'left'|'right',i:number):Check{
  if(indices.length===1)return {source:'Estimated',detail:'Add both side photos with 30–45° turns and both eyes visible.'}
  // Blend weights measure the contribution to the whole face texture.
  // Only compare the two views of this scan. There is no likeness score.
  const weak=blend[side]<blend[side==='left'?'right':'left']/2
  const share=(100*blend[side]).toFixed(1)+'% of face texture'
  // A usable cheek is not proof of a clear ear. Report the actual projection
  // without keeping the scan's texture buffers in the inspector state.
  const pinna=ears?.[side]
  const detail=[share]
  if(ears)detail.push(pinna?.detail?'Ear texture sampled':pinna?'Ear from front':'Ear estimated')
  if(neck)detail.push(texture(neckViews[side]))
  // Without a front or back neck outline the side photos were never tested.
  const missing=neck&&!neckViews[side]
  return {source:source(indices[i]),detail:detail.join(' · '),
   retake:weak?'Less than half the texture of the opposite side. Turn 30–45° in even light and keep the cheek and neck clear.':
    ears&&!pinna?'Show the full ear in the front and side photos against a plain wall.':
    pinna&&!pinna.detail?'Keep the ear visible from tip to lobe as you turn 30–45°.':
    missing?'Keep the neck uncovered from below the ear to the collar.':undefined}
 }
 return {
  Front:{source:source(indices[front]),detail:'Face height '+pixels[front]+' px · '+texture(neckViews.front),
   retake:neckViews.front?undefined:'Leave space below the chin and show the neck down to the collar.'},
  Left:profile('left',0),
  Right:profile('right',2),
  Back:scan.rear?{source:source(rearPanel??3),detail:texture(neckViews.rear),
   retake:neckViews.rear?undefined:'Move hair and clothing away from the nape and include the collar.'}:
   {source:'Estimated',detail:'Add a back photo with the nape visible down to the collar.'}
 }
}
