import {Group,Mesh,Texture,Material} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {avatarScope,readAvatar} from './storage'
const SIZE=8*1024*1024
export async function exportHead(head:Group):Promise<Blob>{
 const {GLTFExporter}=await import('three/examples/jsm/exporters/GLTFExporter.js')
 const bytes=await new GLTFExporter().parseAsync(head,{binary:true,onlyVisible:true,maxTextureSize:1024})
 if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>SIZE)throw Error('Avatar exceeds the local mobile budget.')
 return new Blob([bytes],{type:'model/gltf-binary'})
}
export function validateHeadGLB(bytes:ArrayBuffer){
 if(bytes.byteLength<20||bytes.byteLength>SIZE)throw Error('Invalid avatar size.')
 const v=new DataView(bytes)
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.byteLength||v.getUint32(16,true)!==0x4e4f534a)throw Error('Not a GLB head.')
 const len=v.getUint32(12,true)
 if(len<2||20+len+8>bytes.byteLength||len>200000)throw Error('Invalid avatar metadata.')
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,len)))
 if(json.skins?.length||json.animations?.length||json.extensionsUsed?.length||json.nodes?.length>20||json.meshes?.length>10||json.images?.length>4||json.buffers?.length!==1||json.buffers[0].uri||json.images?.some((x:any)=>x.uri||!Number.isInteger(x.bufferView)))throw Error('Only self-contained scanned heads are supported.')
 const vertices=(json.accessors||[]).reduce((n:number,a:any)=>n+(a.count||0),0)
 if(!Number.isFinite(vertices)||vertices>400000)throw Error('Avatar geometry exceeds the mobile budget.')
}
export async function parseHead(blob:Blob){
 const bytes=await blob.arrayBuffer();validateHeadGLB(bytes)
 const gltf=await new GLTFLoader().parseAsync(bytes,'')
 const root=gltf.scene.getObjectByName('TPG_Head')
 if(!root){disposeHead(gltf.scene);throw Error('Missing scanned head.')}
 const head=new Group(); head.name='TPG_Head'; root.removeFromParent(); head.add(root); return head
}
export async function activePersonalHead(){
 const scope=avatarScope();if(!scope)return null
 try{
  const saved=await readAvatar(scope);if(saved?.enabled!==true)return null
  const head=await parseHead(saved.blob)
  if(scope!==avatarScope()){disposeHead(head);return null}
  return {head,scope,outfit:saved.outfit,body:saved.body}
 }catch{return null}
}
// On a preview switch detach Three's renderer-specific dispose listeners,
// but keep the image data available to the next preview and GLB exporter.
export function releasePreviewResources(root:Group,keep?:Texture){
 const mats=new Set<Material>(),textures=new Set<Texture>()
 root.traverse(n=>{if(!(n instanceof Mesh))return;n.geometry.dispose()
  for(const m of Array.isArray(n.material)?n.material:[n.material])mats.add(m)
 })
 for(const m of mats){for(const value of Object.values(m))if(value instanceof Texture&&value!==keep)textures.add(value);m.dispose()}
 for(const t of textures)t.dispose()
 return textures
}
export function disposeHead(root:Group,keep?:Texture){
 for(const t of releasePreviewResources(root,keep)){
  if(typeof ImageBitmap!=='undefined'&&t.image instanceof ImageBitmap)t.image.close()
 }
}
