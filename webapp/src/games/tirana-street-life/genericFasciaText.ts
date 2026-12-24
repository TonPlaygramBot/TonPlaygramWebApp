// Fit only the existing, plain, single-cell fascia label. The Canvas atlas
// has a 256:48 logical aspect ratio; the physical sign may be quite different.
// Correct the glyph proportions before that texture is stretched onto it.
export function paintGenericFasciaText(ctx:CanvasRenderingContext2D,x:number,y:number,
  text:string,width:number,height:number):boolean{
  if(!text||![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return false;
  const aspect=width/height;
  // Keep the previous treatment for unusual tall/extra-wide plates.
  if(aspect<2||aspect>12)return false;
  const scale=(256/48)/aspect,available=240/scale;
  ctx.save();
  try{
    ctx.font='600 27px Arial';
    const measured=ctx.measureText(text).width;
    if(!(measured>0)||!Number.isFinite(measured))return false;
    let font=27*Math.min(1,available/measured);
    // Do not make a long name tiny just to force a single line.
    if(font<12)return false;
    ctx.font=`600 ${font}px Arial`;
    const actual=ctx.measureText(text).width;
    if(!Number.isFinite(actual)||actual<=0)return false;
    if(actual>available){
      font*=available/actual;
      if(font<12)return false;
      ctx.font=`600 ${font}px Arial`;
    }
    ctx.translate(x+128,y+24);
    ctx.scale(scale,1);
    ctx.textAlign='center';ctx.textBaseline='middle';
    // No maxWidth compression; proportionate font scaling already fits.
    ctx.fillText(text,0,0);
    return true;
  }finally{ctx.restore();}
}
