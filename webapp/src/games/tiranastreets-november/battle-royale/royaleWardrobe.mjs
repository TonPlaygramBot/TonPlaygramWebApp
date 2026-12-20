import * as T from 'three';
import {hideAuthoredPlayerWeapon} from '../street-career/humanoidRig.mjs';

// Authored jersey, piping and hair tones. No changes to shared GLB materials.
const kits = [
  [0x105461,0x9fefd7,0x251c1b], [0x923e2e,0xf9b55e,0x382620],
  [0x23395c,0x87c9ff,0x251e21], [0x693756,0xffab98,0x5b3927],
  [0x315341,0xd0df7a,0x16161a], [0x654422,0xffcb79,0x382b24]
];
const cuts = new WeakMap();
const nightParts = new WeakMap();

// Night's exported shell and earpieces sit behind the skull in bind pose.
// Move just those rigid islands in the normalized avatar's frame. The same
// batches contain the jacket and goggles, so translating their joint would
// move the lenses too. All actors share one correction per source mesh.
function fitNightHeadwear(mesh,root,owned) {
  if(!mesh.isSkinnedMesh)return;
  const shell=mesh.name==='Batch_Ballistic_nylon';
  if(!shell&&mesh.name!=='Batch_Graphite')return;
  const source=mesh.geometry;
  let item=nightParts.get(source);
  if(!item) {
    const head=mesh.skeleton.bones.findIndex(b=>b.name==='head');
    if(head<0)return;
    const geometry=source.clone(),{position,skinIndex,skinWeight}=geometry.attributes;
    const local=new T.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
    const toModel=new T.Matrix3().setFromMatrix4(local).invert();
    const shift=new T.Vector3(0,shell?-.033:-.008,.047).applyMatrix3(toModel);
    const point=new T.Vector3();
    for(let i=0;i<position.count;i++) {
      if(skinIndex.getX(i)!==head||skinWeight.getX(i)<.99)continue;
      point.fromBufferAttribute(position,i).applyMatrix4(local);
      if(!shell&&point.z>-.06)continue; // Leave the front lens mount in place.
      position.setXYZ(i,position.getX(i)+shift.x,position.getY(i)+shift.y,position.getZ(i)+shift.z);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    item={geometry,users:0};
    nightParts.set(source,item);
  }
  item.users++;
  mesh.geometry=item.geometry;
  owned.push(()=>{
    mesh.geometry=source;
    if(--item.users===0){item.geometry.dispose();nightParts.delete(source);}
  });
}

// The two athletes share a skin atlas with the base outfit. Store a neutral
// position once per source. The seam pattern then deforms with skinning
// without extra meshes, a replacement skin texture or a shader per colour.
function bindPattern(mesh, root, owned) {
  const source = mesh.geometry;
  let item = cuts.get(source);
  if (!item) {
    const geometry = source.clone();
    const count = geometry.attributes.position.count;
    const pattern = new Float32Array(count * 3);
    const p = new T.Vector3();
    const transform = new T.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
    for (let i=0;i<count;i++) {
      mesh.getVertexPosition(i,p).applyMatrix4(transform).toArray(pattern,i*3);
    }
    geometry.setAttribute('kitRest',new T.BufferAttribute(pattern,3));
    item = {geometry,users:0};
    cuts.set(source,item);
  }
  item.users++;
  mesh.geometry = item.geometry;
  owned.push(()=>{
    mesh.geometry = source;
    if (--item.users===0) { item.geometry.dispose(); cuts.delete(source); }
  });
}

const tailoring = `
  float x = abs(vKit.x), y = vKit.y;
  float collar = 1.522 - max(0.,.101-x)*.84;
  float seam = .136 + .05*smoothstep(1.,1.41,y);
  if (y < collar && x < cuff) {
    vec3 dye = kitColor;
    float zip = 1.0-smoothstep(.004,.009,x);
    float shoulder = smoothstep(1.302,1.313,y+x*.21);
    dye *= .74 + .26*shoulder;
    if (x>seam && x<.246) dye *= .55;
    if (x>cuff-.057 || y>collar-.027 || y<1.014) dye *= .52;
    if (abs(y+x*.21-1.298)<.008 || abs(x-cuff+.069)<.008 || abs(y-1.023)<.006)
      dye = kitTape;
    if (vKit.z>.005) {
      dye = mix(dye,kitTape*.55,zip);
      if (vKit.x>.064 && vKit.x<.108 && abs(y-.274*x-1.327)<.009) dye = kitTape;
    }
    if (y<.98) {
      dye=vec3(.018,.032,.053);
      if (x>.12 && abs(vKit.z+.035)<.010) dye=mix(dye,kitTape,.44);
      if (abs(y-.194)<.008) dye=kitTape;
      if (y<.155) {
        dye=vec3(.009,.013,.019);
        if (y<.046 || abs(y+vKit.z*.35-.105)<.009) dye=vec3(.66,.71,.74);
        if (abs(y-.139)<.007) dye=kitTape;
      }
    }
    diffuseColor.rgb = dye;
  }
`;

function shirt(material, colours, female) {
  material.roughness=.88;
  material.metalness=0;
  material.customProgramCacheKey=()=> 't27-royale-tracksuit-v1';
  material.onBeforeCompile = shader=>{
    shader.uniforms.kitColor={value:new T.Color(colours[0])};
    shader.uniforms.kitTape={value:new T.Color(colours[1])};
    shader.uniforms.cuff={value:female ? .58 : .637};
    shader.vertexShader='attribute vec3 kitRest; varying vec3 vKit;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vKit=kitRest;');
    shader.fragmentShader='varying vec3 vKit; uniform vec3 kitColor,kitTape; uniform float cuff;\n'+shader.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\n'+tailoring);
  };
}

