// @vitest-environment node
import {readFileSync} from 'node:fs'
import {expect,test,vi} from 'vitest'
import {asset,prepareMeshForWasm} from './assets'

test('the bundled mesh only needs three integer outer products adapted for WASM',()=>{
 const root=new URL('../../../../public/assets/avatar-scanner/mesh/',import.meta.url)
 const {modelTopology,weightsManifest}=JSON.parse(readFileSync(new URL('model.json',root),'utf8'))
 const bytes=readFileSync(new URL('group1-shard1of1.bin',root))
 const specs=weightsManifest[0].weights
 const nodes=modelTopology.node as (Parameters<typeof prepareMeshForWasm>[0][number]&{input:string[]})[]
 const repeats=nodes.filter(n=>n.op==='MatMul'&&n.attr?.T?.type==='DT_INT32')
 expect(repeats).toHaveLength(3)
 // Verify the contracted dimension is one on both sides, including the
 // actual [-1, 1] reshape stored in the quantized weights file.
 const shapes=new Map<string,number[]>()
 let offset=0
 for(const spec of specs){
  const dtype=spec.quantization?.dtype??spec.dtype
  if(spec.name.endsWith('/repeat/Reshape/shape'))
   shapes.set(spec.name,[bytes.readInt32LE(offset),bytes.readInt32LE(offset+4)])
  if(spec.name.endsWith('/repeat/Cast'))shapes.set(spec.name,spec.shape)
  offset+=spec.shape.reduce((a:number,b:number)=>a*b,1)*(dtype==='float16'?2:4)
 }
 expect(offset).toBe(bytes.length)
 for(const repeat of repeats){
  const left=nodes.find(n=>n.name===repeat.input[0])!
  expect(left.op).toBe('Reshape')
  expect(shapes.get(left.input[1])).toEqual([-1,1])
  expect(shapes.get(repeat.input[1])).toEqual([1,256])
 }
 const before=nodes.map(n=>n.op)
 prepareMeshForWasm(nodes)
 expect(nodes.filter((n,i)=>n.op!==before[i])).toEqual(repeats)
 expect(repeats.map(n=>n.op)).toEqual(['Mul','Mul','Mul'])
})

test('scanner assets reject arbitrary URLs and paths before fetching',async()=>{
 const fetch=vi.fn()
 vi.stubGlobal('fetch',fetch)
 try{
  for(const path of ['https://example.org/mesh/model.json','../short/model.json','mesh/model.json?photo=1'])
   await expect(asset(path)).rejects.toThrow('Unknown scanner asset')
  expect(fetch).not.toHaveBeenCalled()
 }finally{vi.unstubAllGlobals()}
})
