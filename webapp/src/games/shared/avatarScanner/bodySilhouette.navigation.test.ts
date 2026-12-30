import {expect,test} from 'vitest'
import {BODY_DIRECTIONS,reviewBodySilhouettes,type BodyMask,type BodyMasks} from './bodySilhouette'

// Deliberately artificial masks. These test observation math and rejection,
// not an actual captured person, segmentation quality or 3D likeness.
function silhouette(height=200,bodyWidth=.24,encoding=1):BodyMask{
 const width=Math.round(height*.8)+30,h=height+30,data=new Uint8Array(width*h)
 const points=[[0,.025],[.045,.105],[.1,.095],[.145,.05],[.21,bodyWidth],
  [.37,bodyWidth],[.48,bodyWidth*.86],[.55,bodyWidth*.97],[.61,bodyWidth*.9],
  [.86,bodyWidth*.7],[.98,.11],[1,.09]]
 for(let y=0;y<height;y++){
  const p=y/(height-1),j=points.findIndex(([position])=>position>=p)
  const [a,aw]=points[Math.max(0,j-1)],[b,bw]=points[j]
  const ratio=a===b?aw:aw+(bw-aw)*(p-a)/(b-a)
  const n=Math.max(1,Math.round(height*ratio)),x=Math.floor((width-n)/2)
  for(let i=x;i<x+n;i++)data[(y+15)*width+i]=encoding
 }
 return {width,height:h,data}
}
const set=(front=.24,side=.15,height=200):BodyMasks=>({
 front:silhouette(height,front),back:silhouette(height,front,255),
 left:silhouette(height,side),right:silhouette(height,side,255)
})

test('four views produce scale-normalized bounded silhouette spans, not anatomy',()=>{
 const review=reviewBodySilhouettes(set())
 expect(review.completeProjectionReview).toBe(true)
 expect(review.stations).toHaveLength(4)
 expect(review.stations[0].width).toEqual({status:'observed',ratio:.24})
 expect(review.stations[0].depth).toEqual({status:'observed',ratio:.15})
 const scaled=reviewBodySilhouettes(set(.24,.15,400))
 expect(scaled.completeProjectionReview).toBe(true)
 for(let i=0;i<4;i++){
  const a=review.stations[i].width,b=scaled.stations[i].width
  if(a.status!=='observed'||b.status!=='observed')throw Error('not observed')
  expect(Math.abs(a.ratio-b.ratio)).toBeLessThan(.006)
 }
 // Different body envelopes remain measurably distinct.
 const broad=reviewBodySilhouettes(set(.34,.23))
 expect(broad.completeProjectionReview).toBe(true)
 expect(broad.stations[0].width).toEqual({status:'observed',ratio:.34})
 expect(broad.stations[0].depth).toEqual({status:'observed',ratio:.23})
 const narrow=reviewBodySilhouettes(set(.17,.11))
 expect(narrow.completeProjectionReview).toBe(true)
 expect(narrow.stations[0].width).toEqual({status:'observed',ratio:.17})
 expect(narrow.stations[0].depth).toEqual({status:'observed',ratio:.11})
 expect(JSON.stringify(review)).not.toMatch(/"data"|"landmarks"|"pixels"/)
})

test('missing view never manufactures a body-spanning measurement',()=>{
 const masks=set();delete masks.back
 const review=reviewBodySilhouettes(masks)
 expect(review.completeProjectionReview).toBe(false)
 expect(review.views.back.status).toBe('missing')
 for(const {width,depth} of review.stations){
  expect(width).toEqual({status:'unseen',reason:'missing-view'})
  expect(depth.status).toBe('observed')
 }
})

test('opposing silhouettes with incompatible widths fail closed',()=>{
 const masks=set();masks.back=silhouette(200,.36)
 const review=reviewBodySilhouettes(masks)
 expect(review.completeProjectionReview).toBe(false)
 expect(review.views.back.status).toBe('usable')
 for(const {width,depth} of review.stations){
  expect(width).toEqual({status:'ambiguous',reason:'inconsistent-opposite-views'})
  expect(depth.status).toBe('observed')
 }
})

test('fragmented masks, clipped boundaries, malformed masks and low resolution are rejected',()=>{
 const disconnected=silhouette()
 disconnected.data[4*disconnected.width+4]=1
 const clipped=silhouette()
 // Translate whole outline until its top is at the frame edge.
 clipped.data.copyWithin(0,15*clipped.width)
 clipped.data.fill(0,(clipped.height-15)*clipped.width)
 const malformed=silhouette()
 malformed.data[0]=128
 const tooSmall=silhouette(80)
 const masks={front:disconnected,right:clipped,back:malformed,left:tooSmall}
 const review=reviewBodySilhouettes(masks)
 expect(review.completeProjectionReview).toBe(false)
 expect(BODY_DIRECTIONS.map(d=>review.views[d].reason)).toEqual([
  'fragmented-outline','clipped-outline','invalid-mask','insufficient-resolution'
 ])
 for(const {width,depth} of review.stations){
  expect(width.status).toBe('unseen')
  expect(depth.status).toBe('unseen')
 }
})

test('absence, invalid array sizes, oversized input and mixed mask encodings fail safely',()=>{
 expect(reviewBodySilhouettes({}).views.front.reason).toBe('missing-view')
 const empty={width:200,height:200,data:new Uint8Array(40_000)}
 expect(reviewBodySilhouettes({front:empty}).views.front.reason).toBe('empty-mask')
 const badSize={width:200,height:200,data:new Uint8Array(1)}
 expect(reviewBodySilhouettes({front:badSize}).views.front.reason).toBe('invalid-mask')
 expect(reviewBodySilhouettes({front:{...badSize,width:3000}}).views.front.reason).toBe('invalid-mask')
 const mixed=silhouette()
 mixed.data[mixed.data.findIndex(v=>v===1)]=255
 expect(reviewBodySilhouettes({front:mixed}).views.front.reason).toBe('invalid-mask')
})

test('a connected outline with a split band marks that station ambiguous, not filled',()=>{
 const front=silhouette(),center=Math.floor(front.width/2)
 // Narrow local hole leaves both sides connected above and below.
 for(let y=85;y<90;y++)for(let x=center-2;x<=center+2;x++)front.data[y*front.width+x]=0
 const review=reviewBodySilhouettes({...set(),front})
 expect(review.views.front.status).toBe('usable')
 expect(review.completeProjectionReview).toBe(false)
 expect(review.stations[1].width).toEqual({status:'ambiguous',reason:'ambiguous-band'})
 expect(review.stations[0].width.status).toBe('observed')
 expect(review.stations[2].width.status).toBe('observed')
})