export function fitRoyaleWardrobe(root,model,assetId,seed,ally=false) {
  const athlete=assetId==='royale-adrian'||assetId==='royale-maya';
  const palette=ally?0:1+(seed%5);
  const colors=kits[palette], owned=[];
  root.updateMatrixWorld(true);
  hideAuthoredPlayerWeapon(model);
  const head=athlete&&model.getObjectByName('Head');
  model.traverse(mesh=>{
    // Hair on the two Quaternius athletes uses a duplicate armature.
    // Redirect the clone's hair weights to the animated skull while preserving
    // its neutral offset. SkeletonUtils shares the source inverse array.
    const skin=mesh.skeleton;
    const index=head&&skin?skin.bones.findIndex(b=>b.name==='Head_1'):-1;
    if(index>=0){
      const original=skin.bones[index], inverses=skin.boneInverses;
      skin.boneInverses=inverses.slice();
      skin.boneInverses[index]=head.matrixWorld.clone().invert().multiply(original.matrixWorld).multiply(inverses[index]);
      skin.bones[index]=head;
      owned.push(()=>{skin.bones[index]=original;skin.boneInverses=inverses;});
    }
    if(assetId==='royale-night')fitNightHeadwear(mesh,root,owned);
    if(!mesh.isMesh||!mesh.material?.isMeshStandardMaterial)return;
    const original=mesh.material, name=original.name;
    const jersey=athlete&&/^MI_Superhero/.test(name);
    const hair=athlete&&/^MI_Hair/.test(name);
    const suit=assetId==='royale-operator'&&/^(Suit|Hair|Tie)$/.test(name);
    const newKit=(assetId==='royale-field'||assetId==='royale-night')&&/^(Olive field carrier|Ballistic nylon|Graphite)$/.test(name);
    const fabric=/^(Mark_Kitel_1|pol_jaket|Mark_Pants_1|pol_pants)$/.test(name);
    if(!jersey&&!hair&&!suit&&!fabric&&!newKit)return;
    const mat=mesh.material=original.clone();
    owned.push(()=>{mesh.material=original;mat.dispose();});
    if(jersey) {
      bindPattern(mesh,root,owned);
      shirt(mat,colors,assetId==='royale-maya');
    } else if(hair||name==='Hair')mat.color.setHex(colors[2]);
    else if(suit)mat.color.setHex(colors[name==='Tie'?1:0]);
    else if(newKit) {
      // Slight per-person differences on cloth, leaving faces and lenses alone.
      const accent=ally ? 0x234052 : [0x404955,0x604f47,0x2c3a50,0x4c484e,0x505643,0x544d3e][palette];
      mat.color.lerp(new T.Color(accent),name==='Graphite'?.12:.21);
    } else mat.color.lerp(new T.Color(colors[0]),.48);
  });
  root.userData.royaleKit=palette;
  return ()=>{for(const release of owned)release();owned.length=0;};
}
