import type {Point} from './portrait'

export const ORAL_REFERENCE_PANELS=['Natural smile','Open A','Upper teeth · slight upward tilt','Lower teeth · slight downward tilt','Tongue gently extended','L · tongue tip raised','TH / DH · tongue tip visible','F / V · lip meets upper teeth'] as const
export const ORAL_REFERENCE_PROMPT=`Create ONE photorealistic high-resolution reference sheet of exactly 4 equal columns × 2 equal rows (2:1 landscape), using the attached authorized photograph and matching neutral head sheet. Show the SAME person in every tile at identical scale, with eyes, nose, full lips, ears, jaw and neck visible. Neutral diffuse front lighting, plain light grey background, sharp facial details; no borders, gaps, labels, overlap, perspective distortion or cropping. Preserve the person's face, individual jaw shape, lip contours, skin, hair and clothing.
Top row, left to right: 1 natural smile showing the upper and lower teeth when naturally visible; 2 relaxed open A vowel showing both rows of teeth and tongue naturally; 3 head tilted back slightly (about 10°), mouth open with upper visible teeth and palate; 4 head tilted down slightly (about 10°), mouth open showing lower teeth.
Bottom row, left to right: 5 tongue gently extended; 6 tongue tip lifted behind upper teeth as in L; 7 tongue tip gently between front teeth as in TH/DH; 8 F/V articulation, lower lip touching upper teeth.
Avoid exaggerated expressions, forced jaw opening, artificial dental symmetry and retouching. Use the highest available resolution, ideally at least 3072 × 1536. If anatomy is not visible in the original photographs it cannot be inferred accurately; AI-generated views estimate unseen anatomy. Real, consented views are preferred for accurate dental or tongue appearance.`
type Panel=typeof ORAL_REFERENCE_PANELS[number]
type XY={x:number;y:number}
export type OralFrame={points:Point[];width:number;height:number;pixels?:Uint8ClampedArray}
export type OralPanelEvidence={panel:Panel;status:'measured'|'limited'|'rejected';apertureRatio?:number;apparentLightNeutral?:number;apparentWarmPink?:number;sampleCount?:number;reason:string}
export type OralEvidence={source:'captured'|'generated'|'unknown';panels:OralPanelEvidence[]}
const upper=[78,191,80,81,82,13,312,311,310,415,308]
const lower=[78,95,88,178,87,14,317,402,318,324,308]
const dist=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y)
const inside=(x:number,y:number,poly:XY[])=>{
 let yes=false
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j]
  if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)yes=!yes
 }
 return yes
}
function segmentDistance(x:number,y:number,a:XY,b:XY){
 const dx=b.x-a.x,dy=b.y-a.y
 const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/Math.max(1e-8,dx*dx+dy*dy)))
 return Math.hypot(x-a.x-t*dx,y-a.y-t*dy)
}
const round=(n:number)=>Math.round(n*1000)/1000
/** The detector provides a 2D lip opening, not a model of teeth, tongue or jaw.
 * Restrict color sampling to the interior, avoiding the ambiguous lip border.
 * Return coarse numeric evidence only. Never copy or persist source pixels. */
