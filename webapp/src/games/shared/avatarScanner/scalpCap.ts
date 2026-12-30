import {BufferGeometry,Float32BufferAttribute} from 'three'

type Point={x:number,y:number,sourceX:number,sourceY:number}
/** Separate planar UV island at the occiput. The old meridian UV
 * singularity at the rear pole pulled in heavily downsampled scanlines.
 * This remaps only the rear cap and retains the original geometry/normals;
 * the duplicated boundary is a UV seam, not a geometric discontinuity. */
export function unwrapScalpCap(geometry:BufferGeometry,cols:number,rows:number,pixels:Uint8ClampedArray,width:number,height:number){
 const start=38,stride=cols+1,position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),oldUV=geometry.getAttribute('uv'),index=geometry.getIndex()
 if(rows<=start||width!==1024||height!==512||position.count!==stride*(rows+1)||!normal||!oldUV||!index||pixels.length!==width*height*4)return
 let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity
 for(let k=start*stride;k<position.count;k++){loX=Math.min(loX,position.getX(k));hiX=Math.max(hiX,position.getX(k));loY=Math.min(loY,position.getY(k));hiY=Math.max(hiY,position.getY(k))}
 const span=Math.max(hiX-loX,hiY-loY)
 if(!Number.isFinite(span)||span<10||span>200)return
 const size=height,scale=(size-40)/span,cx=(loX+hiX)*.5,cy=(loY+hiY)*.5
 const points:Point[]=[]
 for(let k=start*stride;k<position.count;k++){
  points.push({x:(width-1)*.5+(position.getX(k)-cx)*scale,y:height+(height-1)*.5-(position.getY(k)-cy)*scale,sourceX:(k%stride)/cols*(width-1),sourceY:Math.floor(k/stride)/rows*(height-1)})
 }
 const capTriangles:number[][]=[],allCapIndices:number[][]=[],mainIndices:number[]=[]
 let winding=0
 for(let i=0;i<index.count;i+=3){
  const ids=[index.getX(i),index.getX(i+1),index.getX(i+2)]
  if(ids.some(k=>k<start*stride)){mainIndices.push(...ids);continue}
  allCapIndices.push(ids)
  const [a,b,c]=ids.map(k=>points[k-start*stride])
  const signed=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
  if(Math.abs(signed)<1e-7)continue
  const sign=Math.sign(signed)
  if(winding&&winding!==sign)return // folded projected patch, keep original chart
  winding=sign;capTriangles.push(ids)
 }
 if(!capTriangles.length)return
 const atlas=new Uint8ClampedArray(width*height*8);atlas.set(pixels)
 // Fill the unused chart with the mean posterior color. Pull edge colors
 // into the closest gutter below so minification never samples black.
 const sx=Math.round(width*.5),sy=Math.round(height*.9),seed=(sy*width+sx)*4
 for(let k=width*height*4;k<atlas.length;k+=4){atlas[k]=pixels[seed];atlas[k+1]=pixels[seed+1];atlas[k+2]=pixels[seed+2];atlas[k+3]=255}
 const mask=new Uint8Array(width*height)
 function sample(x:number,y:number,off:number){
  x=Math.max(0,Math.min(width-1,x));y=Math.max(0,Math.min(height-1,y))
  const ix=Math.min(width-2,Math.floor(x)),iy=Math.min(height-2,Math.floor(y)),dx=x-ix,dy=y-iy
  for(let c=0;c<3;c++){
   const a=pixels[(iy*width+ix)*4+c],b=pixels[(iy*width+ix+1)*4+c],d=pixels[((iy+1)*width+ix)*4+c],e=pixels[((iy+1)*width+ix+1)*4+c]
   atlas[off+c]=(a+(b-a)*dx)*(1-dy)+(d+(e-d)*dx)*dy
  }
  atlas[off+3]=255
 }
 for(const ids of capTriangles){
  const [a,b,c]=ids.map(k=>points[k-start*stride])
  const dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y,d=dx*ey-dy*ex
  const left=Math.max(1,Math.floor(Math.min(a.x,b.x,c.x))),right=Math.min(width-2,Math.ceil(Math.max(a.x,b.x,c.x)))
  const top=Math.max(height+1,Math.floor(Math.min(a.y,b.y,c.y))),bottom=Math.min(2*height-2,Math.ceil(Math.max(a.y,b.y,c.y)))
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const u=((x-a.x)*ey-(y-a.y)*ex)/d,v=((y-a.y)*dx-(x-a.x)*dy)/d
   if(u<-.001||v<-.001||u+v>1.001)continue
   const k=(y-height)*width+x;mask[k]=1
   sample(a.sourceX+u*(b.sourceX-a.sourceX)+v*(c.sourceX-a.sourceX),a.sourceY+u*(b.sourceY-a.sourceY)+v*(c.sourceY-a.sourceY),(y*width+x)*4)
  }
 }
 // Expand the valid chart by 12 pixels using local nearest-neighbour
 // padding. Atlas pixels never become another person's raw photo.
 let filled=mask
 for(let pass=0;pass<12;pass++){
  const next=filled.slice()
  for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
   const k=y*width+x;if(filled[k])continue
   const near=filled[k-1]?k-1:filled[k+1]?k+1:filled[k-width]?k-width:filled[k+width]?k+width:-1
   if(near<0)continue
   const to=4*(height*width+k),from=4*(height*width+near)
   atlas.set(atlas.subarray(from,from+4),to);next[k]=1
  }
  filled=next
 }
 const p=Array.from(position.array),n=Array.from(normal.array),uv:number[]=[]
 for(let k=0;k<position.count;k++){
  if(k<=(start+1)*stride-1)uv.push(oldUV.getX(k),.5+.5*oldUV.getY(k))
  else {const q=points[k-start*stride];uv.push(q.x/(width-1),1-q.y/(height*2-1))}
 }
 const replacement=new Map<number,number>()
 for(let k=start*stride;k<(start+1)*stride;k++){
  const id=p.length/3,q=points[k-start*stride]
  replacement.set(k,id);p.push(position.getX(k),position.getY(k),position.getZ(k));n.push(normal.getX(k),normal.getY(k),normal.getZ(k))
  uv.push(q.x/(width-1),1-q.y/(height*2-1))
 }
 const newIndex=[...mainIndices,...allCapIndices.flatMap(ids=>ids.map(k=>replacement.get(k)??k))]
 geometry.setAttribute('position',new Float32BufferAttribute(p,3));geometry.setAttribute('normal',new Float32BufferAttribute(n,3));geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));geometry.setIndex(newIndex)
 return atlas
}
