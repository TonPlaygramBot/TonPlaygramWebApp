import * as T from 'three';
import { HumanModelLoader } from '../tiranastreets-november/HumanModelLoader';
import { selectedPlayerUrl } from '../tiranastreets-november/playerCatalog.mjs';
import { loadPlayerModelBytes } from '../tiranastreets-november/playerModelBytes.mjs';
import { hideAuthoredPlayerWeapon, normalizePlayableHuman, humanoidBoneGroups, solveHumanoidLimb } from '../tiranastreets-november/street-career/humanoidRig.mjs';
import { currentGolfHole, GOLF_HOLES, golfGroundHeight, golfSurfaceAt, aimGolfAt } from './golfCore.mjs';
import { GOLF_MAP_DATA } from './golfMapData.mjs';
import { golfSwingTimeline,sampleGolfSwing,golfSoundEvents,drainGolfSounds,createGolfAudio } from './golfPresentation.mjs';
import { buildGolfTrailGeometry } from './golfTrailGeometry.mjs';

const M=new T.Vector3(0,1,0);
const raw=(color,roughness=.78,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(x,y,t)=>x+(y-x)*t;
const rnd=(i)=>{const v=Math.sin(i*17.752+3.124)*43758.5453;return v-Math.floor(v);};
const smooth=t=>t*t*(3-2*t);
function cleanup(root){
 const gs=new Set(),ms=new Set(),ts=new Set(),ss=new Set();
 root.traverse(o=>{
  if(o.geometry)gs.add(o.geometry);
  if(o.isInstancedMesh)o.dispose();
  if(o.isSkinnedMesh)ss.add(o.skeleton);
  for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)ms.add(m);
 });
 for(const m of ms)for(const v of Object.values(m))if(v?.isTexture)ts.add(v);
 const imgs=new Set();
 for(const g of gs)g.dispose();for(const m of ms)m.dispose();
 for(const t of ts){if(typeof t.image?.close==='function')imgs.add(t.image);t.dispose();}
 for(const i of imgs)i.close();for(const s of ss)s.dispose();
 root.removeFromParent();
}
function inside(points,x,z){
 let on=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [ax,az]=points[i],[bx,bz]=points[j];
  if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)on=!on;
 }
 return on;
}
const inLake=(polys,x,z)=>polys.some(p=>inside(p.outer,x,z)&&!p.holes.some(r=>inside(r,x,z)));
function hGrid(g,x,z){
 const u=clamp((x-g.x0)/g.step,0,g.nx-1),v=clamp((z-g.z0)/g.step,0,g.nz-1);
 const i=Math.min(g.nx-2,Math.floor(u)),j=Math.min(g.nz-2,Math.floor(v)),q=j*g.nx+i;
 return lerp(lerp(g.heights[q],g.heights[q+1],u-i),lerp(g.heights[q+g.nx],g.heights[q+g.nx+1],u-i),v-j);
}
function newLake(shape,y,mat){
 const outline=new T.Shape();
 shape.outer.forEach(([x,z],i)=>i?outline.lineTo(x,-z):outline.moveTo(x,-z));
 for(const ring of shape.holes){
  const p=new T.Path();
  ring.forEach(([x,z],i)=>i?p.lineTo(x,-z):p.moveTo(x,-z));
  outline.holes.push(p);
 }
 const m=new T.Mesh(new T.ShapeGeometry(outline).rotateX(-Math.PI/2),mat);
 m.position.y=y;m.receiveShadow=true;return m;
}
function shapeGround(hole,geo){
 const g=geo.grid,x1=g.x0+(g.nx-1)*g.step,z1=g.z0+(g.nz-1)*g.step,b=hole.bounds;
 const dist=(x,z)=>Math.max(b.minX-x,0,x-b.maxX,b.minZ-z,0,z-b.maxZ);
 const height=(x,z)=>{
  const d=dist(x,z),y=golfGroundHeight(hole,x,z);
  if(!d)return y;
  const lake=inLake(geo.polygons,x,z);
  const z0=lake?geo.waterY-1.9:hGrid(g,x,z);
  return lerp(y,z0,smooth(clamp(d/40,0,1)));
 };
 const grounds=new T.Group();
 const far=geo.far,farWidth=far.step*(far.nx-1),farDepth=far.step*(far.nz-1);
 const zFar=far.z0+farDepth/2,xFar=far.x0+farWidth/2;
 const regional=new T.PlaneGeometry(farWidth,farDepth,far.nx-1,far.nz-1).rotateX(-Math.PI/2).translate(xFar,0,zFar);
 const rp=regional.attributes.position;
 for(let i=0;i<rp.count;i++){
  const x=rp.getX(i),z=rp.getZ(i),away=Math.max(g.x0-x,x-x1,g.z0-z,z-z1,0);
  rp.setY(i,hGrid(far,x,z)-1.2-9*(1-smooth(clamp(away/22,0,1))));
 }
 regional.computeVertexNormals();
 const foothills=new T.Mesh(regional,raw(0x51664a,.94));grounds.add(foothills);
 const land=new T.PlaneGeometry(x1-g.x0,z1-g.z0,172,146).rotateX(-Math.PI/2).translate((x1+g.x0)/2,0,(z1+g.z0)/2);
 const pos=land.attributes.position;
 const colors=new Float32Array(pos.count*3),c=new T.Color();
 const palette={tee:0x55743a,fairway:0x55713b,green:0x6b894d,rough:0x53643e,water:0x5a6947,sand:0xa99a76,'out-of-bounds':0x48563a};
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i);
  const s=golfSurfaceAt(hole,x,z), mapped=inLake(geo.polygons,x,z);
  let y=height(x,z)-(s==='water'?.43:0);
  if(mapped&&dist(x,z)>0)y=Math.min(y,geo.waterY-.26);
  pos.setY(i,y);
  c.setHex(mapped?0x454c38:palette[s]);
  const stripe=s==='green'||s==='fairway'?.092*Math.tanh(Math.cos(z*.32+x*.075)*5):0;
  c.multiplyScalar(.96+(rnd(i)-.5)*.08+stripe+.05*Math.sin(x*.065)*Math.sin(z*.122));
  c.toArray(colors,i*3);
 }
 land.setAttribute('color',new T.BufferAttribute(colors,3));land.computeVertexNormals();
 const landMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.90});
 landMat.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 golfXZ;').replace('#include <begin_vertex>','#include <begin_vertex>\ngolfXZ=position.xz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 golfXZ;').replace('#include <color_fragment>',`
    #include <color_fragment>
    float a=fract(sin(dot(floor(golfXZ*115.),vec2(47.351,119.7)))*41758.53);
    float b=sin(golfXZ.x*29.2+sin(golfXZ.y*20.))*sin(golfXZ.y*33.74);
    diffuseColor.rgb*=.93+.075*a+.035*b;
  `);
 };
 const terrain=new T.Mesh(land,landMat);terrain.receiveShadow=true;grounds.add(terrain);
 const mapped=new T.MeshPhysicalMaterial({color:0x426c71,roughness:.34,metalness:.16,clearcoat:.35,side:T.DoubleSide});
 const pond=new T.MeshPhysicalMaterial({color:0x365f53,roughness:.44,metalness:.10,clearcoat:.38,side:T.DoubleSide});
 for(const p of geo.polygons)grounds.add(newLake(p,geo.waterY,mapped));
 for(const w of hole.water){
  const ring=Array.from({length:64},(_,i)=>[w.x+w.rx*Math.cos(i*Math.PI/32),w.z+w.rz*Math.sin(i*Math.PI/32)]);
  grounds.add(newLake({outer:ring,holes:[]},height(w.x,w.z)-.145,pond));
 }
 const d=new T.Object3D();
 if(geo.road.length){
  // A single opaque ribbon batch rests on the authored near terrain. The
  // opaque water meshes naturally occlude submerged pieces at the shoreline.
  const trails=new T.Mesh(buildGolfTrailGeometry(land,geo.road),raw(0x7c7c6b,.96));
  trails.receiveShadow=true;grounds.add(trails);
 }
 const points=[];
 for(let i=0;i<480&&points.length<200;i++){
  const x=lerp(-178,191,rnd(i*7+3)),z=lerp(10,274,rnd(i*7+4));
  if(Math.abs(x)<24||inLake(geo.polygons,x,z)||hole.water.some(w=>Math.hypot((x-w.x)/w.rx,(z-w.z)/w.rz)<1.35))continue;
  if(golfSurfaceAt(hole,x,z)!=='rough'&&dist(x,z)<5)continue;
  points.push([x,z,3.8+rnd(i*7+5)*5.7,rnd(i*7+6)]);
 }
 const trunks=new T.InstancedMesh(new T.CylinderGeometry(.09,.18,1,7),raw(0x615440,.95),points.length);
 const crowns=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),raw(0x587547,.96),points.length*3);
 points.forEach(([x,z,high,variant],i)=>{
  const y=height(x,z);
  d.rotation.set(.02+variant*.04,variant*4,.025);d.position.set(x,y+high*.26,z);d.scale.set(1,high*.54,1);d.updateMatrix();trunks.setMatrixAt(i,d.matrix);
  for(let k=0;k<3;k++){
   const phase=k*2.4+variant;const radius=high*(.32+variant*.055);
   d.position.set(x+Math.sin(phase)*radius*.33,y+high*(.59+.09*k),z+Math.cos(phase)*radius*.35);
   d.rotation.set(phase*.07,phase,phase*.035);
   d.scale.set(radius*(1-.13*k),high*(.32-.035*k),radius*(.88-.09*k));d.updateMatrix();crowns.setMatrixAt(i*3+k,d.matrix);
   crowns.setColorAt(i*3+k,new T.Color().setHSL(.22+variant*.055,.25+variant*.22,.24+k*.044));
  }
 });
 grounds.add(trunks,crowns);
 // Dense small ground-cluster geometry is confined to rough adjacent to play.
 const blades=new T.InstancedMesh(new T.ConeGeometry(.065,.27,3),raw(0x66734a,.98),480);
 let count=0;
 for(let i=0;i<1050&&count<480;i++){
  const x=(rnd(i*9+500)-.5)*72,z=rnd(i*9+501)*Math.min(hole.cup.z+16,178);
  if(golfSurfaceAt(hole,x,z)!=='rough')continue;
  d.position.set(x,height(x,z)+.064,z);d.rotation.set(.14,2*i,.12);d.scale.set(.82,.5+rnd(i)*1.6,1);d.updateMatrix();blades.setMatrixAt(count++,d.matrix);
 }
 blades.count=count;grounds.add(blades);
 return {grounds,height};
}

function createFlag(scene,hole){
 const x=hole.cup.x,z=hole.cup.z,y=golfGroundHeight(hole,x,z),group=new T.Group();group.position.set(x,y,z);
 const white=raw(0xf1e9cf,.41),dark=raw(0x11180e),blue=raw(0xe3b861,.65);
 const holeMesh=new T.Mesh(new T.CircleGeometry(.112,26).rotateX(-Math.PI/2),dark);holeMesh.position.y=.012;group.add(holeMesh);
 const shaft=new T.Mesh(new T.CylinderGeometry(.017,.022,2.2,10),white);shaft.position.y=1.10;group.add(shaft);
 const cloth=new T.Mesh(new T.PlaneGeometry(.68,.34,8,5),blue);cloth.material.side=T.DoubleSide;cloth.position.set(.34,2.00,0);
 group.add(cloth);scene.add(group);
 return {group,cloth};
}

async function readActor(renderer,url,signal){
 const loader=new HumanModelLoader();let game;
 try{
  loader.configure(renderer);
  const bytes=await loadPlayerModelBytes(url,{signal});
  game=await loader.parseAsync(bytes,new URL('.',new URL(url,location.href)).href);
  if(signal.aborted)throw new DOMException('Golf scene closed','AbortError');
  hideAuthoredPlayerWeapon(game.scene);
  const model=normalizePlayableHuman(game.scene);
  const bones=humanoidBoneGroups(game.scene).find(group=>['hips','spine','leftarm','rightarm','lefthand','righthand'].every(key=>group.has(key)));
  if(!bones)throw Error('Unverified human rig');
  const mixer=new T.AnimationMixer(game.scene);
  const idle=game.animations.find(a=>/^idle/i.test(a.name));
  const bind=new Map([...bones].map(([,b])=>[b,b.quaternion.clone()]));
  return {model,bones,bind,mixer,idle:idle?mixer.clipAction(idle):null,
    dispose(){mixer.stopAllAction();mixer.uncacheRoot(game.scene);cleanup(model);}};
 }catch(error){if(game)cleanup(game.scene);throw error;}
 finally{loader.dispose();}
}

export function createTiranaGolfScene(host,{onStatus=()=>{}}={}){
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
 renderer.setClearColor(0xaebfbd);renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
 renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,1.45));
 let dirty=true,settleUntil=0;
 const invalidate=(ms=0)=>{dirty=true;if(ms)settleUntil=performance.now()+ms;};
 const canvas=renderer.domElement;host.append(canvas);
 const audio=createGolfAudio(),audioScope=host.parentElement??host;
 const unlockAudio=e=>{if(e.isTrusted)audio.unlock();};
 audioScope.addEventListener('pointerup',unlockAudio,{passive:true,capture:true});
 audioScope.addEventListener('click',unlockAudio,true);
 audioScope.addEventListener('keydown',unlockAudio,true);
 const audioButton=document.createElement('button');audioButton.type='button';audioButton.textContent='♪';audioButton.setAttribute('aria-label','Çaktivizo tingullin');
 Object.assign(audioButton.style,{position:'absolute',right:'10px',top:'34%',pointerEvents:'auto',zIndex:3,width:'48px',height:'48px',borderRadius:'24px',background:'#182920dd',color:'white',border:'1px solid #d9e6bc'});
 let muted=false;audioButton.addEventListener('pointerdown',e=>e.stopPropagation());audioButton.addEventListener('click',e=>{e.stopPropagation();muted=!muted;audio.mute(muted);if(!muted)audio.unlock();audioButton.textContent=muted?'♪×':'♪';audioButton.setAttribute('aria-label',muted?'Aktivizo tingullin':'Çaktivizo tingullin');});host.append(audioButton);
 const observer=new ResizeObserver(()=>{size();});observer.observe(host);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(51,1,.07,980);
 scene.background=new T.Color(0xb1c7ca);scene.fog=new T.FogExp2(0xb1c7ca,.0027);
 const sky=new T.Mesh(new T.SphereGeometry(730,24,15),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,toneMapped:false,
  vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`
    varying vec3 ray;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.47,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
    void main(){
     vec3 d=normalize(ray);float y=clamp(d.y,0.,1.);
     vec3 color=mix(vec3(.65,.77,.76),vec3(.20,.41,.60),pow(y,.56));
     vec2 p=d.xz/max(.17,y+.21)*2.6;
     float c=n(p)*.60+n(p*2.1)*.25+n(p*4.5)*.15;
     float cloud=smoothstep(.51,.74,c)*smoothstep(.015,.14,y);
     color=mix(color,vec3(.94,.94,.88),cloud*.87);
     gl_FragColor=vec4(color,1.);
     #include <colorspace_fragment>
    }`
 }));sky.renderOrder=-2;scene.add(sky);
 function size(){const w=host.clientWidth,h=host.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();invalidate(120);}}
 size();
 const hemisphere=new T.HemisphereLight(0xe5f1ff,0x817145,1.76);scene.add(hemisphere);
 const sun=new T.DirectionalLight(0xfff0c5,2.3);sun.position.set(-36,56,-28);sun.castShadow=true;scene.add(sun,sun.target);
 Object.assign(sun.shadow.camera,{left:-27,right:27,top:31,bottom:-31,near:.2,far:145});
 sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.10;
 const owner=new AbortController();
 let stopped=false,frame=0,round,hole,grounds,flag,heading=0,run,ready;
 const cast={};const state={turi:'loading',companion:'loading',marshal:'loading'};
 onStatus({...state});
 const addModel=(key,url)=>{void readActor(renderer,url,owner.signal).then(a=>{
  if(stopped){a.dispose();return;}
  cast[key]=a;if(key!=='turi')a.idle?.play();scene.add(a.model);renderer.shadowMap.needsUpdate=true;
  a.model.traverse(n=>{
   if(!n.isMesh)return;
   n.castShadow=true;n.receiveShadow=true;
   if(key!=='turi'&&/Outfit_Top/i.test(n.name)){
    const materials=Array.isArray(n.material)?n.material:[n.material];
    materials.forEach(m=>m?.color?.multiply(new T.Color(key==='marshal'?0xf1b694:0xb0bfc2)));
   }
  });
  if(key==='marshal')a.model.scale.setScalar(.957);
  state[key]='loaded';host.dataset[`golf${key[0].toUpperCase()+key.slice(1)}`]='loaded';onStatus({...state});invalidate(120);
 }).catch(()=>{if(!stopped){state[key]='unavailable';onStatus({...state});}});};
 const clothedHuman='/assets/table-tennis/chess-human.glb';
 addModel('turi',selectedPlayerUrl());addModel('companion',clothedHuman);addModel('marshal',clothedHuman);
 const ball=new T.Mesh(new T.SphereGeometry(.054,20,13),raw(0xfaf5df,.34));ball.castShadow=true;scene.add(ball);
 const clubHead=new T.Mesh(new T.BoxGeometry(.13,.048,.083),raw(0x66737a,.36,.62));
 const clubShaft=new T.Mesh(new T.CylinderGeometry(.017,.023,1,9),raw(0xafbab8,.39,.68));
 scene.add(clubHead,clubShaft);
 const aimGuide=new T.InstancedMesh(new T.SphereGeometry(.084,9,6),new T.MeshBasicMaterial({color:0xffe29a,transparent:true,opacity:.79}),16);scene.add(aimGuide);
 const guide=new T.Object3D(),eye=new T.Vector3(),focus=new T.Vector3(),ballLoc=new T.Vector3(),turnTip=new T.Vector3(),grip=new T.Vector3(),between=new T.Vector3(),shaftDir=new T.Vector3(),hand=new T.Vector3();
 function setRound(value){
  const next=currentGolfHole(value);
  if(!next)throw Error('Invalid Golf round');
  if(!hole||next.id!==hole.id){
   if(grounds)cleanup(grounds.grounds);if(flag)cleanup(flag.group);
   hole=next;grounds=shapeGround(next,GOLF_MAP_DATA[next.id]);scene.add(grounds.grounds);flag=createFlag(scene,hole);ready=false;
  }
  round=value;heading=aimGolfAt(round.ball,hole.cup);ball.visible=round.phase!=='hole-complete'&&round.phase!=='round-complete';
  host.dataset.golfHole=hole.id;invalidate(450);
 }
 function setHeading(value){if(Number.isFinite(value)){heading=value;invalidate(350);}}
 function playShot(shot,options={}){
  if(stopped||run||!shot?.samples?.length)return Promise.resolve(false);
  const copy=options.actor==='rival'?'companion':'turi';
  return new Promise(resolve=>{run={start:performance.now(),shot,resolve,actor:copy,samples:shot.samples,i:0,timeline:golfSwingTimeline(shot.controls.club,shot.controls.power,globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches,shot.duration),events:golfSoundEvents(shot),eventIndex:0,rollAt:0};});
 }
 function poseGolfer(at,h,phase=0,key='turi'){
  const dx=Math.sin(h),dz=Math.cos(h),lx=dz,lz=-dx;
  const actor=cast[key];
  const px=at.x+lx*.65-dx*.14,pz=at.z+lz*.65-dz*.14;
  const y=grounds.height(px,pz);
  const backs=phase,gripTravel=.14*Math.sin(backs),lift=.14*Math.abs(backs);
  grip.set(at.x+lx*.31+dx*(-.09+gripTravel),at.y+.90+lift,at.z+lz*.31+dz*(-.09+gripTravel));
  turnTip.set(grip.x-lx*.31+dx*.85*Math.sin(backs),grip.y-.85*Math.cos(backs),grip.z-lz*.31+dz*.85*Math.sin(backs));
  if(actor){
   actor.model.position.set(px,y,pz);actor.model.rotation.set(0,h-Math.PI/2+backs*.22,-.03);
   for(const [bone,q] of actor.bind)bone.quaternion.copy(q);
   actor.bones.get('spine')?.rotateX(.21+.07*Math.abs(backs));
   actor.model.updateMatrixWorld(true);
   solveHumanoidLimb(actor.model,actor.bones,'right',grip);
   hand.copy(grip).lerp(turnTip,.125);
   solveHumanoidLimb(actor.model,actor.bones,'left',hand);
   const wrist=actor.bones.get('righthand');
   if(wrist)wrist.getWorldPosition(grip);
  }
  clubHead.position.copy(turnTip);clubHead.rotation.y=h;
  shaftDir.copy(grip).sub(turnTip);between.copy(turnTip).lerp(grip,.5);
  clubShaft.position.copy(between);clubShaft.scale.y=shaftDir.length()||.001;
  clubShaft.quaternion.setFromUnitVectors(M,shaftDir.normalize());
 }
 function poseWatch(key,x,z,h,dt){
  const a=cast[key];if(!a)return;
  const ground=grounds.height(x,z);
  a.model.position.set(x,ground,z);
  a.model.rotation.set(0,h,0);
  if(a.idle){
   if(!a.idle.isRunning())a.idle.play();
   a.mixer.update(dt);
  }else{
   // The existing clothed asset has a bind pose but no Idle clip.
   for(const [bone,q] of a.bind)bone.quaternion.copy(q);
   a.model.updateMatrixWorld(true);
   for(const [side,value] of [['left',.22],['right',-.22]]){
    hand.set(value,.86,.10);a.model.localToWorld(hand);
    solveHumanoidLimb(a.model,a.bones,side,hand);
   }
  }
 }
 let last=performance.now(),shadowAt=0,hiddenAt=0;
 function onVisibility(){
  if(document.hidden){hiddenAt=performance.now();return;}
  if(run&&hiddenAt)run.start+=performance.now()-hiddenAt;
  hiddenAt=0;last=performance.now();invalidate(200);
 }
 document.addEventListener('visibilitychange',onVisibility);
 function update(now){
  if(stopped)return;
  frame=requestAnimationFrame(update);
  if(document.hidden||!round||!hole||!grounds)return;
  if(!run&&!dirty&&now>=settleUntil)return;
  if(now-last<(run?29:50))return;
  dirty=false;
  const dt=Math.min(.060,(now-last)/1000);last=now;
  let p=round.ball,h=heading,phase=0,actor='turi',tracking=false;
  if(run){
   h=run.shot.controls.heading;actor=run.actor;
   const elapsed=(now-run.start)/1000,prep=run.timeline.contact,t=Math.max(0,elapsed-prep)*1.5;
   phase=sampleGolfSwing(elapsed,run.timeline).arc;
   if(elapsed>=prep){const next=drainGolfSounds(run.events,run.eventIndex,t);run.eventIndex=next.index;if(next.event)audio.emit(next.event.kind,run.shot.controls.club,run.shot.controls.power);}
   if(t>0){
    const list=run.samples;
    while(run.i+1<list.length&&list[run.i+1].t<t)run.i++;
    const a=list[run.i],b=list[Math.min(run.i+1,list.length-1)],r=clamp((t-a.t)/Math.max(.001,b.t-a.t),0,1);
    p={x:lerp(a.x,b.x,r),y:lerp(a.y,b.y,r),z:lerp(a.z,b.z,r)};
    tracking=t>.16;
    if(a.phase==='roll'&&t<run.shot.duration&&t>=run.rollAt){audio.emit('roll');run.rollAt=t+.28;}
    if(t>=run.shot.duration+.24){
     const finished=run;run=null;finished.resolve(true);
    }
   }
  }
  const a=run?.samples[0]??round.ball,dx=Math.sin(h),dz=Math.cos(h),lx=dz,lz=-dx;
  poseGolfer(a,h,phase,actor);
  const spectator=actor==='turi'?'companion':'turi';poseWatch(spectator,a.x+lx*2.65+dx*4.15,a.z+lz*2.65+dz*4.15,h-.64,dt);
  poseWatch('marshal',a.x-lx*3.4+dx*9.2,a.z-lz*3.4+dz*9.2,h+.72,dt);
  ballLoc.set(p.x,p.y+.032,p.z);ball.position.copy(ballLoc);
  ball.visible=Boolean(run)||!['hole-complete','round-complete'].includes(round.phase);
  aimGuide.visible=!run&&round.phase==='ready';
  const max=round.lie==='green'?8:21;
  if(aimGuide.visible){for(let i=0;i<16;i++){
    const d=(i+1)*max/16,x=round.ball.x+dx*d,z=round.ball.z+dz*d;
    guide.position.set(x,grounds.height(x,z)+.10,z);guide.updateMatrix();aimGuide.setMatrixAt(i,guide.matrix);
   }aimGuide.instanceMatrix.needsUpdate=true;aimGuide.computeBoundingSphere();}
  const target=tracking?p:a;
  const putting=round.lie==='green'&&!run;
  const depth=tracking?10.7:putting?4.7:7.36,offset=tracking?1.9:putting?.83:1.72;
  eye.set(target.x-dx*depth+lx*offset,Math.max(target.y,grounds.height(target.x,target.z))+(tracking?4.2:putting?2.12:3.12),target.z-dz*depth+lz*offset);
  focus.set(target.x+dx*(tracking?3.8:putting?4.3:11.7)-lx*(tracking?0:.98),
   Math.max((tracking?p.y:target.y),0)+(tracking?1.0:putting?.36:.72),
   target.z+dz*(tracking?3.8:putting?4.3:9.7)-lz*(tracking?0:.98));
  if(!ready){camera.position.copy(eye);ready=true;}else camera.position.lerp(eye,1-Math.exp(-dt*7));
  camera.lookAt(focus);
  sun.target.position.set(target.x,0,target.z);sun.position.set(target.x-36,56,target.z-28);
  if(flag){flag.group.rotation.y=now*.0005;const a=flag.cloth.geometry.attributes.position;
   for(let i=0;i<a.count;i++)a.setZ(i,(a.getX(i)+.34)*.10*Math.sin(a.getX(i)*13+now*.004));
   a.needsUpdate=true;
  }
  sky.position.copy(camera.position);
  if(now-shadowAt>180){shadowAt=now;renderer.shadowMap.needsUpdate=true;}
  renderer.render(scene,camera);
  if(!host.dataset.golfDraws){host.dataset.golfDraws=String(renderer.info.render.calls);host.dataset.golfTriangles=String(renderer.info.render.triangles);}
 }
 function dispose(){
  stopped=true;audio.dispose();audioButton.remove();audioScope.removeEventListener('pointerup',unlockAudio,true);audioScope.removeEventListener('click',unlockAudio,true);audioScope.removeEventListener('keydown',unlockAudio,true);owner.abort();cancelAnimationFrame(frame);observer.disconnect();document.removeEventListener('visibilitychange',onVisibility);
  run?.resolve(false);run=null;
  Object.values(cast).forEach(a=>a.dispose());
  cleanup(scene);renderer.dispose();canvas.remove();
 }
 frame=requestAnimationFrame(update);
 return {setRound,setHeading,playShot,unlockAudio:audio.unlock,dispose};
}
