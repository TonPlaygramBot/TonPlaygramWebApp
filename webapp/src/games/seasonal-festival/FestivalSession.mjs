import * as THREE from 'three';
import {createFestivalPreview} from './FestivalPreviewController.mjs';
import {makeFestivalLabel} from './FestivalVenue.mjs';

const actions=new Set(['forward','back','left','right','turnLeft','turnRight']);
const wrapAngle=x=>Math.atan2(Math.sin(x),Math.cos(x));
export function mountFestivalScene(host,catalog,{requestCatalogLaunch,returnToHost,readReadiness,onStatus,onError,
  rendererFactory=()=>new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'}),
  labelFactory=makeFestivalLabel,windowRef=window,documentRef=document,ResizeObserverRef=globalThis.ResizeObserver}={}){
  let renderer=null,preview=null,observer=null,frame=null,dead=false,previous=null,yaw=0,lastStatus='',lastWidth=0,lastHeight=0,lastDpr=0;
  const pressed=new Map(),scene=new THREE.Scene();scene.background=new THREE.Color(0x99aaba);scene.fog=new THREE.Fog(0x99aaba,75,130);
  const camera=new THREE.PerspectiveCamera(68,1,.12,160),hemisphere=new THREE.HemisphereLight(0xddeafa,0x72675a,2.1),sun=new THREE.DirectionalLight(0xffe1b8,2.0);
  sun.position.set(12,24,-15);scene.add(camera,hemisphere,sun);
  const canvasLost=e=>{e.preventDefault?.();fail('The 3D view lost its graphics context. Return to the lobby and reopen the festival.');};
  const reset=()=>{pressed.clear();previous=null;if(frame!==null){windowRef.cancelAnimationFrame(frame);frame=null;}};
  const visibility=()=>{reset();if(!documentRef.hidden)invalidate();};
  const dispose=()=>{if(dead)return;dead=true;reset();observer?.disconnect();observer=null;windowRef.removeEventListener('resize',resize);windowRef.removeEventListener('blur',reset);documentRef.removeEventListener('visibilitychange',visibility);
    preview?.dispose();preview=null;
    if(renderer){const canvas=renderer.domElement;canvas?.removeEventListener('webglcontextlost',canvasLost);renderer.dispose();renderer.forceContextLoss?.();if(canvas?.parentNode===host)host.removeChild(canvas);renderer=null;}
  };
  const fail=message=>{if(dead)return;dispose();onError?.(message);};
  const updateStatus=s=>{const key=`${s.nearby??''}:${s.state}`;if(key!==lastStatus){lastStatus=key;onStatus?.(s);}};
  const resize=()=>{if(dead||!renderer)return;try {const w=Math.floor(host.clientWidth),h=Math.floor(host.clientHeight);if(!(w>0&&h>0))return;const raw=Number(windowRef.devicePixelRatio);const dpr=Math.min(Number.isFinite(raw)&&raw>0?raw:1,1.5,Math.sqrt(1200000/(w*h)));if(w===lastWidth&&h===lastHeight&&dpr===lastDpr)return;lastWidth=w;lastHeight=h;lastDpr=dpr;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);invalidate();}catch{fail('The 3D view could not resize. Return and reopen the festival.');}};
  const has=a=>[...pressed.values()].includes(a);
  const draw=now=>{frame=null;if(dead||documentRef.hidden||!renderer||!preview)return;try {
    const dt=previous===null?0:Math.max(0,Math.min(.1,(now-previous)/1000));previous=now;
    yaw=wrapAngle(yaw+(Number(has('turnLeft'))-Number(has('turnRight')))*dt*1.65);
    const ahead=Number(has('forward'))-Number(has('back')),strafe=Number(has('right'))-Number(has('left'));
    const s=preview.move(Math.sin(yaw)*ahead-Math.cos(yaw)*strafe,Math.cos(yaw)*ahead+Math.sin(yaw)*strafe,dt);
    camera.position.set(s.x,1.65,s.z);camera.lookAt(s.x+Math.sin(yaw)*10,1.25,s.z+Math.cos(yaw)*10);updateStatus(s);renderer.render(scene,camera);
    if(pressed.size&&s.state==='walking')invalidate();else previous=null;
  }catch{fail('The 3D view stopped. Return to the lobby and reopen the festival.');}};
  function invalidate(){if(!dead&&!documentRef.hidden&&frame===null)frame=windowRef.requestAnimationFrame(draw);}
  try {
    renderer=rendererFactory();renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
    renderer.domElement.setAttribute('aria-label','Fictional seasonal festival 3D view');renderer.domElement.addEventListener('webglcontextlost',canvasLost);host.appendChild(renderer.domElement);
    preview=createFestivalPreview(catalog,{requestCatalogLaunch,returnToHost,readReadiness,labelFactory});scene.add(preview.group);updateStatus(preview.snapshot());
    if(ResizeObserverRef){observer=new ResizeObserverRef(resize);observer.observe(host);}windowRef.addEventListener('resize',resize);windowRef.addEventListener('blur',reset);documentRef.addEventListener('visibilitychange',visibility);resize();invalidate();
  }catch{fail('The 3D festival could not open on this device. You can return to Tirana or Games.');}
  return Object.freeze({
    input(id,action,down){if(dead||!actions.has(action)||typeof id!=='string')return;if(down){if(!pressed.size)previous=null;pressed.set(id,action);invalidate();}else{pressed.delete(id);if(!pressed.size)previous=null;}},
    release(id){pressed.delete(id);if(!pressed.size)previous=null;},reset,
    look(dx){if(dead||!Number.isFinite(dx))return;yaw=wrapAngle(yaw-Math.max(-120,Math.min(120,dx))*.007);invalidate();},
    enter(slug){if(dead||!preview||preview.snapshot().nearby!==slug)return false;try{const ticket=preview.enter(slug);reset();updateStatus(preview.snapshot());return Boolean(ticket);}catch{updateStatus(preview.snapshot());return false;}},
    snapshot:()=>!dead?preview?.snapshot()??null:null,dispose
  });
}
