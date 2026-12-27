import {evaluateSnowCrash} from './SnowRagdoll';
import {isSnowOffBalanceLanding} from './SnowLandingStability';
import {createSnowRecoveryPhysicalHost} from './SnowRecoveryPhysicalHost';
import {SnowRecoveryInput} from './SnowRecoveryInput';
import type {RecoveryPhase} from './SnowRecovery';
import * as THREE from 'three';
import { SnowChaseCamera } from './chaseCamera';
import {resolveSnowCityViewer} from './cityViewer';
import { SledSteering } from './steering';
import {snowLaunchPresentation} from './snowElasticLaunch';
import {createSnowLaunchVisual} from './SnowLaunchVisual';
import {createSnowGateVisual,readSnowGateProgress,type SnowGateReadout} from './SnowSledGates';
import {createSnowAiRace,type SnowAiFrame,type SnowStanding} from './SnowAiRace';
import {cloneSnowAiVisual,type SnowAiVisual} from './SnowAiVisual';
import {SnowFrameQuality,snowPixelRatio,visibleCountdown} from './hostQuality';
import type { SnowSledHostDependencies, SnowSledWorld, SnowSledVisual, SnowSledDriver, SnowSledFrame } from './contracts';

export type SnowRacePhase = 'ready' | 'countdown' | 'racing' | 'paused' | 'finished';
export type SnowRaceReadout = { phase: SnowRacePhase; speedKmh: number; elapsed: number; progress: number; countdown: number; steer: number; lateral:number; brake:number; stalled:boolean; quality: 'standard'|'reduced'|'constrained'; position?:number; standings?:readonly SnowStanding[]; gate?:SnowGateReadout; recovery?:RecoveryPhase; recoveryCanMount?:boolean };
export type SnowRaceController = {
  launch(): void; pause(): void; resume(): void; restart(): void; dispose(): void;
  steering: SledSteering; recoveryInput?:SnowRecoveryInput;
};
type TrailLike = { group: THREE.Object3D; update(riders: {id:string,x:number,y?:number,z:number,yaw:number,speed:number,grounded:boolean,brake?:number,slip?:number,landing?:number}[], dt:number,heightAt:(x:number,z:number)=>number|null):void; dispose():void; reset?():void; };
export type TrailFactory = () => TrailLike;
export type SnowHostMetrics={phase:SnowRacePhase|'disposed';calls:number;triangles:number;points:number;geometries:number;textures:number;framebufferWidth:number;framebufferHeight:number;pixelRatio:number;targetFps:number;lastFrameMs:number;contextLost:boolean};
export interface RaceAudio {update(state:{speed:number,surface:'powder'|'compacted'|'ice',grounded:boolean,brake?:number,slip?:number,paused?:boolean}):void;cue(kind:'countdown'|'go'|'finish'):void;impact(strength:number):void;elasticRelease?():void;setMuted(muted:boolean):void;dispose():void;unlock():Promise<boolean>;}
const clamp = (n:number,a:number,b:number) => Math.max(a,Math.min(b,n));
const abortError=()=>new DOMException('Race closed','AbortError');

