import {AI_COMPLETE_PANELS} from './aiReferencePrompt'
import {EXPRESSION_REFERENCE_PANELS} from './expressionEvidence'
import {ORAL_REFERENCE_PANELS} from './oralEvidence'

export const MASTER_REFERENCE_PANELS=[...AI_COMPLETE_PANELS,...EXPRESSION_REFERENCE_PANELS,...ORAL_REFERENCE_PANELS] as const
export const MASTER_REFERENCE_PROMPT=`TONPLAYGRAM AVATAR — ONE 28-VIEW REFERENCE IMAGE
Use my ONE attached authorized original photograph. Generate exactly ONE tall high-resolution photorealistic image with four equal columns and seven equal rows (28 square panels, width:height 4:7, ideally 4096 × 7168). No borders, labels, titles, gaps, watermark, overlap or cropping. Keep the same individual, original clothes and shoes, body proportions, visible face, skull, hair, ears, neck, skin texture, colors, lighting and neutral grey contrasting background. Use the largest supported native resolution; never claim upscaling creates observed detail.
Read left to right:
Row 1: Head front; head 35–45° left; head 35–45° right; back of head 180° (no face).
Row 2: Head 55–60° left (both eyes partly visible); head 55–60° right; rear-left 135°; rear-right 135° (near ear from behind and nape).
Row 3: Full body front A-pose; anatomical left side 90°; back 180°; anatomical right side 90°. Left means the subject’s anatomical left side is visible to the camera; right means the subject’s anatomical right side is visible, not the viewer’s left or right. Keep both hands and feet fully visible at equal scale.
Row 4: neutral frontal head; natural relaxed A vowel; E/I lips moderately spread; O/U lips rounded.
Row 5: M/B/P closed lips; F/V lower lip meeting top teeth; natural smile; closed-eye blink with neutral lips.
Row 6: Natural smile with visible teeth; relaxed open A; head tilted up slightly showing upper teeth; head tilted down slightly showing lower teeth.
Row 7: Tongue gently extended; tongue tip raised behind upper teeth (L); tongue tip between front teeth (TH/DH); F/V lip meeting upper teeth.
Rows 1–2 show complete crown, ears and neck to collar. Row 3 shows entire body. Rows 4–7 are matched close-up faces including eyes, nose and mouth; keep natural expression, jaw and pose. Use consistent eye-level camera and diffuse light; no beautification or invented jewelry. Preserve visible features from the supplied photo. Anything not visible, including unseen skull and body shape, teeth, tongue, clothes and expressions, is an estimate, not a real captured photograph. Real captured angles are preferred for precision. Return only the ONE 4 × 7 image, exactly in this order.`

const MAX_BYTES=24*1024*1024,MAX_IMAGE_PIXELS=32_000_000,MAX_BLOCK_PIXELS=8_000_000
const blocks=[{key:'neutral',start:0,rows:3},{key:'expression',start:3,rows:2},{key:'oral',start:5,rows:2}] as const
/** Split by rows before applying each existing scanner's image budget.
 * No tall canvas is ever allocated and no tile is independently stretched. */
