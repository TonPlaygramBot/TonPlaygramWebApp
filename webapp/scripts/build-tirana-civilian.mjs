// Build one pedestrian offline from two bundled CC0-1.0 Quaternius packs.
// The movement skeleton, in-place clips and hand sockets remain in metres.
// See assets-source/tirana-agent/README.md and public/assets/table-tennis/CREDITS.md.
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import sharp from 'sharp'

const root=fileURLToPath(new URL('../../',import.meta.url))
const original=gunzipSync(readFileSync(root+'assets-source/tirana-agent/suit-original.gltf.gz'))
const donor=readFileSync(root+'webapp/public/assets/table-tennis/athlete-male.glb')
const sha256=b=>createHash('sha256').update(b).digest('hex')
globalThis.ProgressEvent??=class{}
const loader=new GLTFLoader().register(()=>({name:'OFFLINE',loadTexture:async()=>new T.Texture()}))
const cloth=(await loader.parseAsync(original.toString(),'')).scene
const model=(await loader.parseAsync(donor.buffer.slice(donor.byteOffset,donor.byteOffset+donor.length),'')).scene
model.updateMatrixWorld(true)

// Bake donor colour into vertices. One palette UV per vertex doubles as a
// garment ID for the existing marching, volunteer, hood and pose-atlas paths.
const length=donor.readUInt32LE(12)
const asset=JSON.parse(donor.subarray(20,20+length))
const textures=await Promise.all(asset.images.map(img=>{
 const buf=asset.bufferViews[img.bufferView],start=28+length+(buf.byteOffset??0)
 return sharp(donor.subarray(start,start+buf.byteLength)).removeAlpha().raw().toBuffer({resolveWithObject:true})
}))
const {smoothstep,lerp,clamp}=T.MathUtils
const rgb=new T.Color()
function sample(id,uv,i){
 const {data,info:{width,height,channels}}=textures[id]
 const x=clamp(Math.floor(uv.getX(i)*width),0,width-1),y=clamp(Math.floor(uv.getY(i)*height),0,height-1)
 const p=channels*(y*width+x)
 return rgb.setRGB(data[p]/255,data[p+1]/255,data[p+2]/255,T.SRGBColorSpace)
}
const doc=JSON.parse(original)
const bytes=Buffer.from(doc.buffers[0].uri.split(',')[1],'base64')
const animations=doc.animations.filter(a=>['Idle','Run','Walk'].includes(a.name))
const buffers=[],views=[],accessors=[],lookup=new Map()
let total=0
function pack(data,target){
 const view={buffer:0,byteOffset:total,byteLength:data.byteLength,target}
 buffers.push(data)
 total+=data.byteLength
 if(total%4){const padding=Buffer.alloc(4-total%4);total+=padding.length;buffers.push(padding)}
 return views.push(view)-1
}
function retain(index){
 if(lookup.has(index))return lookup.get(index)
 const acc=doc.accessors[index],v=doc.bufferViews[acc.bufferView],offset=v.byteOffset??0
 const bufferView=pack(bytes.subarray(offset,offset+v.byteLength),v.target)
 if(v.byteStride)views[bufferView].byteStride=v.byteStride
 const id=accessors.push({...acc,bufferView})-1
 lookup.set(index,id)
 return id
}
const skin=doc.skins[0]
skin.inverseBindMatrices=retain(skin.inverseBindMatrices)
for(const a of animations)for(const s of a.samplers)for(const key of ['input','output'])s[key]=retain(s[key])
doc.asset={version:'2.0',generator:'TonPlayGram build-tirana-civilian.mjs',copyright:'Quaternius CC0-1.0; civilian adaptation for TonPlayGram'}
doc.extras={license:'CC0-1.0',sourceSHA256:[sha256(original),sha256(donor)]}
doc.animations=animations
const meshes=doc.meshes
doc.meshes=[]
for(const node of doc.nodes){
 if(node.name==='Pistol'){delete node.mesh;delete node.skin}
 else if(node.mesh!==undefined){
  const old=meshes[node.mesh]
  node.mesh=doc.meshes.push({name:old.name,primitives:[]})-1
 }
}
const slots=['Skin','Suit','Trousers','Hair','Tie','White','Eye','Black']
const palette=[0xb57853,0x254442,0x273344,0x251b17,0xdfdbd0,0xdfdbd0,0x191212,0x352f2d]
doc.materials=slots.concat('Eyebrows').map(name=>({name,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.84}}))
function field(array,componentType,type,n,extra={}){
 const bufferView=pack(Buffer.from(array.buffer,array.byteOffset,array.byteLength),type==='SCALAR'?34963:34962)
 return accessors.push({componentType,type,count:array.length/n,bufferView,...extra})-1
}
let vertices=0,triangles=0
function emit(name,slot,g,color){
 const node=doc.nodes.find(n=>n.name===name)
 const {position:p,normal,uv,skinIndex,skinWeight}=g.attributes
 g.computeBoundingBox()
 const {min,max}=g.boundingBox
 const attributes={
  POSITION:field(p.array,5126,'VEC3',3,{min:min.toArray(),max:max.toArray()}),
  NORMAL:field(normal.array,5126,'VEC3',3),
  TEXCOORD_0:field(uv.array,5126,'VEC2',2),
  JOINTS_0:field(new Uint8Array(skinIndex.array),5121,'VEC4',4),
  WEIGHTS_0:field(skinWeight.array,5126,'VEC4',4),
  COLOR_0:field(new Uint8Array(color),5121,'VEC4',4,{normalized:true})
 }
 doc.meshes[node.mesh].primitives.push({attributes,indices:field(new Uint16Array(g.index.array),5123,'SCALAR',1),material:doc.materials.findIndex(m=>m.name===slot)})
 triangles+=g.index.count/3;vertices+=p.count
}
function paint(colors,tint,shade=1){
 for(const x of tint.toArray())colors.push(Math.round(255*clamp(x*shade,0,1)))
 colors.push(255)
}
// Recut the modular garments in bind space. Taper below the knee and
// drape the outer fabric at the hem and shoulders. Keep wrist/ankle joins.
for(const name of ['Suit_Body','Suit_Feet','Suit_Legs']){
 cloth.getObjectByName(name).traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return
  const slot=name==='Suit_Legs'?'Trousers':mesh.material.name
  const id=slots.indexOf(slot),colors=[]
  const src=mesh.geometry
  for(const key of ['normal','uv','color'])src.deleteAttribute(key)
  const g=mergeVertices(src,1e-5),p=g.attributes.position
  const uv=new T.Float32BufferAttribute(new Float32Array(p.count*2),2)
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),r=Math.abs(x),y=p.getY(i),z=p.getZ(i)
   let shade=.5
   if(slot==='Trousers'){
    const hem=smoothstep(y,.12,.21)*(1-smoothstep(y,.20,.52))
    const crease=Math.sin(y*92+x*38+z*19)
    const ease=smoothstep(y,.15,.31)*(1-smoothstep(y,.67,.92))*(.1+.028*crease)-.12*hem
    p.setXYZ(i,x+(x-Math.sign(x)*.108)*ease,y,z+(z-.054)*ease)
    shade+=.095*crease-.23*smoothstep(y,.91,1.01)-.12*hem
   }else if(slot==='Black'){
    const sole=1-smoothstep(y,.017,.036)
    p.setZ(i,z+.006*smoothstep(z,.12,.2))
    shade+=.36*sole-.11*smoothstep(y,.09,.15)
   }else if(slot==='Skin'){
    p.setZ(i,z+(z-.085)*.065*smoothstep(r,.62,.68))
    shade+=.17*smoothstep(y,1.42,1.466)-.19*(1-smoothstep(r,.613,.648))
   }else{
    const torso=(1-smoothstep(r,.13,.2))*(1-smoothstep(y,1.31,1.49))
    const shoulder=smoothstep(r,.12,.22)*(1-smoothstep(r,.36,.55))
    const fall=.10+.032*Math.cos(65*y+17*x)
    p.setXYZ(i,x*(1+.025*torso),y+(y-1.439)*.12*shoulder,z+(z-.061)*(fall*torso+.11*shoulder))
    shade+=.13*Math.sin(y*59+r*21+z*6)*torso-.29*(1-smoothstep(y,.99,1.055))-.2*smoothstep(y,1.42,1.52)
   }
   uv.setXY(i,(id+.5)/8,shade)
   paint(colors,rgb.setHex(palette[id]),.44+1.12*shade)
  }
  g.setAttribute('uv',uv);g.computeVertexNormals()
  emit(name,slot,g,colors)
 })
}
// Recover metres from the quantised bind transforms. Replace the entire
// head, with a continuous two-joint influence into the new collar.
const head=skin.joints.findIndex(i=>doc.nodes[i].name==='Head')
const neck=skin.joints.findIndex(i=>doc.nodes[i].name==='Neck')
for(const [name,slot,texture] of [['SuperHero_Male','Skin',2],['Hair_Buzzed','Hair',0],['Eyes','Eye',1],['Eyebrows','Eyebrows',0]]){
 const mesh=model.getObjectByName(name),src=mesh.geometry
 const count=src.attributes.position.count
 const remap=new Int32Array(count).fill(-1),p=new T.Vector3()
 const position=[],joints=[],weights=[],indices=[],uv=[],colors=[]
 const id=slot==='Eyebrows'?3:slots.indexOf(slot)
 for(let i=0;i<count;i++){
  mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld)
  const {x,y,z}=p
  if(slot==='Skin'&&(y<1.49||Math.abs(x)>.101))continue
  remap[i]=position.length/3
  const collar=1-smoothstep(y,1.548,1.62)
  const height=1.689+(y-1.699)*1.045-.026*collar
  const nape=(1-smoothstep(z,-.067,-.027))*smoothstep(height,1.48,1.56)*(1-smoothstep(height,1.56,1.62))
  const depth=lerp(.085+z*1.08,.081+.055*Math.tanh((z+.037)/.05),collar)+.014*nape
  const weight=smoothstep(height+Math.max(z,0)*.46,1.502,1.615)
  const tone=sample(texture,src.attributes.uv,i)
  let shade=.5
  if(slot==='Skin'){
   const lip=(1-smoothstep(Math.abs(y-1.618),.005,.017))*(1-smoothstep(Math.abs(x),.015,.03))*smoothstep(z,.063,.086)
   const stubble=smoothstep(y,1.523,1.577)*(1-smoothstep(y,1.585,1.66))*smoothstep(z,-.055,.05)
   shade+=.16*smoothstep(z,-.03,.07)-.22*collar-.28*lip-.19*stubble
   tone.multiplyScalar(1.65+.78*shade)
  }else if(slot==='Eye')shade=.37+.62*smoothstep(tone.r,.08,.68)
  else { shade+=.15*Math.sin(236*x-68*z);tone.multiply(rgb.clone().setHex(0x463326)) }
  position.push(lerp(x*1.12,.058*Math.tanh(x/.052),collar),height,depth)
  joints.push(head,neck,0,0);weights.push(weight,1-weight,0,0)
  uv.push((id+.5)/8,shade);paint(colors,tone)
 }
 for(let i=0;i<src.index.count;i+=3){
  const a=remap[src.index.getX(i)],b=remap[src.index.getX(i+1)],c=remap[src.index.getX(i+2)]
  if(a>=0&&b>=0&&c>=0)indices.push(a,b,c)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(position,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setAttribute('skinIndex',new T.Uint8BufferAttribute(joints,4))
 g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 g.setIndex(indices);g.computeVertexNormals()
 emit('Suit_Head',slot,g,colors)
}
doc.buffers=[{byteLength:total}];doc.bufferViews=views;doc.accessors=accessors
const text=Buffer.from(JSON.stringify(doc))
const meta=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)])
const header=Buffer.alloc(20),bin=Buffer.alloc(8)
header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+total+meta.length,8)
header.writeUInt32LE(meta.length,12);header.write('JSON',16)
bin.writeUInt32LE(total);bin.write('BIN',4)
const output=Buffer.concat([header,meta,bin,...buffers])
writeFileSync(process.argv[2]??root+'webapp/public/assets/tirana-streets/living/city-civilian.glb',output)
console.log({vertices,triangles,bytes:output.length,sha256:sha256(output)})
