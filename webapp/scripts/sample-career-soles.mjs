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
let worst=0,frames=0,between=0,midpoint=0;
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
  function soleHeight(time){
    mixer.setTime(time);
    root.updateMatrixWorld(true);
    let y=Infinity;
    for(const {mesh,indices} of soles)for(const i of indices){
      y=Math.min(y,mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).y);
    }
    if(!Number.isFinite(y)||Math.abs(y)>.15)throw Error('Invalid sole height for '+role.id);
    return y;
  }
  for(const clip of source){
    const action=mixer.clipAction(clip).play();
    if(checking){
      // Verify the actual mixer track, including the interval back to frame
      // zero. The probes at 3/8 and 5/8 are independent of the bake.
      const times=clip.tracks.find(track=>track.name.endsWith('.position')).times;
      for(let i=0;i<times.length-1;i++){
        worst=Math.max(worst,Math.abs(soleHeight(times[i])));
        frames++;
        for(let j=1;j<8;j++){
          const time=T.MathUtils.lerp(times[i],times[i+1],j/8);
          const error=Math.abs(soleHeight(time));
          between=Math.max(between,error);
          if(j===4)midpoint=Math.max(midpoint,error);
        }
      }
    }else{
      // Retain each original support key. Rapid changes in the lowest point
      // (heel to toe, or one shoe to the other) need shorter intervals.
      const baseRate=clip.name==='Run'?4:clip.name==='Walk'?2:1;
      const count=clip.tracks[0].times.length-1;
      const measured=new Map(),rates=[],values=[];
      function correction(frame){
        if(!measured.has(frame)){
          const height=soleHeight(frame*clip.duration/count);
          worst=Math.max(worst,Math.abs(height));
          measured.set(frame,-height*10000);
        }
        return measured.get(frame);
      }
      function bake(frame,rate,start,end){
        // Measure against the quantized endpoints the player will actually
        // interpolate. A shoe can touch down and take the load well before
        // the first quarter. Keep these probes within 0.35 mm.
        for(const t of [.5,.25,.75,.125,.875]){
          const offset=correction(frame+t/rate);
          if(Math.abs(offset-T.MathUtils.lerp(start,end,t))<=3.5)continue;
          if(rate>=512)throw Error('Could not resolve sole contact for '+role.id);
          const mid=frame+.5/rate,halfway=Math.round(correction(mid));
          bake(frame,rate*2,start,halfway);
          bake(mid,rate*2,halfway,end);
          return;
        }
        rates.push(rate);
        values.push(start);
        frames++;
      }
      for(let i=0;i<count*baseRate;i++){
        const start=i/baseRate,end=((i+1)/baseRate)%count;
        bake(start,baseRate,Math.round(correction(start)),Math.round(correction(end)));
      }
      offsets[clip.name]={rates,values};
    }
    action.stop();
  }
  curves[role.id]={sha256:role.sha256,height:role.height,offsets};
}
console.log(Object.keys(curves).length,'rigs,',frames,'keys, maximum sole error (mm)',(worst*1000).toFixed(3));
if(!checking)await writeFile(file,JSON.stringify(curves)+'\n');
else {
  console.log('Maximum midpoint error (mm)',(midpoint*1000).toFixed(3));
  console.log('Maximum error at',frames*7,'probes between baked keys (mm)',(between*1000).toFixed(3));
  if(worst>.0001 || between>.0005)throw Error('Regenerate Career sole corrections');
}
