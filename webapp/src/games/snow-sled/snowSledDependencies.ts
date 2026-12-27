import {resolveSnowRiderLean} from './snowRiderLean';
import {authoredRecoveryPose} from './SnowRecoverySportsPose';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SnowCityFinish } from './SnowCityFinish';
import { createSnowMaterials } from './snowMaterials';
import { loadSnowSledWorld } from './snowSledCity';
import { bindSnowRiderPose } from './winter-rider-pose.mjs';
import riderPose from './winter-rider-pose.json';
import { disposeSnowObject, loadSnowSledVisual } from './snowSledVisual';
import type { SnowSledHostDependencies,SnowSledDriver,SnowRoute } from './contracts';
import {resolveSnowSledCourse,snowSledCourseOptions,type SnowSledCourse} from './snowSledCourses';
const ROOT='/assets/snow-sled/';
const abort=()=>new DOMException('Race closed','AbortError');
export function createSnowSledDependencies(createDriver:(route:SnowRoute)=>SnowSledDriver,course:SnowSledCourse=resolveSnowSledCourse(),winterOptions:{humps?:boolean}={}):SnowSledHostDependencies{
 return {
  createDriver,
  async loadWorld(signal,renderer){
   if(signal.aborted)throw abort();
   // Mobile-ready scan materials; no high allocation without tested extra memory budget.
   const materials=createSnowMaterials({renderer,quality:'mobile'});
   const release=()=>materials.dispose();
   signal.addEventListener('abort',release,{once:true});
   let city:Awaited<ReturnType<typeof loadSnowSledWorld>>|undefined, finish:SnowCityFinish|undefined;
   try {
     if(!await materials.ready)throw new Error('The photographed snow materials did not load.');
     if(signal.aborted)throw abort();
     city=await loadSnowSledWorld({trackId:course.id,freshMaterial:materials.fresh,options:{...snowSledCourseOptions(course),humps:winterOptions.humps===true}});
     if(signal.aborted)throw abort();
     // The existing city's ready promise covers only selected fixtures/facades;
     // do not pretend it represents completion of streaming the entire city.
     if(city.city?.city?.ready)await Promise.race([city.city.city.ready,new Promise(resolve=>setTimeout(resolve,6500))]);
     if(signal.aborted)throw abort();
     const actual=city;// Prioritize actual authored landscape/vegetation owners before scanning
     // the enormous mapped building subtree. No alternate city model.
     const e=actual.city.enhancements;
     const winterPriority=[e.matureTrees.group,e.ground.group,actual.city.city.urbanRoads.group,
       e.cityCompletion.trees.group,actual.city.city.landscape.group];
     finish=new SnowCityFinish(actual.city.group,materials.fresh,winterPriority);finish.update(4096);const winter=finish;let disposed=false;
     return {group:actual.group,route:actual.route,update(viewer,seconds,battery,camera){actual.update(viewer,seconds,battery,camera);winter.update(512);},dispose(){if(disposed)return;disposed=true;winter.dispose();actual.dispose();release();}};
   }catch(error){finish?.dispose();city?.dispose();release();throw error;}
   finally{signal.removeEventListener('abort',release);}
  },
  loadVisual(signal){
    return loadSnowSledVisual(signal,{sledUrl:ROOT+'sport-sled-original.glb',async loadRider(riderSignal){
      const response=await fetch(ROOT+'winter-rider-original.glb',{signal:riderSignal});
      if(!response.ok)throw new Error('Winter sports rider is unavailable.');
      const bytes=await response.arrayBuffer();
      if(bytes.byteLength!==8626444)throw new Error('Winter sports rider file size differs from the verified asset.');
      if(!globalThis.crypto?.subtle)throw new Error('A secure origin is required for rider asset verification.');
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');
      if(digest!==riderPose.sourceSha)throw new Error('Winter sports rider asset differs from the verified rig.');
      if(riderSignal.aborted)throw abort();
      const {scene,animations}=await new GLTFLoader().parseAsync(bytes,'');
      if(riderSignal.aborted){disposeSnowObject(scene);throw abort();}
      try{const clip=animations.find(a=>a.name==='HOLD_neutral_walk_stride_IN_PLACE_60Hz_LOOP');if(!clip)throw Error('Verified winter motion clip unavailable');const motion=authoredRecoveryPose(scene,clip);const standing=motion.standing;const posed=bindSnowRiderPose(scene,riderPose);return {group:posed.root,standing,motion,seated:()=>posed.update(.12,true),update(frame,steer){posed.update(resolveSnowRiderLean(frame,steer));},dispose(){disposeSnowObject(scene);}};}
      catch(error){disposeSnowObject(scene);throw error;}
    }});
  }
 }
}
