import {useEffect,useRef} from 'react';
import * as T from 'three';
import {HumanModelLoader} from './HumanModelLoader';
import {loadPlayerModelBytes,discardPlayerModelBytes} from './playerModelBytes.mjs';
import {currentDevicePreset} from './graphicsQuality';
import {prepareTiranaPortrait} from './turiPortrait.mjs';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {normalizePlayableHuman} from './street-career/humanoidRig.mjs';
import {createTuriPosture} from './street-career/turiPosture.mjs';
import {prepareTuriWardrobe,type TuriOutfit} from './turiWardrobe.mjs';
import {disposeWeaponResources} from './weaponModelResources';
import {releasePreviewResources} from '../shared/avatarScanner/headModel';
import {AVATAR_BODIES} from '../shared/avatarScanner/bodies';
import {attachAvatarHead,type AvatarMount} from '../shared/avatarScanner/gameAdapter';
import type {TorsoReference,BodyFitReport} from '../shared/avatarScanner/bodyReferenceFit';
import {fitOwnedAvatarTorso} from '../shared/avatarScanner/ownedTorsoFit';
import type {FullAvatarDownload} from '../shared/avatarScanner/fullAvatar';
import {CAREER_TURI} from '../../config/playerCharacter.js';
import {tryInstallTuriFacialRig} from '../shared/characterFace/optionalTuriRig';
import {createActorVoicePreview,type ActorVoicePreviewApi} from '../shared/characterFace/actorVoicePreview';
export type PreviewState = {url:string;ready:boolean;message:string;assetFailed?:boolean};
/** One model and one WebGL context at a time, released before the game mounts. */
export function PlayerPreview({url,label,outfit='original',onState,personalHead,onHeadReady,bodyReference,onFullBodyReady,onVoiceReady}:{url:string|null;label:string;outfit?:TuriOutfit;personalHead?:T.Group;bodyReference?:TorsoReference|null;onFullBodyReady?:(exporter:(()=>Promise<FullAvatarDownload>)|null,report?:BodyFitReport)=>void;onVoiceReady?:(api:ActorVoicePreviewApi|null)=>void;onHeadReady?:(renderer:T.WebGLRenderer,head:T.Group)=>void;onState:(state:PreviewState)=>void}) {
  const host=useRef<HTMLDivElement>(null);
  const outfitRef=useRef(outfit);
  const wardrobe=useRef<ReturnType<typeof prepareTuriWardrobe>|undefined>(undefined);
  useEffect(()=>{outfitRef.current=outfit;wardrobe.current?.set(outfit);},[outfit]);
  useEffect(()=>{
    if(!host.current||!url)return;
    const root=host.current,abort=new AbortController();
    let closed=false,contextLost=false,frame=0,model:T.Object3D|undefined,mixer:T.AnimationMixer|undefined,renderer:T.WebGLRenderer|undefined;
    const scene=new T.Scene();scene.background=new T.Color('#15232b');
    let personalMount:AvatarMount|null=null;let bodyFit:BodyFitReport|undefined;
    let voicePreview:ReturnType<typeof createActorVoicePreview>|undefined;
    const stopVoice=()=>voicePreview?.api.stop();
    const hidden=()=>{if(document.hidden)stopVoice()};
    let visibility:IntersectionObserver|undefined;
    let posture:ReturnType<typeof createTuriPosture>;
    const camera=new T.PerspectiveCamera(34,1,.05,30);camera.position.set(0,1.05,3.6);
    const loader=new HumanModelLoader();let releaseMaterials:(()=>void)|undefined;
    const clock=new T.Clock();let controls:OrbitControls|undefined,observer:ResizeObserver|undefined;
    const report=(ready:boolean,message:string,assetFailed=false)=>{if(!closed)onState({url,ready,message,assetFailed});};
    report(false,`Loading ${label}…`);
    const timer=setTimeout(()=>abort.abort(),45000);
    const lost=(event:Event)=>{event.preventDefault();contextLost=true;cancelAnimationFrame(frame);stopVoice();report(false,'3D preview was interrupted. Tap Retry.');};
    try {
      renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
      loader.configure(renderer);
      const high=currentDevicePreset()==='high';
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,high?2:1.5));
      renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;
      renderer.domElement.setAttribute('aria-label',`${label} 3D preview`);renderer.domElement.setAttribute('role','img');
      root.appendChild(renderer.domElement);renderer.domElement.addEventListener('webglcontextlost',lost);
      scene.add(new T.HemisphereLight(0xd7e9ff,0x6b6257,2.4));
      const key=new T.DirectionalLight(0xffefda,3.4);key.position.set(3,5,4);scene.add(key);
      const rim=new T.DirectionalLight(0x9dc8f4,2.2);rim.position.set(-3,3,-3);scene.add(rim);
      const floor=new T.Mesh(new T.CircleGeometry(1.5,48),new T.MeshStandardMaterial({color:0x344650,roughness:.9}));
      floor.rotation.x=-Math.PI/2;floor.position.y=-.01;scene.add(floor);
      controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,.94,0);controls.enablePan=false;controls.enableDamping=true;
      controls.minDistance=personalHead||onVoiceReady ? .74 : 2.4;controls.maxDistance=5;controls.minPolarAngle=Math.PI*.22;controls.maxPolarAngle=Math.PI*.62;
      if(onVoiceReady){camera.position.set(0,1.62,1.05);controls.target.set(0,1.58,0);controls.update();}
      const resize=()=>{const width=root.clientWidth||320,height=root.clientHeight||330;camera.aspect=width/height;camera.updateProjectionMatrix();renderer?.setSize(width,height,false);};
      observer=new ResizeObserver(resize);observer.observe(root);resize();
      if(personalHead)onHeadReady?.(renderer,personalHead);
      const render=()=>{
        if(closed)return;
        frame=requestAnimationFrame(render);
        if(document.hidden||!root.getClientRects().length){stopVoice();return;}
        const dt=Math.min(.05,clock.getDelta());
        mixer?.update(dt);
        posture?.settleNeck();
        voicePreview?.update(performance.now()/1000);
        controls?.update();
        if((personalHead||onVoiceReady) && controls){
          // Lift both camera and orbit centre on zoom so a close-up frames
          // the scanned face and its join instead of cropping at the torso.
          const focus = T.MathUtils.clamp((3.4-controls.getDistance())/2.66,0,1);
          const dy = .94 + .67*focus - controls.target.y;
          controls.target.y += dy;
          camera.position.y += dy;
        }
        renderer?.render(scene,camera);
      };
      // The enlarged hair/neck inspection can scroll the live actor completely
      // out of sight. Suspend only this editor's loop until it re-enters.
      if((personalHead||onVoiceReady) && typeof IntersectionObserver!=='undefined'){
        visibility=new IntersectionObserver(entries=>{
          if(closed||contextLost||!entries.length)return;
          cancelAnimationFrame(frame);
          if(entries[entries.length-1].isIntersecting)frame=requestAnimationFrame(render);else stopVoice();
        });
        visibility.observe(root);
      }else render();
      if(onVoiceReady)document.addEventListener('visibilitychange',hidden);
      void (async()=>{
        const bytes=await loadPlayerModelBytes(url,{signal:abort.signal});if(closed)return;
        const gltf=await loader.parseAsync(bytes,new URL('.',new URL(url,window.location.href)).href).catch(error=>{discardPlayerModelBytes(url);throw error;});
        if(closed){disposeWeaponResources([gltf.scene]);return;}
        try{model=normalizePlayableHuman(gltf.scene);}catch(error){disposeWeaponResources([gltf.scene]);throw error;}
        if(onVoiceReady&&!personalHead&&url===CAREER_TURI.url)await tryInstallTuriFacialRig(model,abort.signal);
        if(closed){disposeWeaponResources([model]);return;}
        releaseMaterials=prepareTiranaPortrait(model,{high,maxAnisotropy:renderer!.capabilities.getMaxAnisotropy()});
        wardrobe.current=prepareTuriWardrobe(model,outfitRef.current);
        posture=createTuriPosture(model);
        if(personalHead){
          const body=AVATAR_BODIES.find(entry=>entry.url===url);
          if(body)personalMount=attachAvatarHead(model,personalHead,{replaceTuriHead:true,body:body.id});
          if(!personalMount){scene.add(model);report(false,'The personal head does not fit this body.');return;}
        }
        if(personalMount&&onFullBodyReady){
          bodyFit=fitOwnedAvatarTorso(model,bodyReference??null);
          const owned=model;onFullBodyReady(async()=>{if(closed)throw Error('Preview is closed.');return (await import('../shared/avatarScanner/fullAvatar')).exportFullAvatar(owned,gltf.animations);},bodyFit);
        }
        scene.add(model);
        if(onVoiceReady&&!contextLost){voicePreview=createActorVoicePreview(model,new Audio());onVoiceReady(voicePreview.api);}
        const idle=gltf.animations.find(clip=>/idle/i.test(clip.name));
        if(idle){mixer=new T.AnimationMixer(model);mixer.clipAction(idle).play();}
        if(!contextLost){renderer?.render(scene,camera);report(true,'Drag to rotate · pinch to zoom');}
      })().catch(error=>report(false,abort.signal.aborted?'The character download took too long. Tap Retry.':String(error?.message||error),true)).finally(()=>clearTimeout(timer));
    }catch{report(false,'WebGL is unavailable. Enable hardware graphics, then retry.');}
    return ()=>{
      closed=true;wardrobe.current=undefined;document.removeEventListener('visibilitychange',hidden);voicePreview?.dispose();onVoiceReady?.(null);clearTimeout(timer);abort.abort();cancelAnimationFrame(frame);observer?.disconnect();visibility?.disconnect();controls?.dispose();
      onFullBodyReady?.(null);bodyFit?.release();mixer?.stopAllAction();if(model)mixer?.uncacheRoot(model);personalMount?.detach();releaseMaterials?.();disposeWeaponResources([scene]);loader.dispose();
      if(personalHead)releasePreviewResources(personalHead);
      renderer?.domElement.removeEventListener('webglcontextlost',lost);renderer?.dispose();renderer?.forceContextLoss();renderer?.domElement.remove();
    };
  },[url,label,onState,personalHead,onHeadReady,bodyReference,onFullBodyReady,onVoiceReady]);
  return <div ref={host} className="player-preview" />;
}
