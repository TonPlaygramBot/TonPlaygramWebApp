import {MathUtils} from 'three'
const luminance=(rgb:ArrayLike<number>)=>.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]
const distance=(a:ArrayLike<number>,b:ArrayLike<number>)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
/** Conservative material separation from the subject's own sampled palette.
 * When observed hair overlaps observed skin (including light hair/skin,
 * shadows and low contrast), abstain instead of guessing a hairline. */
export function observedHairConfidence(rgb:ArrayLike<number>,hair:ArrayLike<number>,skin:ArrayLike<number>){
 const h=luminance(hair),s=luminance(skin),v=luminance(rgb)
 const contrast=s-h
 if(!Number.isFinite(h+s+v)||contrast<35||distance(hair,skin)<55)return 0
 const hairDistance=distance(rgb,hair),skinDistance=distance(rgb,skin)
 return MathUtils.smoothstep(contrast,35,75)*
  MathUtils.smoothstep((s-v)/contrast,.50,.78)*
  MathUtils.smoothstep(skinDistance-hairDistance,18,58)
}
