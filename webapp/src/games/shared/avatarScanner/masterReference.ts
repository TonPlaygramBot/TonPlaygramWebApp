// Fixed, body-only reference for one uploaded sheet. The requested angular
// labels are capture instructions, not verified camera extrinsics.
export const MASTER_BODY_VIEWS=[
 ...Array.from({length:24},(_,i)=>({angle:i*15,elevation:'waist' as const})),
 ...Array.from({length:6},(_,i)=>({angle:i*60,elevation:'elevated' as const})),
 ...Array.from({length:6},(_,i)=>({angle:i*60,elevation:'lowered' as const}))
] as const
export const MASTER_REFERENCE_PANELS=MASTER_BODY_VIEWS.map(v=>v.elevation+' · '+v.angle+'°')
export const MASTER_REFERENCE_PROMPT=`TONPLAYGRAM AVATAR — ONE 36-VIEW FULL-BODY REFERENCE IMAGE
Use my ONE attached authorized original photograph. Generate exactly ONE high-resolution photorealistic image with six equal columns and six equal rows (36 equal portrait-format full-body panels). No borders, labels, titles, gaps, watermark, overlap or cropping. Prefer the largest supported native resolution; a reference image up to 32 megapixels, at most 24 MB, with 6 × 6 equal portrait tiles. Keep the same individual, original clothes and shoes, body proportions, visible face, skull, hair, ears, neck, skin texture, colors, uniform diffuse lighting and neutral grey contrasting background.
Read left to right. Frontal view is 0°. The direction progresses around the subject’s anatomical left side at 90°, back at 180°, anatomical right at 270°, and back to the front.
Rows 1–4 use the same waist/mid-height camera:
Row 1: 0°, 15°, 30°, 45°, 60°, 75°.
Row 2: 90°, 105°, 120°, 135°, 150°, 165°.
Row 3: 180°, 195°, 210°, 225°, 240°, 255°.
Row 4: 270°, 285°, 300°, 315°, 330°, 345°.
Row 5: elevated camera looking slightly downward (about 15–20°): 0°, 60°, 120°, 180°, 240°, 300°.
Row 6: lowered camera looking slightly upward (about 15–20°): 0°, 60°, 120°, 180°, 240°, 300°.
All 36 tiles must show the entire body, head-to-toe, both complete hands and shoes, same relaxed A-pose, identical clothing, stable framing and perspective, neutral face and light-grey backdrop. Preserve clothing fabric, folds, seams, fasteners, sleeves, pants and shoes from all visible angles. No head close-ups, expressions, dental, tongue, torso-only or cropped views. Preserve visible details from the original image. Unseen anatomy/garments and generated views are estimates, not real captured photographs; real captured angles are preferred for precision. Return only ONE 6 × 6 image in exactly this order.`

const MAX_BYTES=24*1024*1024,MAX_IMAGE_PIXELS=32_000_000
export function validateMasterDimensions(width:number,height:number){
 const ratio=width/height
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1536||height<1800||
    width>8192||height>8192||width*height>MAX_IMAGE_PIXELS||ratio<.60||ratio>1.05)
  throw Error('Use one 6 × 6 full-body sheet (36 equal portrait panels, at least 1536 × 1800, at most 32 megapixels).')
}
export function masterTileBounds(width:number,height:number,index:number){
 validateMasterDimensions(width,height)
 if(!Number.isInteger(index)||index<0||index>=36)throw Error('Choose one of the 36 panels.')
 const col=index%6,row=Math.floor(index/6),x=Math.floor(width*col/6),y=Math.floor(height*row/6)
 return {x,y,w:Math.floor(width*(col+1)/6)-x,h:Math.floor(height*(row+1)/6)-y}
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

/** Work with a decoded source, but never allocate a 36-tile canvas. A caller
 * consumes individual source crops before the image and object URL are released. */
export async function withMasterReferenceImage<T>(file:Blob,signal:AbortSignal|undefined,consume:(img:HTMLImageElement)=>Promise<T>):Promise<T>{
 if(file.size<=0||file.size>MAX_BYTES||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP reference image under 24 MB.')
 const checkpoint=()=>{if(signal?.aborted)throw Error('Reference import cancelled.')}
 checkpoint()
 const header=new Uint8Array(await file.slice(0,1024*1024).arrayBuffer())
 validateMasterDimensions(...masterImageDimensions(header,file.type))
 header.fill(0);checkpoint()
 const img=new Image(),url=URL.createObjectURL(file)
 try{
  img.src=url
  try{await img.decode()}catch{throw Error('The reference image could not be decoded.')}
  checkpoint();validateMasterDimensions(img.naturalWidth,img.naturalHeight)
  return await consume(img)
 }finally{URL.revokeObjectURL(url);img.removeAttribute('src')}
}
