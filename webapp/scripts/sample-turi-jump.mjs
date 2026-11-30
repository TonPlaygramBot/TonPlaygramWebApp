// Rebuild: node webapp/scripts/sample-turi-jump.mjs <official KinemIQ GLB dir> <output .mjs>
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {AnimationMixer,LoopOnce,Vector3} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

const files={takeoff:'Jump_take_off',air:'Jump_in_the_air',land:'Jump_landing'};
const data={}; const point=new Vector3(),hip=new Vector3();
for(const [phase,name] of Object.entries(files)){
  const bytes=await readFile(join(process.argv[2],name+'.glb'));
  const {scene,animations}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const clip=animations.find(c=>c.name===name);
  const hips=scene.getObjectByName('pelvis'), left=scene.getObjectByName('foot_l'), right=scene.getObjectByName('foot_r');
  if(!clip||!hips||!left||!right)throw Error('Missing expected clip or joint: '+name);
  const mixer=new AnimationMixer(scene);
  const action=mixer.clipAction(clip).setLoop(LoopOnce,1).play();
  const count=Math.max(2,Math.ceil(clip.duration*15));
  const frames=[];
  for(let i=0;i<=count;i++){
    action.time=Math.min(clip.duration-1e-6,i/count*clip.duration);
    mixer.update(0);
    scene.updateMatrixWorld(true);
    hips.getWorldPosition(hip);
    frames.push([left,right].flatMap(bone=>bone.getWorldPosition(point).sub(hip).toArray().map(n=>Number(n.toFixed(4)))));
  }
  data[phase]={clip:name, hash:createHash('sha256').update(bytes).digest('hex'),frames};
}
await writeFile(process.argv[3],'// Generated from KinemIQ CC0 jump assets (Quaternius-derived). See TURI-JUMP-LICENSE.md.\nexport default '+JSON.stringify(data)+';\n');

