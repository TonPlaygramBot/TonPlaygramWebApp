import {useEffect,useRef} from 'react';
import * as T from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {buildCartoonHuman} from './street-career/cartoonHuman.mjs';
import type {TuriOutfit} from './turiWardrobe.mjs';
import {disposeWeaponResources} from './weaponModelResources';
export type PreviewState = {url:string;ready:boolean;message:string};
function disposePreviewModel(model:T.Object3D) {
  model.removeFromParent();
  model.traverse(node=>{if(node instanceof T.SkinnedMesh)node.skeleton.dispose();});
  disposeWeaponResources([model]);
}
/** Same procedural Turi as gameplay; no downloaded model or photo textures. */
export function PlayerPreview({url,label,outfit='original',onState}:{url:string|null;label:string;outfit?:TuriOutfit;onState:(state:PreviewState)=>void}) {
  const host=useRef<HTMLDivElement>(null);
  const outfitRef=useRef(outfit);
  const swapOutfit=useRef<((choice:TuriOutfit)=>void)|undefined>(undefined);
  useEffect(()=>{outfitRef.current=outfit;swapOutfit.current?.(outfit);},[outfit]);
  useEffect(()=>{
    if(!host.current||!url)return;
    const root=host.current;
    let closed=false,contextLost=false,frame=0,model:T.Object3D|undefined,renderer:T.WebGLRenderer|undefined;
    let controls:OrbitControls|undefined,observer:ResizeObserver|undefined;
    const scene=new T.Scene();scene.background=new T.Color('#416087');
    const camera=new T.PerspectiveCamera(34,1,.05,30);camera.position.set(0,1.05,3.6);
    const report=(ready:boolean,message:string)=>{if(!closed)onState({url,ready,message});};
    const lost=(event:Event)=>{event.preventDefault();contextLost=true;cancelAnimationFrame(frame);report(false,'3D preview was interrupted. Tap Retry.');};
    const release=()=>{
      closed=true;swapOutfit.current=undefined;cancelAnimationFrame(frame);observer?.disconnect();controls?.dispose();
      if(model){disposePreviewModel(model);model=undefined;}
      disposeWeaponResources([scene]);
      renderer?.domElement.removeEventListener('webglcontextlost',lost);
      renderer?.dispose();renderer?.forceContextLoss();renderer?.domElement.remove();
    };
    try {
      renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
      renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
      renderer.domElement.setAttribute('aria-label',`${label} 3D preview`);renderer.domElement.setAttribute('role','img');
      root.appendChild(renderer.domElement);renderer.domElement.addEventListener('webglcontextlost',lost);
      scene.add(new T.HemisphereLight(0xf7ecff,0x635982,2.05));
      const key=new T.DirectionalLight(0xffefda,2.8);key.position.set(3,5,4);scene.add(key);
      const rim=new T.DirectionalLight(0x9dc8f4,1.4);rim.position.set(-3,3,-3);scene.add(rim);
      const floor=new T.Mesh(new T.CircleGeometry(1.25,32),new T.MeshStandardMaterial({color:0x7897bd,roughness:.9}));
      floor.rotation.x=-Math.PI/2;floor.position.y=-.022;scene.add(floor);
      controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,.91,0);controls.enablePan=false;controls.enableDamping=true;
      controls.minDistance=2.4;controls.maxDistance=5;controls.minPolarAngle=Math.PI*.22;controls.maxPolarAngle=Math.PI*.62;
      const resize=()=>{const width=root.clientWidth||320,height=root.clientHeight||330;camera.aspect=width/height;camera.updateProjectionMatrix();renderer?.setSize(width,height,false);};
      observer=new ResizeObserver(resize);observer.observe(root);resize();
      let current:TuriOutfit|undefined;
      const setOutfit=(choice:TuriOutfit)=>{
        if(closed||contextLost||current===choice)return;
        const next=buildCartoonHuman('local-player','civilian',true,choice);
        if(model)disposePreviewModel(model);
        model=next;current=choice;scene.add(next);
      };
      setOutfit(outfitRef.current);swapOutfit.current=setOutfit;
      controls.update();renderer.render(scene,camera);report(true,'Drag to rotate · pinch to zoom');
      const render=()=>{if(closed||contextLost)return;frame=requestAnimationFrame(render);if(document.hidden||!root.getClientRects().length)return;controls?.update();renderer?.render(scene,camera);};render();
    }catch{
      report(false,'WebGL preview is unavailable. Tap Retry.');
      release();
    }
    return ()=>{if(!closed)release();};
  },[url,label,onState]);
  return <div ref={host} className="player-preview" />;
}
