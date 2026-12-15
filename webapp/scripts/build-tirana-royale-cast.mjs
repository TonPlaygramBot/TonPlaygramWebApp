// Offline build for the two local Royale uniforms. Preserve attribution, bind
// matrices, material maps, and skin weights. Source GLBs stay in Career.
import {readFileSync,writeFileSync} from 'node:fs';
import {MeshoptSimplifier} from 'meshoptimizer';

const root=new URL('../public/assets/tirana-streets/',import.meta.url);
const names={root:'Hips',spine05:'Spine',spine04:'Spine1',spine03:'Spine2',
  spine02:'BackUpper',spine01:'Thorax',neck01:'Neck'};
for(const [suffix,side] of [['L','Left'],['R','Right']]) {
  for(const [key,target] of Object.entries({
    upperleg01:'UpLeg',lowerleg01:'Leg',foot:'Foot','toe1-1':'ToeBase',
    clavicle:'Shoulder',upperarm01:'Arm',lowerarm01:'ForeArm',wrist:'Hand'
  })) names[key+'.'+suffix]=side+target;
  for(const [i,part] of ['Thumb','Index','Middle','Ring','Pinky'].entries())
    for(let j=1;j<=3;j++) names['finger'+(i+1)+'-'+j+'.'+suffix]=side+'Hand'+part+j;
}

function build(input,output) {
  const glb=readFileSync(new URL('albanian-forces/glb/'+input+'.glb',root));
  const end=20+glb.readUInt32LE(12);
  const doc=JSON.parse(glb.toString('utf8',20,end));
  const chunks=doc.bufferViews.map(view=>glb.subarray(end+8+view.byteOffset,end+8+view.byteOffset+view.byteLength));
  const read=index=>{
    const a=doc.accessors[index], b=chunks[a.bufferView];
    const View=({5121:Uint8Array,5123:Uint16Array,5126:Float32Array})[a.componentType];
    if(!View||a.byteOffset||doc.bufferViews[a.bufferView].byteStride) throw Error('Unsupported source layout');
    return new View(b.buffer,b.byteOffset,b.byteLength/View.BYTES_PER_ELEMENT);
  };
  function replace(index,values,count) {
    const a=doc.accessors[index];
    a.count=count;
    chunks[a.bufferView]=Buffer.from(values.buffer,values.byteOffset,values.byteLength);
    if(a.max||a.min){
      const size=values.length/count;
      a.min=Array(size).fill(Infinity);a.max=Array(size).fill(-Infinity);
      values.forEach((v,i)=>{a.min[i%size]=Math.min(a.min[i%size],v);a.max[i%size]=Math.max(a.max[i%size],v);});
    }
  }
  // Remove department lettering. Match the game's existing skeleton names
  // offline so the runtime can keep using the same locomotion and pose layers.
  for(const n of doc.nodes) {
    if(Object.hasOwn(names,n.name)) n.name=names[n.name];
    if(n.mesh!==undefined && doc.meshes[n.mesh].name.startsWith('Text.')) {
      delete n.mesh;delete n.skin;n.name='Royale blank panel';
    }
  }
  const keep=new Map();
  for(const n of doc.nodes) if(n.mesh!==undefined){
    if(!keep.has(n.mesh))keep.set(n.mesh,keep.size);
    n.mesh=keep.get(n.mesh);
  }
  doc.meshes=[...keep.keys()].map(key=>doc.meshes[key]);
  let triangles=0;
  for(const mesh of doc.meshes) for(const p of mesh.primitives) {
    const pos=read(p.attributes.POSITION),normal=read(p.attributes.NORMAL);
    const uv=read(p.attributes.TEXCOORD_0);
    const indices=Uint32Array.from(read(p.indices));
    const count=pos.length/3;
    // Retain UV islands, hard edges and the source joints on every survivor.
    const attributes=new Float32Array(count*5);
    for(let i=0;i<count;i++){
      attributes.set(normal.subarray(3*i,3*i+3),5*i);
      attributes.set(uv.subarray(2*i,2*i+2),5*i+3);
    }
    const fraction=mesh.name.startsWith('Anatomical')?.22:mesh.name.startsWith('Eyeballs')?.3:.18;
    const [reduced]=MeshoptSimplifier.simplifyWithAttributes(indices,pos,3,attributes,5,
      [.025,.025,.025,.06,.06],null,3*Math.floor(indices.length/3*fraction),.013,['Regularize']);
    const [remap,total]=MeshoptSimplifier.compactMesh(reduced);
    if(!total||total>65535)throw Error('Invalid compact vertex count');
    for(const index of Object.values(p.attributes)) {
      const old=read(index), stride=old.length/count;
      const compact=new old.constructor(total*stride);
      for(let i=0;i<count;i++)if(remap[i]<total)
        compact.set(old.subarray(i*stride,(i+1)*stride),remap[i]*stride);
      replace(index,compact,total);
    }
    replace(p.indices,Uint16Array.from(reduced),reduced.length);
    triangles+=reduced.length/3;
  }
  // Repack referenced accessors and images, excluding the removed lettering.
  const used=new Map(),views=[],data=[];
  let bytes=0;
  function view(i) {
    const b=chunks[i];
    views.push({...doc.bufferViews[i],byteOffset:bytes,byteLength:b.length});
    const pad=Buffer.alloc((4-b.length%4)%4);
    bytes+=b.length+pad.length;data.push(b,pad);
    return views.length-1;
  }
  function use(i) {
    if(!used.has(i))used.set(i,used.size);
    return used.get(i);
  }
  for(const mesh of doc.meshes) for(const p of mesh.primitives) {
    for(const k of Object.keys(p.attributes))p.attributes[k]=use(p.attributes[k]);
    p.indices=use(p.indices);
  }
  for(const skin of doc.skins)skin.inverseBindMatrices=use(skin.inverseBindMatrices);
  // The source preview clips hold the arms in a neutral fitting pose and
  // override the Royale gestures. Let its shared skeleton solver own movement.
  delete doc.animations;
  doc.accessors=[...used.keys()].map(i=>({...doc.accessors[i],bufferView:view(doc.accessors[i].bufferView)}));
  for(const image of doc.images)image.bufferView=view(image.bufferView);
  doc.bufferViews=views;doc.buffers=[{byteLength:bytes}];
  doc.asset.generator='Tirana 27 • Royale wardrobe / meshoptimizer';
  const json=Buffer.from(JSON.stringify(doc));
  const size=json.length+(4-json.length%4)%4;
  const head=Buffer.alloc(20+size+8,32);
  head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(head.length+bytes,8);
  head.writeUInt32LE(size,12);head.write('JSON',16);json.copy(head,20);
  head.writeUInt32LE(bytes,20+size);head.write('BIN\0',24+size);
  writeFileSync(new URL('battle-royale/'+output+'.glb',root),Buffer.concat([head,...data]));
  console.log(output,triangles,'triangles,',head.length+bytes,'bytes');
}

await MeshoptSimplifier.ready;
build('army_soldier','field');
build('renea_officer','night');
