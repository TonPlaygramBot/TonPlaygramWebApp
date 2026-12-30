// @vitest-environment node
import {expect,it} from 'vitest'
import {bodyPhotoMask} from './bodyPhotoMask'
import {reviewBodySilhouettes} from './bodySilhouette'
function picture(kind:'flat'|'gradient'|'alpha'|'clutter',tone:number){
 const w=240,h=360,rgba=new Uint8ClampedArray(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=4*(y*w+x),body=y>20&&y<340&&Math.abs(x-120)<(y<55?15:y<205?44:26)
  const background=kind==='gradient'?160+x*.28+y*.03:kind==='clutter'&&x<30&&y%24<12?60:220
  rgba.set([body?tone:background,body?tone*.75:background,body?tone*.6:background,kind==='alpha'&&!body?0:255],i)
 }
 return {w,h,rgba}
}
it.each(['flat','gradient','alpha'] as const)('extracts a bounded clothed projection from a controlled %s photo',kind=>{
 const {w,h,rgba}=picture(kind,82)
 const mask=bodyPhotoMask(rgba,w,h)!
 expect(mask).not.toBeNull()
 const r=reviewBodySilhouettes({front:mask,right:mask,back:mask,left:mask})
 expect(r.views.front.status).toBe('usable')
 expect(r.completeProjectionReview).toBe(true)
})
it('rejects a cluttered margin and invalid dimensions instead of pretending to scan',()=>{
 const {w,h,rgba}=picture('clutter',82)
 expect(bodyPhotoMask(rgba,w,h)).toBeNull()
 expect(bodyPhotoMask(rgba,700,h)).toBeNull()
})
