// @vitest-environment node
import {expect,test} from 'vitest'
import {compactAvatarGlb} from './glbCompact'

type Doc=Record<string,any>
const J=0x4e4f534a,B=0x004e4942
function fixture(change:(doc:Doc,binary:Uint8Array)=>void=()=>{}):ArrayBuffer{
 const N=999,base=new Float32Array(N*3),morph=new Float32Array(N*3),zero=new Float32Array(N*3),unref=new Float32Array(N*3)
 base[0]=.5;morph[3]=.125;new Uint32Array(morph.buffer)[7]=0x80000000;unref.fill(7)
 const arr=[base,morph,zero,unref],binary=new Uint8Array(arr.reduce((sum,x)=>sum+x.byteLength,0));let off=0
 const views=arr.map(x=>{binary.set(new Uint8Array(x.buffer),off);const v={buffer:0,byteOffset:off,byteLength:x.byteLength};off+=x.byteLength;return v})
 const doc:Doc={asset:{version:'2.0'},buffers:[{byteLength:binary.length}],bufferViews:views,accessors:arr.map((_,i)=>({bufferView:i,componentType:5126,count:N,type:'VEC3'})),meshes:[{primitives:[{attributes:{POSITION:0},targets:[{POSITION:1},{POSITION:2}]}]}],nodes:[{mesh:0}],scenes:[{nodes:[0]}],scene:0}
 change(doc,binary)
 const text=new TextEncoder().encode(JSON.stringify(doc)),pad=Math.ceil(text.length/4)*4,out=new ArrayBuffer(28+pad+binary.length),d=new DataView(out),u=new Uint8Array(out)
 d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,out.byteLength,true);d.setUint32(12,pad,true);d.setUint32(16,J,true);u.fill(32,20,20+pad);u.set(text,20);d.setUint32(20+pad,binary.length,true);d.setUint32(24+pad,B,true);u.set(binary,28+pad);return out
}
function parse(a:ArrayBuffer){const d=new DataView(a),n=d.getUint32(12,true);return {j:JSON.parse(new TextDecoder().decode(new Uint8Array(a,20,n))) as Doc,a,start:28+n}}
function raw(p:ReturnType<typeof parse>,i:number){
 const a=p.j.accessors[i],out=new Uint32Array(a.count*3),v=p.j.bufferViews
 if(a.bufferView!==undefined)out.set(new Uint32Array(p.a,p.start+(v[a.bufferView].byteOffset??0)+(a.byteOffset??0),a.count*3))
 if(a.sparse){const s=a.sparse,d=new DataView(p.a),x=p.start+v[s.indices.bufferView].byteOffset,y=p.start+v[s.values.bufferView].byteOffset
  for(let k=0;k<s.count;k++){const i=s.indices.componentType===5121?d.getUint8(x+k):s.indices.componentType===5123?d.getUint16(x+k*2,true):d.getUint32(x+k*4,true);out.set(new Uint32Array(p.a,y+k*12,3),i*3)}
 }return out
}
function viewBytes(p:ReturnType<typeof parse>,i:number){const v=p.j.bufferViews[i];return new Uint8Array(p.a,p.start+(v.byteOffset??0),v.byteLength)}
test('lossless sparse rows, implicit zeros and unreferenced accessors; input and signed-zero bits remain exact',()=>{
 const src=fixture(),copy=src.slice(0),out=compactAvatarGlb(src),a=parse(src),b=parse(out)
 expect(out.byteLength).toBeLessThan(src.byteLength);expect(new Uint8Array(src)).toEqual(new Uint8Array(copy));expect(b.j.accessors.length).toBe(3)
 expect(b.j.accessors[1].sparse.count).toBe(2);expect(b.j.accessors[1].sparse.indices.componentType).toBe(5123);expect(b.j.accessors[2].bufferView).toBeUndefined()
 for(let i=0;i<3;i++)expect(raw(a,i)).toEqual(raw(b,i))
 expect(compactAvatarGlb(out)).toBe(out)
})
test('preserves a shared ordinary accessor rather than converting it to sparse',()=>{const out=compactAvatarGlb(fixture(j=>j.meshes[0].primitives[0].attributes.NORMAL=1));expect(parse(out).j.accessors[1].sparse).toBeUndefined()})
test('retains referenced animation, skin, image and all ordinary data while removing only unused accessors',()=>{
 const src=fixture((j,binary)=>{
  const off=j.bufferViews[3].byteOffset; const png=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/f0sAAAAASUVORK5CYII='),c=>c.charCodeAt(0))
  new Float32Array(binary.buffer,off,16).set([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);new Float32Array(binary.buffer,off+64,2).set([0,1]);new Float32Array(binary.buffer,off+72,6).set([0,0,0,0,.01,0]);binary.set(png,off+96)
  j.bufferViews[3].byteLength=96;j.bufferViews.push({buffer:0,byteOffset:off+96,byteLength:png.byteLength})
  j.accessors[3]={bufferView:3,componentType:5126,count:1,type:'MAT4'};j.accessors.push({bufferView:3,byteOffset:64,componentType:5126,count:2,type:'SCALAR',min:[0],max:[1]},{bufferView:3,byteOffset:72,componentType:5126,count:2,type:'VEC3'})
  j.nodes.push({name:'Joint'});j.scenes[0].nodes.push(1);j.skins=[{inverseBindMatrices:3,joints:[1]}];j.animations=[{samplers:[{input:4,output:5}],channels:[{sampler:0,target:{node:1,path:'translation'}}]}];j.images=[{bufferView:4,mimeType:'image/png'}]
 })
 const out=compactAvatarGlb(src),a=parse(src),b=parse(out);expect(out.byteLength).toBeLessThan(src.byteLength)
 expect(b.j.accessors[b.j.skins[0].inverseBindMatrices].type).toBe('MAT4');expect(viewBytes(a,3)).toEqual(viewBytes(b,b.j.accessors[b.j.skins[0].inverseBindMatrices].bufferView))
 expect(b.j.accessors[b.j.animations[0].samplers[0].input].byteOffset).toBe(64);expect(b.j.accessors[b.j.animations[0].samplers[0].output].byteOffset).toBe(72)
 expect(viewBytes(a,4)).toEqual(viewBytes(b,b.j.images[0].bufferView));expect(b.j.animations[0].channels).toEqual(a.j.animations[0].channels)
})
const invalidCases:[string,(j:Doc)=>void][]=[
 ['unknown extension',(j:Doc)=>j.extensionsUsed=['EXT_meshopt_compression']],
 ['unknown nested extension',(j:Doc)=>j.meshes[0].primitives[0].extensions={KHR_draco_mesh_compression:{bufferView:3}}],
 ['existing sparse',(j:Doc)=>j.accessors[1].sparse={count:1}],
 ['out-of-bounds accessor',(j:Doc)=>j.accessors[1].count=99999],
 ['invalid component type',(j:Doc)=>j.accessors[1].componentType=999],
 ['invalid stride',(j:Doc)=>j.bufferViews[1].byteStride=13],
 ['external buffer',(j:Doc)=>j.buffers[0].uri='https://example.invalid/model.bin'],
 ['empty buffer URI',(j:Doc)=>j.buffers[0].uri=''],
 ['external image',(j:Doc)=>j.images=[{uri:'https://example.invalid/photo.png'}]],
 ['embedded image without supported MIME',(j:Doc)=>j.images=[{bufferView:3}]],
 ['unrecognized top-level data',(j:Doc)=>j.vendorData={accessor:3}],
]
test.each(invalidCases)('returns the same input for unsupported or invalid %s',(_,change)=>{const src=fixture(change);expect(compactAvatarGlb(src)).toBe(src)})
test('returns untouched malformed/truncated headers and hard-caps working input',()=>{
 const short=fixture().slice(0,-3);expect(compactAvatarGlb(short)).toBe(short)
 const huge=new ArrayBuffer(64*1024*1024+4);expect(compactAvatarGlb(huge)).toBe(huge)
})

test('returns unchanged if no savings are available',()=>{const src=fixture(j=>{Object.assign(j.meshes[0].primitives[0].attributes,{NORMAL:1,_QA:2,_QA2:3})});expect(compactAvatarGlb(src)).toBe(src)})
test('nonfinite morph data falls back to the original buffer',()=>{const src=fixture((j,binary)=>new Float32Array(binary.buffer,j.bufferViews[1].byteOffset,1).set([Infinity]));expect(compactAvatarGlb(src)).toBe(src)})
