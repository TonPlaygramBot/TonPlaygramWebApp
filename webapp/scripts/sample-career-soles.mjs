// From webapp run ./node_modules/.bin/vite-node scripts/sample-career-soles.mjs
// after regenerating careerMotion.json or changing a fitted body. Pass --check
// to verify the checked-in curves against the real meshes without writing.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {careerCharacters} from '../src/games/tiranastreets-november/street-career/careerCast';
import {fitCareerCharacter,careerMotionRole} from '../src/games/tiranastreets-november/street-career/fitCareerCharacter';
import {careerMotionClips} from '../src/games/tiranastreets-november/street-career/careerMotionClips';

// Geometry-only decode. The wardrobe still builds the correct proportions
// for each companion. Its lettering and the GLB images are not needed.
globalThis.self=globalThis;
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})})};
globalThis.ProgressEvent=class{};
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new T.Texture()}));
const file=fileURLToPath(new URL('../src/games/tiranastreets-november/street-career/data/careerSoles.json',import.meta.url));
const curves={};
const checking=process.argv.includes('--check');
let worst=0,frames=0,between=0;
const v=new T.Vector3();
for(const role of [careerMotionRole(undefined,'rpm-current'),...careerCharacters.slice(1)]){
  const bytes=await readFile(new URL('../public'+role.url,import.meta.url));
  if(createHash('sha256').update(bytes).digest('hex')!==role.sha256)throw Error('Unexpected rig '+role.id);
  const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const {root,clips}=fitCareerCharacter(gltf.scene,role);
  // Regeneration always starts with the uncorrected Turi cycles.
  const source=checking?clips:careerMotionClips(root);
  const soles=[];
  root.traverse(mesh=>{
    if(!mesh.isSkinnedMesh)return;
    const indices=[];
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      if(mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).y<.10)indices.push(i);
    }
    if(indices.length)soles.push({mesh,indices});
  });
  const mixer=new T.AnimationMixer(root);
  const offsets={};
  for(const clip of source){
    const action=mixer.clipAction(clip).play();
    const samples=[];
    // Fast rotation between native keys swings the foot through the floor.
    // Keep the original rotation tracks. Sample only the vertical residual
    // more often and independently check halfway between the baked samples.
    const rate=clip.name==='Run'?4:clip.name==='Walk'?2:1;
    const count=(clip.tracks[0].times.length-1)*rate;
    const subdivisions=checking?2:1;
    for(let i=0;i<count*subdivisions;i++){
      mixer.setTime(i*clip.duration/(count*subdivisions));
      root.updateMatrixWorld(true);
      let y=Infinity;
      for(const {mesh,indices} of soles)for(const i of indices){
        y=Math.min(y,mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).y);
      }
      if(!Number.isFinite(y)||Math.abs(y)>.15)throw Error('Invalid sole height for '+role.id);
      if(checking && i%2){between=Math.max(between,Math.abs(y));continue;}
      worst=Math.max(worst,Math.abs(y));
      samples.push(Math.round(-y*10000));
      frames++;
    }
    action.stop();
    offsets[clip.name]=samples;
  }
  curves[role.id]={sha256:role.sha256,height:role.height,offsets};
}
console.log(Object.keys(curves).length,'rigs,',frames,'keys, maximum sole error (mm)',(worst*1000).toFixed(3));
if(!checking)await writeFile(file,JSON.stringify(curves)+'\n');
else {
  console.log('Maximum error between baked keys (mm)',(between*1000).toFixed(3));
  if(worst>.0001 || between>.015)throw Error('Regenerate Career sole corrections');
}
