/** Local standard glTF sparse compaction. No quantization or external decoder; unsupported inputs remain unchanged. */
const GLB=0x46546c67,JSON_CHUNK=0x4e4f534a,BIN_CHUNK=0x004e4942
const MAX_INPUT=64*1024*1024
const componentBytes:Record<number,number>={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}
const vectors:Record<string,number>={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}
const matrices:Record<string,number>={MAT2:2,MAT3:3,MAT4:4}
const safeExtensions=new Set(['KHR_materials_unlit','KHR_materials_clearcoat','KHR_materials_transmission','KHR_materials_volume','KHR_materials_ior','KHR_materials_specular','KHR_materials_sheen','KHR_materials_iridescence','KHR_materials_anisotropy','KHR_materials_emissive_strength','KHR_texture_transform'])
type Obj=Record<string,any>
const integer=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0
const align=(n:number)=>Math.ceil(n/4)*4
const check=(ok:unknown)=>{if(!ok)throw Error('Unsupported GLB compaction input')}
const list=(v:unknown):Obj[]=>{check(v===undefined||Array.isArray(v));return (v??[]) as Obj[]}
function extensions(value:unknown):void{
 if(!value||typeof value!=='object')return
 if(Array.isArray(value)){for(const v of value)extensions(v);return}
 const o=value as Obj
 if(o.extensions!==undefined){check(o.extensions&&typeof o.extensions==='object'&&!Array.isArray(o.extensions));for(const key of Object.keys(o.extensions))check(safeExtensions.has(key))}
 for(const [k,v] of Object.entries(o))if(k!=='extras')extensions(v)
}
export function compactAvatarGlb(input:ArrayBuffer):ArrayBuffer{try{return compact(input)}catch{return input}}
function compact(input:ArrayBuffer):ArrayBuffer{
 if(input.byteLength<28||input.byteLength>MAX_INPUT)return input
 // glTF is little-endian. Preserve unusual execution engines rather than changing words.
 if(new Uint8Array(new Uint16Array([1]).buffer)[0]!==1)return input
 const dv=new DataView(input)
 check(dv.getUint32(0,true)===GLB&&dv.getUint32(4,true)===2&&dv.getUint32(8,true)===input.byteLength&&dv.getUint32(16,true)===JSON_CHUNK)
 const jsonLength=dv.getUint32(12,true),binHeader=20+jsonLength
 check(jsonLength%4===0&&binHeader+8<=input.byteLength&&dv.getUint32(binHeader+4,true)===BIN_CHUNK)
 const binLength=dv.getUint32(binHeader,true),binStart=binHeader+8
 check(binLength%4===0&&binStart+binLength===input.byteLength)
 const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(input,20,jsonLength))) as Obj
 check(data&&data.asset?.version==='2.0')
 const known=new Set(['asset','scene','scenes','nodes','meshes','accessors','bufferViews','buffers','materials','textures','images','samplers','skins','animations','cameras','extensions','extensionsUsed','extensionsRequired','extras'])
 for(const key of Object.keys(data))check(known.has(key))
 for(const e of [...(data.extensionsUsed??[]),...(data.extensionsRequired??[])])check(safeExtensions.has(e))
 extensions(data)
 const accessors=list(data.accessors),views=list(data.bufferViews),buffers=list(data.buffers)
 check(buffers.length===1&&buffers[0].uri===undefined&&integer(buffers[0].byteLength)&&buffers[0].byteLength<=binLength&&binLength-buffers[0].byteLength<=3)
 check(accessors.length<=100000&&views.length<=100000)
 const binary=new Uint8Array(input,binStart,buffers[0].byteLength)
 for(const v of views){
  const offset=v.byteOffset??0,stride=v.byteStride
  check(v.buffer===0&&integer(offset)&&offset%4===0&&integer(v.byteLength)&&v.byteLength>0&&offset+v.byteLength<=binary.length&&!v.extensions)
  check(stride===undefined||(integer(stride)&&stride>=4&&stride<=252&&stride%4===0))
  check(v.target===undefined||v.target===34962||v.target===34963)
 }
 // Existing sparse data, unknown accessor extensions and implicit accessors remain untouched.
 // Validate every original accessor, including unreferenced accessors, before pruning.
 for(const a of accessors){
  check(a.sparse===undefined&&a.extensions===undefined&&integer(a.bufferView)&&a.bufferView<views.length&&integer(a.count)&&a.count>0)
  const v=views[a.bufferView],offset=a.byteOffset??0,width=componentBytes[a.componentType],columns=matrices[a.type],length=vectors[a.type]
  check(width&&(columns||length)&&integer(offset)&&offset%width===0)
  const bytes=columns?columns*align(columns*width):length*width,stride=v.byteStride??bytes
  check(stride>=bytes&&stride%width===0&&a.count<=Math.floor((v.byteLength-offset-bytes)/stride)+1)
  check(a.normalized===undefined||a.normalized===false||(a.normalized===true&&[5120,5121,5122,5123].includes(a.componentType)))
 }
 const refs:{object:Obj;key:string;index:number}[]=[],morphs=new Set<number>(),ordinary=new Set<number>()
 function ref(object:Obj,key:string,morph=false){const index=object[key];check(integer(index)&&index<accessors.length);refs.push({object,key,index});(morph?morphs:ordinary).add(index)}
 for(const mesh of list(data.meshes))for(const p of list(mesh.primitives)){
  check(p.attributes&&typeof p.attributes==='object'&&!Array.isArray(p.attributes));for(const k of Object.keys(p.attributes))ref(p.attributes,k)
  if(p.indices!==undefined)ref(p,'indices')
  for(const target of list(p.targets)){for(const k of Object.keys(target)){check(k==='POSITION'||k==='NORMAL'||k==='TANGENT');ref(target,k,true)}}
 }
 for(const skin of list(data.skins))if(skin.inverseBindMatrices!==undefined)ref(skin,'inverseBindMatrices')
 for(const animation of list(data.animations))for(const sampler of list(animation.samplers)){ref(sampler,'input');ref(sampler,'output')}
 const used=[...new Set(refs.map(r=>r.index))].sort((a,b)=>a-b),accessorMap=new Map(used.map((i,n)=>[i,n]))
 if(!used.length)return input
 const nextViews:Obj[]=[],parts:{offset:number;bytes:Uint8Array}[]=[],viewMap=new Map<number,number>();let end=0
 function add(bytes:Uint8Array,extra:Obj={}):number{end=align(end);const index=nextViews.length;nextViews.push({...extra,buffer:0,byteOffset:end,byteLength:bytes.byteLength});parts.push({offset:end,bytes});end+=bytes.byteLength;check(end<=input.byteLength);return index}
 function keep(index:number):number{const cached=viewMap.get(index);if(cached!==undefined)return cached;const v=views[index],start=v.byteOffset??0;const {buffer:_,byteOffset:_o,byteLength:_l,...extra}=v;const n=add(binary.subarray(start,start+v.byteLength),extra);viewMap.set(index,n);return n}
 const nextAccessors=used.map(i=>{const a={...accessors[i]},v=views[a.bufferView],offset=a.byteOffset??0
  if(morphs.has(i)&&!ordinary.has(i)&&a.componentType===5126&&a.type==='VEC3'&&(v.byteStride===undefined||v.byteStride===12)&&offset%4===0&&offset+a.count*12<=v.byteLength){
   const start=(v.byteOffset??0)+offset,raw=new Uint32Array(input,binStart+start,a.count*3)
   // Raw IEEE words preserve signed-zero bits. Count before allocating sparse arrays;
   // dense targets never allocate a large temporary index list on mobile.
   const nonzero=(k:number)=>raw[k*3]!==0||raw[k*3+1]!==0||raw[k*3+2]!==0
   let count=0;for(let k=0;k<a.count;k++){for(let c=0;c<3;c++)check((raw[k*3+c]&0x7f800000)!==0x7f800000);if(nonzero(k))count++}
   if(!count){delete a.bufferView;delete a.byteOffset;return a}
   const indexBytes=a.count<=256?1:a.count<=65536?2:4
   if(count*(12+indexBytes)+256<a.count*12){
    const indices=indexBytes===1?new Uint8Array(count):indexBytes===2?new Uint16Array(count):new Uint32Array(count),values=new Uint32Array(count*3)
    let j=0;for(let k=0;k<a.count;k++)if(nonzero(k)){indices[j]=k;values.set(raw.subarray(k*3,k*3+3),j*3);j++}
    delete a.bufferView;delete a.byteOffset;a.sparse={count,indices:{bufferView:add(new Uint8Array(indices.buffer)),componentType:indexBytes===1?5121:indexBytes===2?5123:5125},values:{bufferView:add(new Uint8Array(values.buffer))}};return a
   }
  }
  a.bufferView=keep(a.bufferView);return a
 })
 for(const r of refs)r.object[r.key]=accessorMap.get(r.index)
 for(const image of list(data.images)){check(image.uri===undefined&&integer(image.bufferView)&&image.bufferView<views.length&&['image/png','image/jpeg'].includes(image.mimeType));image.bufferView=keep(image.bufferView)}
 data.accessors=nextAccessors;data.bufferViews=nextViews;data.buffers=[{...buffers[0],byteLength:end}]
 const json=new TextEncoder().encode(JSON.stringify(data)),jsonAligned=align(json.byteLength),binAligned=align(end),total=28+jsonAligned+binAligned
 if(total>=input.byteLength)return input
 const result=new ArrayBuffer(total),bytes=new Uint8Array(result),out=new DataView(result)
 out.setUint32(0,GLB,true);out.setUint32(4,2,true);out.setUint32(8,total,true);out.setUint32(12,jsonAligned,true);out.setUint32(16,JSON_CHUNK,true);bytes.fill(0x20,20,20+jsonAligned);bytes.set(json,20)
 out.setUint32(20+jsonAligned,binAligned,true);out.setUint32(24+jsonAligned,BIN_CHUNK,true);for(const p of parts)bytes.set(p.bytes,28+jsonAligned+p.offset)
 return result
}
