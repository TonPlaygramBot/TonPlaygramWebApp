import {reconstruct,type MultiSurface,type Photo} from './multiView'
import {sheet,type Point} from './portrait'
export async function decodePhoto(file:Blob,limit=2800){
 if(file.size>24*1024*1024)throw Error('Zgjidh një foto më të vogël se 24 MB.')
 if(!['image/jpeg','image/webp','image/png','image/heic','image/heif','image/avif',''].includes(file.type))throw Error('Zgjidh një foto JPG, PNG ose WebP.')
 const img=new Image(),url=URL.createObjectURL(file)
 try{
  img.src=url
  try{await img.decode()}catch{throw Error('Fotoja nuk hapet në këtë shfletues. Provo JPG ose PNG.')}
  const ratio=Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight))
  const c=sheet(Math.round(img.naturalWidth*ratio),Math.round(img.naturalHeight*ratio))
  const ctx=c.getContext('2d',{willReadFrequently:true})!
  ctx.drawImage(img,0,0,c.width,c.height);return c
 }finally{URL.revokeObjectURL(url);img.removeAttribute('src')}
}
type Progress=(message:string)=>void
const yieldPaint=()=>new Promise(resolve=>setTimeout(resolve,30))
const release=(c:HTMLCanvasElement)=>{c.width=c.height=1}
export async function scanSet(files:Blob[],progress:Progress):Promise<MultiSurface>{
 if(files.length!==3)throw Error('Skanimi kërkon tri foto.')
 const multi=true
 progress('Po përgatis analizën…')
 let session:Awaited<ReturnType<typeof import('./detect').session>>
 try{session=await(await import('./detect')).session()}
 catch{throw Error('Modelet e analizës nuk u hapën. Provo përsëri me Chrome ose Safari.')}
 const photos:Photo[]=[]
 try{
  for(let i=0;i<(multi?3:1);i++){
   progress(multi?'Po analizoj foton '+(i+1)+' nga 3…':'Po analizoj foton…')
   await yieldPaint()
   let image:HTMLCanvasElement|undefined,reduced:HTMLCanvasElement|undefined
   try{
    const file=files[i]
    image=await decodePhoto(file,multi?2048:2800)
    const scale=Math.min(1,1280/Math.max(image.width,image.height))
    reduced=sheet(Math.max(1,Math.round(image.width*scale)),Math.max(1,Math.round(image.height*scale)))
    reduced.getContext('2d')!.drawImage(image,0,0,reduced.width,reduced.height)
    let faces:Point[][]
    try{faces=await session.detect(reduced)}catch{throw Error('Analiza nuk përfundoi. Provo një foto më të vogël ose rifresko faqen.')}
    if(!faces.length)throw Error('Nuk dallova fytyrë. Përdor një portret nga afër, ku duken të dy sytë.')
    if(faces.length>1)throw Error('Ka më shumë se një fytyrë. Zgjidh një foto ku je vetëm.')
    photos.push({image,points:faces[0],index:i})
   }catch(e){
    if(image)release(image)
    throw Error((multi?'Fotoja '+(i+1)+'. ':'')+(e instanceof Error?e.message:'Nuk u hap.'))
   }finally{if(reduced)release(reduced)}
  }
  progress(multi?'Po llogaris thellësinë nga tri kënde…':'Po ndërtoj fytyrën 3D…')
  await yieldPaint()
  return reconstruct(photos,progress)
 }finally{
  session.dispose()
  for(const p of photos)release(p.image)
 }
}
