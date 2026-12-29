// A short-lived, bounded readback for detail inside a successful mask.
// All coordinates are in original image pixels. The first centre is (.5,.5).
export function sourcePatch(image:HTMLCanvasElement,centerX:number,centerY:number,width:number,height:number){
 if(![centerX,centerY,width,height].every(Number.isFinite))return
 width=Math.min(512,image.width,Math.ceil(width))
 height=Math.min(768,image.height,Math.ceil(height))
 if(width<2||height<2)return
 const x=Math.max(0,Math.min(image.width-width,Math.round(centerX-width*.5)))
 const y=Math.max(0,Math.min(image.height-height,Math.round(centerY-height*.5)))
 let data:Uint8ClampedArray
 try{
  const rgba=image.getContext('2d',{willReadFrequently:true})?.getImageData(x,y,width,height).data
  if(rgba?.length!==4*width*height)return
  data=rgba
 }catch{
  // A refused readback should not invalidate the existing lower resolution fit.
  return
 }
 function sample(px:number,py:number):[number,number,number]|undefined{
  px-=x+.5;py-=y+.5
  if(!(px>=0&&py>=0&&px<=width-1&&py<=height-1))return
  const col=Math.min(width-2,Math.floor(px)),row=Math.min(height-2,Math.floor(py))
  const p=4*(col+row*width),q=p+4*width
  if(Math.min(data[p+3],data[p+7],data[q+3],data[q+7])<=225)return
  const u=px-col,v=py-row
  const rgb:[number,number,number]=[0,0,0]
  for(let k=0;k<3;k++){
   const top=data[p+k]*(1-u)+data[p+4+k]*u
   const bottom=data[q+k]*(1-u)+data[q+4+k]*u
   rgb[k]=top*(1-v)+bottom*v
  }
  return rgb
 }
 return Object.assign(sample,{x,y,width,height})
}
