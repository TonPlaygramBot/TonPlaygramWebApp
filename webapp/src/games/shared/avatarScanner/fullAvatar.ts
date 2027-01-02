import {compactAvatarGlb} from './glbCompact'
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js'
import {type AnimationClip,type Object3D,type SkinnedMesh} from 'three'
const MAX_BYTES=32*1024*1024
export type FullAvatarDownload={blob:Blob;animations:string[];skins:number}
export async function exportFullAvatar(model:Object3D,animations:AnimationClip[]):Promise<FullAvatarDownload>{
 if(!model.getObjectByName('TonPlayGram personal head')?.visible)throw Error('Open the fitted full-body preview first.')
 const avatar=clone(model)
 const skeletons=new Set<SkinnedMesh['skeleton']>()
 avatar.traverse(n=>{const mesh=n as SkinnedMesh;if(mesh.isSkinnedMesh&&mesh.visible)skeletons.add(mesh.skeleton)})
 if(!skeletons.size)throw Error('This body is not rigged.')
 for(const skeleton of skeletons)skeleton.pose()
 avatar.updateMatrixWorld(true)
 const clips=animations.filter(c=>c.duration>0&&Number.isFinite(c.duration)&&c.tracks.length)
 const {GLTFExporter}=await import('three/examples/jsm/exporters/GLTFExporter.js')
 const exportedBuffer=await new GLTFExporter().parseAsync(avatar,{binary:true,onlyVisible:true,animations:clips,maxTextureSize:1024})
 if(!(exportedBuffer instanceof ArrayBuffer))throw Error('Invalid full avatar export.')
 const buffer=exportedBuffer.byteLength>MAX_BYTES?compactAvatarGlb(exportedBuffer):exportedBuffer
 if(buffer.byteLength>MAX_BYTES||buffer.byteLength<20)throw Error('Full avatar exceeds the mobile export budget.')
 const view=new DataView(buffer),len=view.getUint32(12,true)
 if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==buffer.byteLength||view.getUint32(16,true)!==0x4e4f534a||len+20>buffer.byteLength)throw Error('Invalid full avatar export.')
 const metadata=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,len)))
 if(!metadata.skins?.length||metadata.buffers?.length!==1||metadata.buffers[0].uri||metadata.images?.some((x:any)=>x.uri))throw Error('The full avatar is not self-contained.')
 const exported=(metadata.animations??[]).map((clip:{name?:string})=>clip.name??'Unnamed')
 if(exported.length!==clips.length)throw Error('An authored animation could not be exported.')
 return {blob:new Blob([buffer],{type:'model/gltf-binary'}),animations:exported,skins:metadata.skins.length}
}
