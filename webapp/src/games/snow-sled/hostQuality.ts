export type SnowQualityMode='standard'|'reduced'|'constrained';
export function snowPixelRatio(quality:SnowQualityMode,width:number,height:number,dpr=1){
 const device=Number.isFinite(dpr)&&dpr>0?dpr:1;
 return Math.min(quality==='constrained'?.62:quality==='reduced'?.8:1.5,device,Math.sqrt(2_000_000/Math.max(1,width*height)));
}
/** Use a measured window, not an initial shader compilation spike or device model. */
export class SnowFrameQuality {
 private frames=0;private slow=0;private wall=0;
 constructor(public quality:SnowQualityMode){}
 observe(realSeconds:number){
  if(this.quality==='constrained'||!Number.isFinite(realSeconds)||realSeconds<=0)return false;
  this.frames++;this.wall+=Math.min(realSeconds,.5);
  if(realSeconds>(this.quality==='reduced'?.10:.037))this.slow++;
  if(this.frames<12||(this.wall<2&&this.frames<60))return false;
  const reduce=this.slow>this.frames*.45;
  this.frames=this.slow=this.wall=0;if(reduce)this.quality=this.quality==='standard'?'reduced':'constrained';return reduce;
 }
}
export function visibleCountdown(remaining:number,realSeconds:number,hasRenderedFirst:boolean){
 if(!hasRenderedFirst||!Number.isFinite(realSeconds)||realSeconds<=0)return remaining;
 return Math.max(0,remaining-realSeconds);
}