export function masterReferenceBlocks(width:number,height:number){
 const ratio=(width/4)/(height/7)
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1200||height<2100||
    width>8192||height>8192||width*height>MAX_IMAGE_PIXELS||ratio<.9||ratio>1.1)
  throw Error('Use one 4 × 7 reference image with equal square panels (at least 1200 × 2100, at most 32 megapixels).')
 return blocks.map(({key,start,rows})=>{
  const y=Math.floor(start*height/7),h=Math.floor((start+rows)*height/7)-y
  const scale=Math.min(1,4096/Math.max(width,h),Math.sqrt(MAX_BLOCK_PIXELS/(width*h)))
  return {key,x:0,y,width,height:h,outputWidth:Math.floor(width*scale),outputHeight:Math.floor(h*scale)}
 })
}
// Check the encoded dimensions before decoding. A small compressed file can
// otherwise allocate far more memory than the 32 MP reference budget.
export function masterImageDimensions(bytes:Uint8Array,mime:string):[number,number]{
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const bad=()=>{throw Error('Unsupported reference image header. Use an upright JPG, PNG or WebP.')}
 const tag=(i:number,n:number)=>String.fromCharCode(...bytes.subarray(i,i+n))
 if(mime==='image/png'&&bytes.length>=24&&bytes[0]===137&&tag(1,3)==='PNG'&&tag(12,4)==='IHDR')return [d.getUint32(16),d.getUint32(20)]
 if(mime==='image/webp'&&bytes.length>=30&&tag(0,4)==='RIFF'&&tag(8,4)==='WEBP'){
  const type=tag(12,4)
  if(type==='VP8X'){
   // Animated WebP is not a single fixed reference image.
   if(bytes[20]&2)return bad()
   const le24=(i:number)=>bytes[i]+bytes[i+1]*256+bytes[i+2]*65536
   return [1+le24(24),1+le24(27)]
  }
  if(type==='VP8L'&&bytes[20]===0x2f){
   const bits=d.getUint32(21,true)
   return [1+(bits&0x3fff),1+((bits>>14)&0x3fff)]
  }
  if(type==='VP8 '&&bytes[23]===0x9d&&bytes[24]===1&&bytes[25]===0x2a)return [d.getUint16(26,true)&0x3fff,d.getUint16(28,true)&0x3fff]
 }
 if(mime==='image/jpeg'&&bytes[0]===255&&bytes[1]===216){
  let i=2
  while(i+4<bytes.length){
   if(bytes[i++]!==255)return bad()
   while(bytes[i]===255)i++
   const marker=bytes[i++]
   if(marker===0xd9||marker===0xda)return bad()
   if(i+2>bytes.length)return bad()
   const size=d.getUint16(i)
   if(size<2||i+size>bytes.length)return bad()
   if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&size>=7)
    return [d.getUint16(i+5),d.getUint16(i+3)]
   i+=size
  }
 }
 return bad()
}
export type MasterReferenceParts={neutral:Blob;expression:Blob;oral:Blob}
export async function splitMasterReference(file:Blob,signal?:AbortSignal):Promise<MasterReferenceParts>{
 if(file.size<=0||file.size>MAX_BYTES||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP reference image under 24 MB.')
 const checkpoint=()=>{if(signal?.aborted)throw Error('Reference import cancelled.')}
 checkpoint()
 // Fetch at most 1 MiB of metadata; huge/malformed metadata fails closed.
 const header=new Uint8Array(await file.slice(0,1024*1024).arrayBuffer())
 masterReferenceBlocks(...masterImageDimensions(header,file.type))
 header.fill(0);checkpoint()
 const img=new Image(),url=URL.createObjectURL(file)
 try{
  img.src=url
  try{await img.decode()}catch{throw Error('The reference image could not be decoded.')}
  checkpoint()
  const plan=masterReferenceBlocks(img.naturalWidth,img.naturalHeight)
  const result={} as MasterReferenceParts
  for(const block of plan){
   checkpoint()
   const canvas=document.createElement('canvas')
   canvas.width=block.outputWidth;canvas.height=block.outputHeight
   try{
    const ctx=canvas.getContext('2d',{alpha:false})
    if(!ctx)throw Error('This device could not prepare the reference image.')
    ctx.fillStyle='#eee';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,block.x,block.y,block.width,block.height,0,0,canvas.width,canvas.height)
    // Avoid an additional lossy encoding between source and the existing scanners.
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(v=>v?resolve(v):reject(Error('Could not prepare reference panels.')),'image/png'))
    checkpoint()
    if(blob.size>MAX_BYTES)throw Error('A reference section exceeds the local scan budget. Try a slightly smaller image.')
    result[block.key]=blob
   }finally{canvas.width=canvas.height=1}
  }
  return result
 }finally{URL.revokeObjectURL(url);img.removeAttribute('src')}
}
