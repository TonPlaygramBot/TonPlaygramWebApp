import * as T from 'three';
import {HumanModelLoader} from '../tiranastreets-november/HumanModelLoader';
import {loadPlayerModelBytes,discardPlayerModelBytes} from '../tiranastreets-november/playerModelBytes.mjs';
import {selectedPlayerUrl} from '../tiranastreets-november/playerCatalog.mjs';
import {hideAuthoredPlayerWeapon,normalizePlayableHuman} from '../tiranastreets-november/street-career/humanoidRig.mjs';

export function disposeRooftopVisual(root){
  const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set(),images=new Set();
  root?.traverse(object=>{
    if(object.geometry)geometries.add(object.geometry);
    if(object.isInstancedMesh)object.dispose();
    if(object.isSkinnedMesh&&object.skeleton)skeletons.add(object.skeleton);
    if(object.material)for(const m of Array.isArray(object.material)?object.material:[object.material])materials.add(m);
  });
  for(const m of materials)for(const item of Object.values(m))if(item?.isTexture)textures.add(item);
  root?.removeFromParent();
  for(const g of geometries)g.dispose();
  for(const s of skeletons)s.dispose();
  for(const m of materials)m.dispose();
  for(const tex of textures){if(typeof tex.image?.close==='function')images.add(tex.image);tex.dispose();}
  for(const image of images)image.close();
}

export async function loadRooftopTuri(renderer,signal){
  const url=selectedPlayerUrl(),loader=new HumanModelLoader();
  let gltf;
  try{
    loader.configure(renderer);
    const bytes=await loadPlayerModelBytes(url,{signal});
    const base=new URL('.',new URL(url,window.location.href)).href;
    gltf=await loader.parseAsync(bytes,base);
    if(signal.aborted)throw new DOMException('Rooftop scene closed','AbortError');
    // Same authored face, rig and textures as the default Tirana 27 player.
    hideAuthoredPlayerWeapon(gltf.scene);
    const model=normalizePlayableHuman(gltf.scene);
    model.name='Rooftop Royale: original Tirana 27 Turi';
    model.userData.assetEvidence={source:url,clips:gltf.animations.map(clip=>clip.name)};
    const mixer=new T.AnimationMixer(gltf.scene);
    const clips={};
    for(const name of ['Idle','Walk','Run']){
      const clip=gltf.animations.find(c=>c.name.toLowerCase()===name.toLowerCase());
      if(!clip)throw Error('The original Turi locomotion clips are missing.');
      clips[name]=mixer.clipAction(clip);
    }
    let active=clips.Idle;active.play();
    return {model,update(r,dt,running){
      const target=!running||r.vz<.3?clips.Idle:r.vz<6?clips.Walk:clips.Run;
      if(target!==active){active.fadeOut(.12);target.reset().fadeIn(.12).play();active=target;}
      active.timeScale=r.grounded?Math.max(.65,Math.min(1.22,running?r.vz/8.4:1)):0.52;
      mixer.update(Math.min(.05,dt));
      model.position.set(-r.x,r.y,r.z);
      model.rotation.set(r.grounded?.055:-.14,Math.max(-.31,Math.min(.31,-r.vx*.065)),0);
    },dispose(){mixer.stopAllAction();mixer.uncacheRoot(gltf.scene);disposeRooftopVisual(model);}};
  }catch(error){
    if(gltf)disposeRooftopVisual(gltf.scene);
    if(!signal.aborted)discardPlayerModelBytes(url);
    throw error;
  }finally{loader.dispose();}
}
