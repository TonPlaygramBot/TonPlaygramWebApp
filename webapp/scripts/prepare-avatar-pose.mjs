#!/usr/bin/env node
// Optional scanner asset preparation. The base application and existing
// face scanner keep working if this additional locally-run model is unavailable.
import {mkdir,readFile,writeFile,copyFile,rename,rm} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const require=createRequire(import.meta.url)
const root=fileURLToPath(new URL('../',import.meta.url))
const dest=path.join(root,'public/assets/avatar-scanner/pose')
const hash='4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad'
const bytes=9398198
const source='https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full/resolve/main/pose_landmarker_full.task'
const sha=b=>createHash('sha256').update(b).digest('hex')
try{
 await mkdir(path.join(dest,'wasm'),{recursive:true})
 const file=path.join(dest,'model.task')
 let data=await readFile(file).catch(()=>null)
 if(!data||data.length!==bytes||sha(data)!==hash){
  const res=await fetch(source,{signal:AbortSignal.timeout(60000)})
  if(!res.ok)throw Error('Model download '+res.status)
  const announced=Number(res.headers.get('content-length')||0)
  if(announced>bytes)throw Error('Model download exceeded pinned size')
  const reader=res.body?.getReader();if(!reader)throw Error('No model stream')
  let count=0,chunks=[]
  try{for(;;){const {done,value}=await reader.read();if(done)break;count+=value.byteLength;if(count>bytes){await reader.cancel();throw Error('Model download exceeded pinned size')}chunks.push(value)}}finally{reader.releaseLock()}
  data=Buffer.concat(chunks);if(data.length!==bytes||sha(data)!==hash)throw Error('Pose model hash/size mismatch')
  const tmp=file+'.tmp';await writeFile(tmp,data);await rename(tmp,file)
 }
 const wasm=path.join(path.dirname(require.resolve('@mediapipe/tasks-vision')),'wasm')
 for(const name of ['vision_wasm_internal.js','vision_wasm_internal.wasm','vision_wasm_nosimd_internal.js','vision_wasm_nosimd_internal.wasm'])await copyFile(path.join(wasm,name),path.join(dest,'wasm',name))
 console.log('Local avatar pose model ready:',hash)
}catch(err){
 // Never serve a partially downloaded or unverified bundle.
 await rm(path.join(dest,'model.task'),{force:true}).catch(()=>{})
 console.warn('Optional avatar pose model unavailable:',err.message)
 if(process.argv.includes('--strict'))process.exitCode=1
}
