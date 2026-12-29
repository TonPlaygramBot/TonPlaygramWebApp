// Rebuild the small motion-only reference for the other Career bodies.
// Run from repo root with node webapp/scripts/sample-turi-career.mjs.
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {CAREER_TURI} from '../src/config/playerCharacter.js';
import {humanoidBones} from '../src/games/tiranastreets-november/street-career/humanoidRig.mjs';

const bytes=await readFile(new URL('../public'+CAREER_TURI.url,import.meta.url));
if(createHash('sha256').update(bytes).digest('hex')!==CAREER_TURI.sha256)throw Error('Unexpected Turi source');
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
const bones=humanoidBones(scene);
const point=name=>bones.get(name).getWorldPosition(new T.Vector3());
const joints=['hips','spine2','head'];
const limbs=['left','right'].flatMap(side=>[
  ['arm','forearm'],['forearm','hand'],['upleg','leg'],['leg','foot'],['foot','toebase']
].map(pair=>pair.map(name=>side+name)));
const mixer=new T.AnimationMixer(scene);
const clips=animations.map(clip=>{
  mixer.stopAllAction();
  const action=mixer.clipAction(clip).reset().play();
  const count=Math.round(clip.duration*(clip.name==='Idle'?10:30));
  const frames=[];
  // Sample body-space directions, not joint-local rotations. The citizen and
  // guest models have different bone axes, shoulder widths and limb lengths.
  for(let i=0;i<count;i++){
    action.time=i*clip.duration/count;
    mixer.update(0);
    scene.updateMatrixWorld(true);
    const q=joints.flatMap(name=>bones.get(name).getWorldQuaternion(new T.Quaternion()).toArray());
    const axes=limbs.flatMap(([start,end])=>point(end).sub(point(start)).normalize().toArray());
    frames.push([...q,...axes].map(v=>Math.round(v*1000)));
  }
  return {name:clip.name,duration:clip.duration,frames};
});
const target='../src/games/tiranastreets-november/street-career/data/careerMotion.json';
await writeFile(new URL(target,import.meta.url),JSON.stringify({source:CAREER_TURI.sha256,joints,limbs,clips})+'\n');
