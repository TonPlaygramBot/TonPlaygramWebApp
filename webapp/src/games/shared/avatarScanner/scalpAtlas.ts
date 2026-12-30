// A rectangular UV unwrap makes a full texture row converge at one
// point behind the head. Its unbounded derivative pulls in coarse mip
// levels, leaving a visible star even on a sharply photographed nape.
// Taper the last twelve rings to a triangle, including the colour data.
// Keep the first 38 rows of the mesh unchanged for the neck attachment.
export function taperScalpAtlas(uv:number[],cols:number,rows:number,
 pixels:Uint8ClampedArray,width:number,height:number){
 const start=38
 if(rows<=start)return
 const radius=(v:number)=>Math.min(1,(1-v)*rows/(rows-start))
 for(let j=start+1;j<=rows;j++){
  const span=radius(j/rows)
  for(let i=0;i<=cols;i++){
   const k=2*(j*(cols+1)+i)
   uv[k]=.5+(uv[k]-.5)*span
  }
 }
 const scanline=new Uint8ClampedArray(width*4)
 const center=(width-1)/2
 for(let j=Math.floor(height*start/rows);j<height;j++){
  const offset=j*width*4,span=radius((j+.5)/height)
  scanline.set(pixels.subarray(offset,offset+scanline.length))
  // The periphery repeats the two edge colours as padding for mipmaps.
  // The last row has no observed samples at the degenerate pole. Extend
  // the common near-pole colour rather than introducing a new hair tint.
  if(j===height-1){
   for(let c=0;c<3;c++){
    let sum=0
    for(let i=-4;i<=4;i++)sum+=pixels[offset+4*(Math.floor(center)+i-width)+c]
    for(let i=0;i<width;i++)pixels[offset+4*i+c]=sum/9
   }
   continue
  }
  for(let i=0;i<width;i++){
   const x=Math.max(0,Math.min(width-1,center+(i-center)/span))
   const left=Math.min(width-2,Math.floor(x)),t=x-left
   for(let c=0;c<3;c++){
    const a=4*left+c
    pixels[offset+i*4+c]=scanline[a]+t*(scanline[a+4]-scanline[a])
   }
  }
 }
}
