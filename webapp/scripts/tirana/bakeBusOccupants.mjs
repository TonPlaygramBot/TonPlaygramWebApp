// Node 24. Bake our existing population rig once for the articulated fleet.
// A single skinned pose for each job avoids updating a skeleton per rider.
import {readFile,writeFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
import {aim,reach} from '../../src/games/shared/seatedRig.ts';

const folder=new URL('../../public/assets/tirana-streets/population/',import.meta.url);
const v=(x,y,z)=>new T.Vector3(x,y,z);
const origin=v(0,.56,0);
const output=new T.Scene();
const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.83});

function install(name,parts,center=false){
 const geo=mergeGeometries(parts);
 if(center)geo.translate(-origin.x,-origin.y,-origin.z);
 const item=new T.Mesh(geo,material);
 item.name=name;
 output.add(item);
 console.log(name,geo.index.count/3,'triangles');
}

async function citizen(index){
 const file=await readFile(new URL('citizen-'+index+'.glb',folder));
 const end=20+file.readUInt32LE(12);
 const json=JSON.parse(file.toString('utf8',20,end));
 const images=new Map();
 for(const mat of json.materials){
  const pbr=mat.pbrMetallicRoughness,ref=pbr.baseColorTexture;
  if(!ref)continue;
  const {bufferView}=json.images[json.textures[ref.index].source];
  const view=json.bufferViews[bufferView],start=end+8+(view.byteOffset||0);
  const bitmap=await sharp(file.subarray(start,start+view.byteLength)).removeAlpha().raw().toBuffer({resolveWithObject:true});
  images.set(mat.name,bitmap);
  delete pbr.baseColorTexture;
 }
 // Give the GLTF loader the original binary skin data with no DOM texture requests.
 const header=JSON.stringify(json);
 file.fill(32,20,end);file.write(header,20);
 const {scene}=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
 return {scene,images};
}

function fit(scene,driver){
 const root=new T.Group();root.add(scene);
 scene.scale.multiplyScalar(1.71/new T.Box3().setFromObject(scene).getSize(v()).y);
 scene.position.sub(scene.getObjectByName('Hips').getWorldPosition(v()));
 for(const arm of ['Left','Right']){
  const sign=arm==='Left'?1:-1,x=sign*.104;
  reach(root,[arm+'UpLeg',arm+'Leg',arm+'Foot'],v(x,-.34,.43),v(x,.06,.72));
  const foot=scene.getObjectByName(arm+'Foot');
  aim(root,foot,scene.getObjectByName(arm+'ToeBase'),foot.getWorldPosition(v()).add(v(0,-.04,.18)));
  const target=driver?v(sign*.225,.491,.292):v(sign*.13,.087,.23);
  reach(root,[arm+'Arm',arm+'ForeArm',arm+'Hand'],target,v(sign*.35,0,.105));
  const hand=scene.getObjectByName(arm+'Hand');
  aim(root,hand,scene.getObjectByName(arm+'HandMiddle1'),target.clone().add(driver?v(-sign*.026,.051,.079):v(-sign*.055,-.022,.076)));
  if(driver){
   // Wrap each finger over the rim and inwards towards the palm.
   for(const finger of ['Index','Middle','Ring','Pinky']){
    const bones=[1,2,3,4].map(i=>scene.getObjectByName(arm+'Hand'+finger+i));
    const bends=[v(-sign*.032,-.009,.008),v(-sign*.008,-.021,-.012),v(sign*.008,-.008,-.018)];
    bends.forEach((bend,i)=>aim(root,bones[i],bones[i+1],bones[i].getWorldPosition(v()).add(bend)));
   }
  }
 }
 root.updateMatrixWorld(true);
}

function paintMesh(mesh,images,budget){
 const {position:pos,uv}=mesh.geometry.attributes;
 const points=new Float32Array(pos.count*3),colours=new Float32Array(points.length);
 const point=v(),tint=new T.Color();
 const image=images.get(mesh.material.name);
 const hair=new T.Color(0x352823);
 for(let i=0;i<pos.count;i++){
  const y=pos.getY(i),x=Math.abs(pos.getX(i)),z=pos.getZ(i);
  mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
  if(mesh.name==='Wolf3D_Outfit_Top'&&y<1.08&&x<.25){
   // Gather the long hem before the cushion and the seat back.
   point.y=Math.max(-.07,point.y*.18);
   point.z=Math.max(-.14,point.z);
  }
  point.toArray(points,i*3);
  if(image){
   const {data,info:{width,height}}=image;
   const row=Math.min(height-1,Math.max(0,Math.floor(uv.getY(i)*height)));
   const col=Math.min(width-1,Math.max(0,Math.floor(uv.getX(i)*width)));
   const j=(row*width+col)*3;
   tint.setRGB(data[j]/255,data[j+1]/255,data[j+2]/255,T.SRGBColorSpace);
  }else tint.copy(mesh.material.color);
  if(mesh.name==='Wolf3D_Outfit_Top')tint.setHex(0xffffff);
  if(mesh.name==='Wolf3D_Head'){
   const line=1.745+.45*z-.24*x+.012*Math.sin(32*z);
   tint.lerp(hair,T.MathUtils.smoothstep(y,line-.006,line+.012));
  }
  tint.toArray(colours,i*3);
 }
 const [indices]=MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(mesh.geometry.index.array),points,3,
  colours,3,[.08,.08,.08],null,budget*3,.18,['Permissive']);
 const [remap,n]=MeshoptSimplifier.compactMesh(indices);
 const vertices=new Float32Array(n*3),rgb=new Uint8Array(n*3);
 for(let i=0;i<pos.count;i++){
  const j=remap[i];
  if(j>=n)continue;
  vertices.set(points.subarray(i*3,i*3+3),j*3);
  for(let k=0;k<3;k++)rgb[j*3+k]=Math.round(255*colours[i*3+k]);
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(vertices,3));
 geo.setAttribute('color',new T.BufferAttribute(rgb,3,true));
 geo.setIndex(new T.BufferAttribute(new Uint16Array(indices),1));
 geo.computeVertexNormals();
 return geo;
}

await MeshoptSimplifier.ready;
for(const index of [0,1]){
 const {scene,images}=await citizen(index);
 fit(scene,index===1);
 const part=(name,count)=>paintMesh(scene.getObjectByName(name),images,count);
 install(index?'Pilot':'Rider',[part('Wolf3D_Body',index?1050:380),part('Wolf3D_Outfit_Bottom',340),part('Wolf3D_Outfit_Footwear',160)]);
 install(index?'Uniform':'Jacket',[part('Wolf3D_Outfit_Top',540)]);
 const head=[part('Wolf3D_Head',970),part('EyeLeft',58),part('EyeRight',58)];
 const beard=scene.getObjectByName('Wolf3D_Beard');
 if(beard)head.push(paintMesh(beard,images,110));
 install(index?'Bearded':'Clean',head,true);
}
// GLTFExporter expects a FileReader for its binary Blob in Node.
globalThis.FileReader=class {
 async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}
};
const data=await new GLTFExporter().parseAsync(output,{binary:true});
await writeFile(new URL('bus-occupants.glb',folder),new Uint8Array(data));
