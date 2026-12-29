import * as tf from '@tensorflow/tfjs-core'
import '@tensorflow/tfjs-backend-cpu'
import {setWasmPaths,setThreadsCount} from '@tensorflow/tfjs-backend-wasm'
import {load} from '@tensorflow-models/face-landmarks-detection/dist/tfjs/detector'
import {asset,prepareMeshForWasm,SCANNER_ASSETS} from './assets'
import type {Point} from './portrait'
let setup:Promise<void>|undefined
async function init(){
 setWasmPaths(SCANNER_ASSETS+'wasm/')
 setThreadsCount(1)
 let ready=false
 try{ready=await tf.setBackend('wasm')}catch{}
 if(!ready)await tf.setBackend('cpu')
 await tf.ready()
}
async function model(name:string){
 const [definition,weights]=await Promise.all([asset(name+'/model.json'),asset(name+'/group1-shard1of1.bin')])
 const {modelTopology,weightsManifest,signature}=JSON.parse(await definition.text())
 if(name==='mesh'&&tf.getBackend()==='wasm')prepareMeshForWasm(modelTopology.node)
 return tf.io.fromMemory({modelTopology,signature,weightSpecs:weightsManifest[0].weights,weightData:await weights.arrayBuffer()})
}
// Reuse neural weights within a scan but reset tracking between each shot.
export async function session(){
 await(setup??=init())
 const [detectorModelUrl,landmarkModelUrl]=await Promise.all([model('short'),model('mesh')])
 const create=()=>load({runtime:'tfjs',maxFaces:2,refineLandmarks:true,detectorModelUrl,landmarkModelUrl})
 let scanner:Awaited<ReturnType<typeof create>>|undefined
 async function analyze(img:HTMLCanvasElement){
  if(!scanner)scanner=await create()
  scanner.reset()
  const detected=await scanner.estimateFaces(img,{staticImageMode:true,flipHorizontal:false})
  return detected.map(face=>face.keypoints.map(p=>({x:p.x/img.width,y:p.y/img.height,z:(p.z||0)/img.width})))
 }
 return {
  async detect(img:HTMLCanvasElement):Promise<Point[][]>{
   try{return await analyze(img)}catch(e){
    if(tf.getBackend()==='cpu')throw e
    scanner?.dispose();scanner=undefined
    await tf.setBackend('cpu')
    return analyze(img)
   }
  },
  dispose(){scanner?.dispose();scanner=undefined}
 }
}
