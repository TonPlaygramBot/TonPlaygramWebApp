import * as T from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
const URL_PATH='/assets/arena/woodfloor070-native4096-etc1s.ktx2';
const BYTES=2962349;
const SHA='9fec8e72638c4893c4d15949010dafa75c2fdecb7af5c57aefab73e56f0ece96';
const TARGETS=new Map([[T.RGB_ETC2_Format,8],[T.RGB_ETC1_Format,8],[T.RGBA_S3TC_DXT1_Format,8],[T.RGBA_BPTC_Format,16]]);
const EXTENSIONS=['WEBGL_compressed_texture_etc','WEBGL_compressed_texture_etc1','WEBGL_compressed_texture_s3tc','EXT_texture_compression_bptc'];
export function canNative4kFloor(renderer, nav=globalThis.navigator){
  if(!renderer?.capabilities?.isWebGL2||!Number.isFinite(renderer.capabilities.maxTextureSize)||renderer.capabilities.maxTextureSize<4096||!Number.isFinite(nav?.deviceMemory)||nav.deviceMemory<8||nav.connection?.saveData===true||renderer.getContext().isContextLost())return false;
  return EXTENSIONS.some(x=>renderer.extensions.has(x))&&!!globalThis.crypto?.subtle;
}
export function validNative4kFloor(t){
  const block=TARGETS.get(t?.format);if(!block||!t.isCompressedTexture||t.image?.width!==4096||t.image?.height!==4096||t.colorSpace!==T.SRGBColorSpace||t.flipY!==false||t.premultiplyAlpha!==false||t.generateMipmaps!==false||t.mipmaps?.length!==13)return false;
  let bytes=0;for(let i=0;i<13;i++){const m=t.mipmaps[i],d=4096>>i,n=Math.ceil(d/4)**2*block;if(m.width!==d||m.height!==d||!(m.data instanceof Uint8Array)||m.data.byteLength!==n)return false;bytes+=n;}
  return bytes<=Math.ceil(22*1024*1024);
}
// A timed-out stage cannot commit. A decoder that initializes late is disposed
// only after initialization settles, avoiding a late worker URL leak in r164.
export function boundFloorStage(promise,signal,ms){
  return new Promise((resolve,reject)=>{
    let settled=false,timer;
    function finish(fn,value){if(settled)return;settled=true;clearTimeout(timer);signal.removeEventListener('abort',abort);fn(value);}
    function abort(){finish(reject,new Error('4K retired'));}
    promise.then(v=>finish(resolve,v),e=>finish(reject,e));
    if(signal.aborted){abort();return;}
    signal.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>finish(reject,new Error('4K timeout')),ms);
  });
}
export function native4kFloorLoader(renderer){
  if(!canNative4kFloor(renderer))return undefined;
  const active=()=>!renderer.getContext().isContextLost();
  return {active,async load(signal){
    let loader, objectURL, candidate;
    const request=new AbortController(),relay=()=>request.abort();
    if(signal.aborted)relay();else signal.addEventListener('abort',relay,{once:true});
    const transferTimeout=setTimeout(relay,30000);
    try{
      if(signal.aborted||!active())throw Error('4K retired');
      const response=await fetch(URL_PATH,{signal:request.signal,credentials:'same-origin'});if(!response.ok)throw Error('4K unavailable');
      const buffer=await response.arrayBuffer();clearTimeout(transferTimeout);if(buffer.byteLength!==BYTES)throw Error('4K length mismatch');
      const digest=await crypto.subtle.digest('SHA-256',buffer);const hex=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
      if(hex!==SHA||signal.aborted||!active())throw Error('4K retired or integrity mismatch');
      objectURL=URL.createObjectURL(new Blob([buffer],{type:'image/ktx2'}));
      loader=new KTX2Loader().setTranscoderPath('/vendor/three/examples/jsm/libs/basis/').setWorkerLimit(1).detectSupport(renderer);
      const initialization=loader.init();
      try{await boundFloorStage(initialization,signal,20000);}catch(e){
        const late=loader;loader=null;initialization.then(()=>late.dispose(),()=>late.dispose());throw e;
      }
      if(signal.aborted||!active())throw Error('4K retired');
      const decoding=loader.loadAsync(objectURL);
      try{candidate=await boundFloorStage(decoding,signal,30000);}catch(e){decoding.then(t=>t.dispose(),()=>{});throw e;}
      if(signal.aborted||!active()||!validNative4kFloor(candidate))throw Error('4K compressed target unavailable');
      const result=candidate;candidate=null;return result;
    }finally{clearTimeout(transferTimeout);signal.removeEventListener('abort',relay);candidate?.dispose();if(objectURL)URL.revokeObjectURL(objectURL);loader?.dispose();}
  }};
}