export async function createSnowRaceHost(
  container: HTMLElement, deps: SnowSledHostDependencies, signal: AbortSignal,
  report: (readout: SnowRaceReadout)=>void, onError: (message:string)=>void,
  createTrail?: TrailFactory, audio?: RaceAudio, onMetrics?:(metrics:SnowHostMetrics)=>void, options:{aiRace?:boolean;elasticLaunch?:boolean;recovery?:boolean}={}
): Promise<SnowRaceController> {
  if (signal.aborted) throw abortError();
  let world: SnowSledWorld|undefined, visual: SnowSledVisual|undefined, driver: SnowSledDriver|undefined;
  let renderer: THREE.WebGLRenderer|undefined, trail:TrailLike|undefined, dead=false;
  let gates:ReturnType<typeof createSnowGateVisual>|undefined;
  let launchVisual:ReturnType<typeof createSnowLaunchVisual>|undefined;
  let aiRace:ReturnType<typeof createSnowAiRace>|undefined;
  let physical:ReturnType<typeof createSnowRecoveryPhysicalHost>|undefined;
  const opponents=new Map<string,SnowAiVisual>();
  const disposeOpponents=()=>{for(const variant of opponents.values())variant.dispose();opponents.clear();};
  const localAbort=new AbortController();
  const disposeWorld=()=>{if(world){world.dispose();world=undefined;}};
  const disposeVisual=()=>{if(visual){visual.dispose();visual=undefined;}};
  const abortDuringLoad=()=>{dead=true;localAbort.abort();physical?.dispose();physical=undefined;disposeOpponents();gates?.dispose();disposeWorld();disposeVisual();};
  signal.addEventListener('abort',abortDuringLoad,{once:true});
  try {
    renderer = new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    // Independent assets may finish in either order. A late success after abort is disposed immediately.
    await Promise.all([
      deps.loadWorld(localAbort.signal,renderer).then(value=>{if(dead||signal.aborted){value.dispose();throw abortError();}world=value;}),
      deps.loadVisual(localAbort.signal).then(value=>{if(dead||signal.aborted){value.dispose();throw abortError();}visual=value;}),
    ]);
    if(dead||signal.aborted||!world||!visual) throw abortError();
    if (!Number.isFinite(world.route.length)||world.route.length<10) throw new Error('The snow route did not load correctly.');
    driver=deps.createDriver(world.route);
    if(options.elasticLaunch&&!driver.releaseLaunch)throw new Error('Elastic launch is unavailable for this race driver.');
    if(options.elasticLaunch){if(!visual.launchSled)throw new Error('Verified sports launch visual unavailable');launchVisual=createSnowLaunchVisual(world.route,visual.launchSled);}
    gates=createSnowGateVisual(world.route);
    if(options.aiRace){
      aiRace=createSnowAiRace(world.route,driver);
      for(const opponent of aiRace.current().opponents)opponents.set(opponent.id,cloneSnowAiVisual(visual,opponent.id,opponent.color));
    }
    if(createTrail)trail=createTrail();
    if(options.recovery){
      if(!driver.beginRecovery||!driver.observeRecovery||!driver.advanceRecovery||!driver.getRecovery)throw new Error("Recovery is unavailable for this race driver.");
      physical=createSnowRecoveryPhysicalHost(world.route,visual);
    }
  } catch(error) {
    abortDuringLoad(); signal.removeEventListener('abort',abortDuringLoad); launchVisual?.dispose();trail?.dispose(); renderer?.dispose();renderer?.forceContextLoss(); throw error;
  }
  signal.removeEventListener('abort',abortDuringLoad);
  const gameWorld=world!, racer=visual!, engine=driver!, gl=renderer!;
  const steering = new SledSteering(), chase = new SnowChaseCamera();
  const recoveryInput=new SnowRecoveryInput();const recoveryState=()=>aiRace?.getRecovery()??engine.getRecovery?.()??null;
  const scene=new THREE.Scene();
  scene.background = new THREE.Color(0xadccd9);
  scene.fog=new THREE.FogExp2(0xc8dbe3,.0034);
  // Neutral winter daylight; no artificial saturation or permanent dynamic city-shadow pass.
  scene.add(new THREE.HemisphereLight(0xe5f1ff,0x798c99,2.15));
  const sun=new THREE.DirectionalLight(0xfff3df,2.35);
  sun.position.set(-55,86,30); scene.add(sun);
  const fill=new THREE.DirectionalLight(0xd2e6ff,.8);fill.position.set(45,16,-35);scene.add(fill);
  scene.add(gameWorld.group,racer.group);
  if(gates)scene.add(gates.group);
  if(launchVisual)scene.add(launchVisual.group);
  for(const opponent of opponents.values())scene.add(opponent.group);
  if(trail)scene.add(trail.group);
  gl.outputColorSpace=THREE.SRGBColorSpace;gl.toneMapping=THREE.ACESFilmicToneMapping;gl.toneMappingExposure=1.04;
  // Start within mobile pixel budget; reduce only when an actual sustained frame-time problem appears.
  const memory=Number((navigator as Navigator & {deviceMemory?:number}).deviceMemory??4);
  let quality:SnowRaceReadout['quality']=memory<=2?'reduced':'standard';
  const renderPixelRatio=(w:number,h:number)=>snowPixelRatio(quality,w,h,window.devicePixelRatio||1);
  const qualityWindow=new SnowFrameQuality(quality);
  const applyDetail=()=>{chase.camera.far=quality==='constrained'?175:quality==='reduced'?360:540;chase.camera.updateProjectionMatrix();(scene.fog as THREE.FogExp2).density=quality==='constrained'?.012:quality==='reduced'?.0046:.0034;};
  applyDetail();
  let pixelRatio=renderPixelRatio(container.clientWidth,container.clientHeight);
  gl.setPixelRatio(pixelRatio);
  const canvas=gl.domElement;
  canvas.className='snow-sled-canvas';canvas.tabIndex=0;
  canvas.setAttribute('aria-label','Snow Sled Racing course. Steer using touch, or the left and right arrow keys.');
  container.append(canvas);
  let phase:SnowRacePhase='ready', previousPhase:SnowRacePhase='ready', countdown=3;
  let frame=aiRace?aiRace.current().player:engine.reset(), aiFrames:SnowAiFrame[]=aiRace?.current().opponents??[], elapsedVisual=0, lastNow=0, lastReadout=-Infinity, handle=0, disposed=false;
  let lastW=0,lastH=0,lastRender=-Infinity,dirty=true,wasGrounded=true,stalledSeconds=0,lastMetrics=-Infinity,countdownNeedsFrame=true;
  const pointVec=new THREE.Vector3(), cityViewer=new THREE.Vector3(), forward=new THREE.Vector3(), up=new THREE.Vector3(), side=new THREE.Vector3(), rot=new THREE.Matrix4(), q=new THREE.Quaternion();
  const emit=(force=false)=>{
    if(!force&&elapsedVisual-lastReadout<.12)return;
    lastReadout=elapsedVisual;
    const standings=aiRace?.standings();
    const recovery=recoveryState(); recoveryInput.setPhase(recovery?.phase??null);
    report({phase,recovery:recovery?.phase,recoveryCanMount:recovery?.phase==='pushing'&&frame.speed>=.65,gate:gates?readSnowGateProgress(gates.layout.plan,frame.distance):undefined,position:standings?.find(r=>r.id==='player')?.position,standings,speedKmh:Math.max(0,frame.speed)*3.6,elapsed:Math.max(0,frame.elapsed),progress:clamp(frame.distance/gameWorld.route.length,0,1),countdown:Math.ceil(Math.max(0,countdown)),steer:steering.value,lateral:frame.lateral,brake:steering.brake,stalled:stalledSeconds>3,quality});
  };
  const launchArmed=()=>options.elasticLaunch===true&&(phase==='ready'||phase==='countdown'||phase==='paused'&&previousPhase==='countdown');
  const poseRacer=(actor:SnowSledVisual,state:SnowSledFrame,steer:number,dt:number)=>{
    if (![state.distance,state.lateral,state.speed,state.lateralSpeed,state.elapsed].every(Number.isFinite)) throw new Error('Invalid race state.');
    const visualDistance=launchArmed()?snowLaunchPresentation(countdown).visualDistance:state.distance;
    const p=gameWorld.route.sample(visualDistance,state.lateral);
    if (![p.x,p.y,p.z,p.tangentX,p.tangentZ,p.slope].every(Number.isFinite)) throw new Error('Invalid snow route contact.');
    pointVec.set(p.x,p.y+Math.max(0,state.heightOffset??0),p.z);
    actor.group.position.copy(pointVec);
    up.set(p.normalX??0,p.normalY??1,p.normalZ??0).normalize();
    forward.set(p.tangentX,p.slope,p.tangentZ).normalize();
    forward.addScaledVector(up,-forward.dot(up)).normalize();
    side.crossVectors(up,forward).normalize();
    const slip=clamp(state.lateralSpeed/Math.max(3,state.speed),-.55,.55);
    forward.addScaledVector(side,-slip).normalize();
    side.crossVectors(up,forward).normalize();rot.makeBasis(side,up,forward);q.setFromRotationMatrix(rot);
    actor.group.quaternion.copy(q);actor.update?.(state,steer,phase==='racing'?dt:0);
    return {x:p.x,y:p.y,z:p.z,yaw:Math.atan2(forward.x,forward.z),speed:state.speed,grounded:state.grounded,brake:state.brake??0,slip:state.slip??slip,landing:state.landing??0};
  };
  const render=(dt:number)=>{
    const recovery=recoveryState(); const playerTrail=recovery?null:poseRacer(racer,frame,steering.value,dt);if(recovery)physical?.poseRecovery(recovery);
    launchVisual?.update({armed:launchArmed(),tension:snowLaunchPresentation(countdown).tension,dt:phase==='paused'?0:dt});
    const cam=chase.update(gameWorld.route,frame,dt);
    const viewer=resolveSnowCityViewer(gameWorld.route,frame,launchArmed()?snowLaunchPresentation(countdown).visualDistance:undefined);
    cityViewer.set(viewer.x,viewer.y,viewer.z);
    cam.userData.battery=true;cam.userData.targetFps=quality==='standard'?50:30;gameWorld.update(cityViewer,elapsedVisual,true,cam);
    const trails=playerTrail?[{id:'player',...playerTrail}]:[];
    for(const opponent of aiFrames){
      const actor=opponents.get(opponent.id);if(!actor)continue;
      // Finished racers retire from the active ribbon; their actual finish remains in standings.
      actor.group.visible=!opponent.frame.finished;
      if(actor.group.visible)trails.push({id:opponent.id,...poseRacer(actor,opponent.frame,opponent.steer,dt)});
    }
    if(phase==='racing')trail?.update(trails,dt,(x,z)=>gameWorld.route.sampleWorld?.(x,z)?.y??null);
    gl.render(scene,cam);
  };
  const resize=()=>{
    if(disposed)return;
    const width=Math.max(1,Math.floor(container.clientWidth)), height=Math.max(1,Math.floor(container.clientHeight));
    if(width===lastW&&height===lastH)return;
    lastW=width;lastH=height;chase.resize(width,height);pixelRatio=renderPixelRatio(width,height);gl.setPixelRatio(pixelRatio);gl.setSize(width,height,false);dirty=true;
  };
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):undefined;
  observer?.observe(container);
  window.addEventListener('resize',resize);
  resize();
  const press=(e:PointerEvent)=>{
    if(phase!=='racing' || recoveryState() || (e.pointerType==='mouse' && e.button!==0))return;
    const rect=canvas.getBoundingClientRect();
    if(steering.begin(e.pointerId,e.clientX,rect.left,rect.width)){
      e.preventDefault();try{canvas.setPointerCapture(e.pointerId);}catch{} canvas.focus({preventScroll:true});
    }
  };
  const move=(e:PointerEvent)=>{steering.move(e.pointerId,e.clientX);};
  const end=(e:PointerEvent)=>{steering.end(e.pointerId);};
  // Capture releases even when a mobile browser transfers pointer ownership,
  // scrolls a safe area or dispatches the final touch to an overlay.
  const allTouchesEnded=(e:TouchEvent)=>{if(e.touches.length===0)steering.clearTouch();};
  const keys=(e:KeyboardEvent,value:boolean)=>{
    if(e.key==='ArrowLeft'||e.key.toLowerCase()==='a'){e.preventDefault();steering.key('left',value&&phase==='racing'&&!recoveryState());}
    if(e.key==='ArrowRight'||e.key.toLowerCase()==='d'){e.preventDefault();steering.key('right',value&&phase==='racing'&&!recoveryState());}
    if(e.code==='Space'){e.preventDefault();steering.setBrake(value&&phase==='racing'&&!recoveryState());}
  };
  const keydown=(e:KeyboardEvent)=>keys(e,true),keyup=(e:KeyboardEvent)=>keys(e,false);
  const clear=()=>steering.clear();
  canvas.addEventListener('pointerdown',press,{passive:false}); canvas.addEventListener('pointermove',move);
  for(const type of ['pointerup','pointercancel','lostpointercapture'] as const) canvas.addEventListener(type,end);
  window.addEventListener('pointerup',end,true);window.addEventListener('pointercancel',end,true);
  window.addEventListener('touchend',allTouchesEnded,{passive:true,capture:true});window.addEventListener('touchcancel',allTouchesEnded,{passive:true,capture:true});
  canvas.addEventListener('keydown',keydown);canvas.addEventListener('keyup',keyup);canvas.addEventListener('blur',clear);
  const resetRace=()=>{physical?.reset();recoveryInput.clear();launchVisual?.reset();if(aiRace){const state=aiRace.reset();frame=state.player;aiFrames=state.opponents;}else frame=engine.reset();};
  const launch=()=>{if(phase!=='ready'&&phase!=='finished')return;canvas.focus({preventScroll:true});steering.clear();resetRace();trail?.reset?.();chase.reset();countdown=3;phase='countdown';lastNow=0;countdownNeedsFrame=true;wasGrounded=true;stalledSeconds=0;audio?.cue('countdown');dirty=true;emit(true);};
  const pause=()=>{if(phase!=='racing'&&phase!=='countdown')return;previousPhase=phase;phase='paused';steering.clear();lastNow=0;audio?.update({speed:0,surface:'powder',grounded:true,paused:true});dirty=true;emit(true);};
  const resume=()=>{if(phase!=='paused')return;phase=previousPhase;steering.clear();lastNow=0;dirty=true;emit(true);};
  const restart=()=>{steering.clear();resetRace();trail?.reset?.();chase.reset();countdown=3;phase='countdown';lastNow=0;countdownNeedsFrame=true;wasGrounded=true;stalledSeconds=0;audio?.cue('countdown');dirty=true;emit(true);};
  const visibility=()=>{if(document.hidden){pause();steering.clear();}lastNow=0;};
  const blur=()=>{steering.clear();};
  document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',blur);
  const contextLost=(event:Event)=>{event.preventDefault();pause();onError('Graphics context was lost. Return to the lobby and try again.');};
  canvas.addEventListener('webglcontextlost',contextLost);
  const dispose=()=>{
    if(disposed)return;disposed=true;physical?.dispose();physical=undefined;recoveryInput.clear();dead=true;localAbort.abort();cancelAnimationFrame(handle);observer?.disconnect();window.removeEventListener('resize',resize);window.removeEventListener('blur',blur);document.removeEventListener('visibilitychange',visibility);signal.removeEventListener('abort',dispose);
    canvas.removeEventListener('pointerdown',press);canvas.removeEventListener('pointermove',move);
    for(const type of ['pointerup','pointercancel','lostpointercapture'] as const) canvas.removeEventListener(type,end);
    window.removeEventListener('pointerup',end,true);window.removeEventListener('pointercancel',end,true);window.removeEventListener('touchend',allTouchesEnded,true);window.removeEventListener('touchcancel',allTouchesEnded,true);
    canvas.removeEventListener('keydown',keydown);canvas.removeEventListener('keyup',keyup);canvas.removeEventListener('blur',clear);canvas.removeEventListener('webglcontextlost',contextLost);
    steering.clear();audio?.dispose();trail?.dispose();disposeOpponents();gates?.dispose();launchVisual?.dispose();disposeVisual();disposeWorld();scene.clear();gl.renderLists.dispose();gl.dispose();gl.forceContextLoss();onMetrics?.({phase:'disposed',calls:gl.info.render.calls,triangles:gl.info.render.triangles,points:gl.info.render.points,geometries:gl.info.memory.geometries,textures:gl.info.memory.textures,framebufferWidth:canvas.width,framebufferHeight:canvas.height,pixelRatio,targetFps:0,lastFrameMs:0,contextLost:gl.getContext().isContextLost()});canvas.remove();
  };
  signal.addEventListener('abort',dispose,{once:true});
  const beginNaturalRecovery=()=>{
    if(!physical||phase!=='racing'||recoveryState()||frame.elapsed<=0||frame.finished)return false;
    const reason=evaluateSnowCrash({speed:frame.speed,grounded:frame.grounded,boundaryImpact:frame.boundaryImpact,landingSpeed:frame.landingSpeed});
    if(reason!=='boundary'&&reason!=='hard-landing'&&!isSnowOffBalanceLanding(frame,wasGrounded,steering.value))return false;
    const current={...frame};
    const started=aiRace?aiRace.beginRecovery():engine.beginRecovery!();
    if(!started)return false;
    // The current simulation frame must be posed before taking the ragdoll snapshot.
    poseRacer(racer,current,steering.value,0);physical.begin(current);
    steering.clear();recoveryInput.clear();emit(true);return true;
  };
  const tick=(now:number)=>{
    if(disposed)return;
    let changed=false;
    const real=lastNow?Math.max(0,(now-lastNow)/1000):0;lastNow=now;
    const dt=clamp(real,0,.10);
    if(document.hidden){handle=requestAnimationFrame(tick);return;}
    try {
      if(phase==='countdown'||phase==='racing'){
        elapsedVisual+=dt;
        if(phase==='countdown'){const previous=Math.ceil(countdown);countdown=visibleCountdown(countdown,options.elasticLaunch?Math.min(real,.25):real,!countdownNeedsFrame);changed=Math.ceil(countdown)!==previous;if(countdown<=0){countdown=0;if(options.elasticLaunch){if(aiRace){const start=aiRace.releaseLaunch();frame=start.player;aiFrames=start.opponents;}else frame=engine.releaseLaunch!();audio?.elasticRelease?.();}phase='racing';audio?.cue('go');changed=true;}else if(changed)audio?.cue('countdown');}
        else {const beforeRecovery=recoveryState(),beforeTime=frame.elapsed;
          if(beforeRecovery&&physical){if(beforeRecovery.phase==='crashed')physical.crashStep(dt,o=>aiRace?aiRace.observeRecovery(o):engine.observeRecovery!(o));
          const input=recoveryInput.peek();if(aiRace){const state=aiRace.advance(dt,0,0,input);frame=state.player;aiFrames=state.opponents;}else{const state=engine.advanceRecovery!(dt,input);if(state)frame=state.frame;}
          if(frame.elapsed>beforeTime)recoveryInput.consume();if(!recoveryState())physical.remount();}
          else if(aiRace){const state=aiRace.advance(dt,steering.value,steering.brake);frame=state.player;aiFrames=state.opponents;}else frame=engine.advance(dt,steering.value,steering.brake);if(!beforeRecovery&&frame.elapsed>beforeTime&&beginNaturalRecovery())changed=true;if(!recoveryState()&&frame.elapsed>2&&frame.speed<.22&&steering.brake===0)stalledSeconds+=dt;else stalledSeconds=0;const landed=frame.grounded&&!wasGrounded;if(landed)audio?.impact(frame.landing??.35);wasGrounded=frame.grounded;audio?.update({speed:frame.speed,surface:frame.surface??'powder',grounded:frame.grounded,brake:frame.brake??steering.brake,slip:frame.slip,paused:false});if(frame.finished){phase='finished';steering.clear();audio?.update({speed:0,surface:'powder',grounded:true,paused:true});audio?.cue('finish');changed=true;}}
        if(qualityWindow.observe(real)){quality=qualityWindow.quality;applyDetail();pixelRatio=renderPixelRatio(lastW,lastH);gl.setPixelRatio(pixelRatio);gl.setSize(lastW,lastH,false);changed=true;}
      }
      const active=phase==='racing'||phase==='countdown';
      if(active||changed||dirty||(phase==='ready'&&now-lastRender>100)){render(dt);lastRender=now;dirty=false;if(phase==='countdown'&&countdownNeedsFrame){countdownNeedsFrame=false;lastNow=performance.now();}
        if(onMetrics&&now-lastMetrics>400){lastMetrics=now;onMetrics({phase,calls:gl.info.render.calls,triangles:gl.info.render.triangles,points:gl.info.render.points,geometries:gl.info.memory.geometries,textures:gl.info.memory.textures,framebufferWidth:canvas.width,framebufferHeight:canvas.height,pixelRatio,targetFps:quality==='standard'?50:30,lastFrameMs:real*1000,contextLost:gl.getContext().isContextLost()});}}
      emit(changed);
    } catch(error) {dispose();onError(error instanceof Error?error.message:'The race could not continue.');return;}
    handle=requestAnimationFrame(tick);
  };
  emit(true);handle=requestAnimationFrame(tick);
  return {launch,pause,resume,restart,dispose,steering,recoveryInput:physical?recoveryInput:undefined};
}
