// @vitest-environment node
import {readFileSync} from 'node:fs'
import {expect,it,vi,afterEach} from 'vitest'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {fitCompanion} from './VenueMediaGroup'
import {styleAli,styleReporter} from './MarchWardrobe'
import {humanoidBones} from '../humanoidRig.mjs'

afterEach(()=>vi.unstubAllGlobals())

it.each([2,3])('styles a private citizen-%i without editing the street model or leaking accessories',async id=>{
 const context=new Proxy({}, {get:()=>()=>{}})
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>context})})
 const loader=new GLTFLoader().register(()=>({name:'test-image',loadTexture:async()=>new T.Texture()}))
 const file=readFileSync(new URL('../../../../../public/assets/tirana-streets/population/citizen-'+id+'.glb',import.meta.url))
 const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
 const saved=new Map<T.BufferGeometry,Float32Array>()
 scene.traverse(o=>{
  if(o instanceof T.Mesh)saved.set(o.geometry,new Float32Array(o.geometry.attributes.position.array))
 })
 const companion=fitCompanion(scene,id===2?0:2)
 const {root,owned,props}=companion
 const style=id===2?styleAli:styleReporter
 const base=props.size
 style(root,owned,props)
 root.updateMatrixWorld(true)
 const head=humanoidBones(root).get('head')!
 const part=root.getObjectByName(id===2?'Ali · hood':'Jacket badge') as T.Mesh
 expect(part).toBeInstanceOf(T.Mesh)
 if(id===2){
  expect(part.parent).toBe(head)
  expect(head.getObjectByName('Ali · smoked mirror lens')).toBeTruthy()
  expect(props.size-base).toBe(4)
  // One batch each for hood, collar, both lenses and the frame.
  const bounds=new T.Box3().setFromObject(part)
  expect(bounds.max.y).toBeGreaterThan(1.89)
  expect(bounds.max.y).toBeLessThan(1.95)
  style(root,owned,props)
  expect(props.size-base).toBe(4)
 }else{
  expect(root.getObjectByName('Display')).toBeTruthy()
  expect(props.size).toBeGreaterThan(base)
 }
 for(const [geo,original] of saved){
  expect(new Float32Array(geo.attributes.position.array).every((x,i)=>x===original[i])).toBe(true)
  expect(props.has(geo)).toBe(false)
 }
 const freed=new Set<unknown>()
 for(const resource of [...props,...owned]){
  resource.addEventListener('dispose',()=>freed.add(resource))
  if(resource instanceof T.BufferGeometry)expect(Array.from(resource.attributes.position.array).every(Number.isFinite)).toBe(true)
 }
 companion.dispose()
 expect(freed.size).toBe(props.size+owned.size)
},30000)
