import {inputPlan,photoBounds,type Collage} from './photoLayout'
import {reconstruct,type MultiSurface,type Photo} from './multiView'
import {sheet,type Point} from './portrait'
export async function decodePhoto(file:Blob,limit=2800){
 if(file.size>24*1024*1024)throw Error('Choose a photo smaller than 24 MB.')
 if(!['image/jpeg','image/webp','image/png','image/heic','image/heif','image/avif',''].includes(file.type))throw Error('Choose a JPG, PNG or WebP photo.')
 const img=new Image(),url=URL.createObjectURL(file)
 try{
  img.src=url
  try{await img.decode()}catch{throw Error('This browser cannot read the photo. Try JPG or PNG.')}
  if(!img.naturalWidth||!img.naturalHeight)throw Error('Invalid image.')
  const ratio=Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight),Math.sqrt(8000000/(img.naturalWidth*img.naturalHeight)))
  const c=sheet(Math.round(img.naturalWidth*ratio),Math.round(img.naturalHeight*ratio))
  const ctx=c.getContext('2d',{willReadFrequently:true})!
  ctx.drawImage(img,0,0,c.width,c.height);return c
 }finally{URL.revokeObjectURL(url);img.removeAttribute('src')}
}
type Progress=(message:string)=>void
const yieldPaint=()=>new Promise(resolve=>setTimeout(resolve,30))
const release=(c:HTMLCanvasElement)=>{c.width=c.height=1}
function crop(source:HTMLCanvasElement,collage:Collage,i:number){
 const {x,y,w,h}=photoBounds(source.width,source.height,collage.layout,i)
 const tile=sheet(w,h)
 tile.getContext('2d',{willReadFrequently:true})!.drawImage(source,x,y,w,h,0,0,w,h)
 return tile
}
export async function scanSet(files:Blob[],progress:Progress,collage?:Collage,signal?:AbortSignal):Promise<MultiSurface>{
 const plan=inputPlan(files.length,collage)
 const checkpoint=()=>{if(signal?.aborted)throw new Error('Scan cancelled.')}
 checkpoint()
 progress('Preparing local face analysis…')
 let session:Awaited<ReturnType<typeof import('./detect').session>>
 try{session=await(await import('./detect')).session()}
 catch{throw Error('Face analysis could not start. Try reloading the application.')}
 async function landmarks(image:HTMLCanvasElement){
  const scale=Math.min(1,1280/Math.max(image.width,image.height))
  const reduced=sheet(Math.max(1,Math.round(image.width*scale)),Math.max(1,Math.round(image.height*scale)))
  try{
   checkpoint()
   reduced.getContext('2d',{willReadFrequently:true})!.drawImage(image,0,0,reduced.width,reduced.height)
   return await session.detect(reduced)
  }catch{throw Error('Analysis failed. Try a smaller photograph.')}
  finally{release(reduced)}
 }
 const photos:Photo[]=[],profiles:Photo[]=[]
 let source:HTMLCanvasElement|undefined,rear:HTMLCanvasElement|undefined
 try{
  checkpoint()
  if(collage)source=await decodePhoto(files[0],4096)
  const frame=(i:number)=>source&&collage?crop(source,collage,i):decodePhoto(files[i],files.length===1?2800:1800)
  for(const i of plan.faces){
   progress('Checking view '+(photos.length+1)+' of '+plan.faces.length+'…')
   await yieldPaint();checkpoint()
   const image=await frame(i)
   try{
    const faces:Point[][]=await landmarks(image)
    if(!faces.length)throw Error('No face found. Keep both eyes visible and check the angle.')
    if(faces.length>1)throw Error('More than one face. Use a photo of just yourself.')
    photos.push({image,points:faces[0],index:i})
   }catch(e){
    release(image)
    throw Error('View '+(i+1)+'. '+(e instanceof Error?e.message:'Invalid image.'))
   }
  }
  for(const i of plan.profiles??[]){
   checkpoint();progress('Checking extra profile panel '+(i+1)+'…')
   const image=await frame(i)
   try{
    const faces=await landmarks(image)
    if(faces.length!==1)throw Error('Show one face at 55–60° with both eyes still visible.')
    profiles.push({image,points:faces[0],index:i})
   }catch(e){release(image);throw Error('Extra profile panel '+(i+1)+'. '+(e instanceof Error?e.message:'Invalid image.'))}
  }
  checkpoint()
  if(plan.rear!==null){
   progress('Checking the back of the head…')
   rear=await frame(plan.rear)
   // A rear view has no facial landmarks. Never paint a second face there.
   if((await landmarks(rear)).length)throw Error('A face is visible in the back view. Choose the panel showing the back of your head.')
  }
  progress(photos.length===1?'Estimating depth and side views…':'Aligning your views…')
  await yieldPaint();checkpoint()
  return reconstruct(photos,progress,rear,profiles)
 }finally{
  session.dispose()
  if(source)release(source)
  if(rear)release(rear)
  for(const p of [...photos,...profiles])release(p.image)
 }
}