export function measureOralFrame(frame:OralFrame|null,panel:Panel):OralPanelEvidence{
 const reject=(reason:string):OralPanelEvidence=>({panel,status:'rejected',reason})
 if(!frame)return reject('Exactly one clearly visible face is required.')
 const {points,width,height,pixels}=frame
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<100||height<100||width>2048||height>2048||points.length<468||[33,263,1,...upper,...lower].some(i=>{const p=points[i];return !p||![p.x,p.y,p.z].every(Number.isFinite)||p.x<0||p.x>1||p.y<0||p.y>1}))return reject('Insufficient or invalid landmarks.')
 const p=points.map(q=>({x:q.x*width,y:q.y*height}))
 const a=p[33],b=p[263],eyeSpan=dist(a,b)
 const angle=Math.atan2(b.y-a.y,b.x-a.x),c=Math.cos(angle),s=Math.sin(angle)
 if(eyeSpan<45||Math.abs(angle)>.25||Math.abs(points[33].z-points[263].z)*width/eyeSpan>.35)return reject('Face too small, rotated or foreshortened for reliable lip measurement.')
 const xrel=(q:XY)=>((q.x-a.x)*c+(q.y-a.y)*s)
 const yrel=(q:XY)=>((q.y-a.y)*c-(q.x-a.x)*s)
 if(Math.abs(xrel(p[1])/eyeSpan-.5)>.23)return reject('Use a nearly frontal face with both eyes visible.')
 const lipWidth=dist(p[78],p[308]),gap=yrel(p[14])-yrel(p[13])
 if(lipWidth<20||lipWidth/eyeSpan<.18||lipWidth/eyeSpan>.9||gap < -2||gap>lipWidth*1.3)return reject('Lip landmarks are too small or inconsistent.')
 const apertureRatio=round(Math.min(1,Math.max(0,gap/lipWidth)))
 const limited=(reason:string,sampleCount=0):OralPanelEvidence=>({panel,status:'limited',apertureRatio,sampleCount,reason})
 if(gap<5||apertureRatio<.035)return limited('Opening too narrow for reliable interior color sampling.')
 if(!pixels||pixels.length!==width*height*4)return limited('Lip aperture measured; matching pixel data unavailable.')
 const poly=[...upper,...lower.slice(1,-1).reverse()].map(i=>p[i])
 const minX=Math.max(0,Math.ceil(Math.min(...poly.map(q=>q.x)))),maxX=Math.min(width-1,Math.floor(Math.max(...poly.map(q=>q.x))))
 const minY=Math.max(0,Math.ceil(Math.min(...poly.map(q=>q.y)))),maxY=Math.min(height-1,Math.floor(Math.max(...poly.map(q=>q.y))))
 // At most 4096 candidate locations per tile.
 let step=Math.max(1,Math.ceil(Math.sqrt((maxX-minX+1)*(maxY-minY+1)/4096)))
 while((Math.floor((maxX-minX)/step)+1)*(Math.floor((maxY-minY)/step)+1)>4096)step++
 const inset=Math.max(1,Math.min(3,gap*.12))
 let n=0,light=0,warm=0
 for(let y=minY;y<=maxY;y+=step)for(let x=minX;x<=maxX;x+=step){
  if(!inside(x+.5,y+.5,poly)||poly.some((q,i)=>segmentDistance(x+.5,y+.5,q,poly[(i+1)%poly.length])<inset))continue
  const o=(y*width+x)*4,r=pixels[o],g=pixels[o+1],b=pixels[o+2]
  if(pixels[o+3]<245)continue
  n++
  const l=(r*0.2126+g*.7152+b*.0722)
  // Coarse image colors only, not semantic regions. Shadows, tint, lipstick
  // and highlights can alter both classes, so do not label these as anatomy.
  if(l>=135&&Math.min(r,g,b)>=105&&Math.max(r,g,b)-Math.min(r,g,b)<=43)light++
  else if(l>=60&&l<=205&&r-g>=18&&r-b>=12&&r>=1.16*g)warm++
 }
 if(n<30)return limited('Too few interior samples after excluding lip borders.',n)
 return {panel,status:'measured',apertureRatio,apparentLightNeutral:round(light/n),apparentWarmPink:round(warm/n),sampleCount:n,reason:'2D aperture and apparent color fractions only; oral structures and pose are not reconstructed or verified.'}
}
/** Decode and evaluate the eight equal tiles with the same bundled local
 * detector as the neutral scanner. Only bounded summary statistics escape. */
export async function scanOralEvidence(file:Blob,progress:(message:string)=>void=()=>{},signal?:AbortSignal,source:OralEvidence['source']='unknown'):Promise<OralEvidence>{
 const checkpoint=()=>{if(signal?.aborted)throw Error('Oral reference analysis cancelled.')}
 checkpoint()
 const {decodePhoto}=await import('./scan'),{sheet}=await import('./portrait')
 const image=await decodePhoto(file,4096)
 let detector:Awaited<ReturnType<typeof import('./detect').session>>|undefined
 try{
  if(image.width/image.height<1.8||image.width/image.height>2.2||Math.min(image.width/4,image.height/2)<200)throw Error('Use a horizontal 4 × 2 oral sheet with eight equally sized close-up tiles.')
  detector=await(await import('./detect')).session()
  const panels:OralPanelEvidence[]=[]
  for(let i=0;i<8;i++){
   checkpoint();progress('Checking oral panel '+(i+1)+' of 8…')
   const x0=Math.round(image.width*(i%4)/4),x1=Math.round(image.width*(i%4+1)/4),y0=Math.round(image.height*Math.floor(i/4)/2),y1=Math.round(image.height*(Math.floor(i/4)+1)/2)
   const w=x1-x0,h=y1-y0,scale=Math.min(1,1280/Math.max(w,h))
   const tile=sheet(Math.round(w*scale),Math.round(h*scale))
   try{
    const ctx=tile.getContext('2d',{willReadFrequently:true})!
    ctx.drawImage(image,x0,y0,w,h,0,0,tile.width,tile.height)
    await new Promise(resolve=>setTimeout(resolve,0));checkpoint()
    const faces=await detector.detect(tile);checkpoint()
    panels.push(measureOralFrame(faces.length===1?{points:faces[0],width:tile.width,height:tile.height,pixels:ctx.getImageData(0,0,tile.width,tile.height).data}:null,ORAL_REFERENCE_PANELS[i]))
   }catch(e){checkpoint();panels.push({panel:ORAL_REFERENCE_PANELS[i],status:'rejected',reason:'This tile could not be analyzed.'})}finally{tile.width=tile.height=1}
  }
  checkpoint()
  return {source,panels}
 }finally{detector?.dispose();image.width=image.height=1}
}
