import * as T from 'three';
import {makeBowlingHumanCast} from './bowlingHumanCast.mjs';
import {BOWLING_CAST_WINDUP_MS} from './bowlingCastMotion.mjs';
import {BOWLING_VENUE,sampleBowlingReturn} from './bowlingVenueLayout.mjs';
import {buildBowlingChampionshipArena} from './bowlingChampionshipArena.mjs';
import {LANE,PIN_LAYOUT} from './bowlingCore.mjs';
import {BOWLING_PIN_PROFILE,buildBowlingBallRoll,bowlingPinDirection,sampleBowlingPinFall} from './bowlingMotion.mjs';
const D=18.288,S=2.3,R=.29,X=3.35;
const laneZ=z=>S-(D+S)*z/LANE.pinDeckZ;
const laneX=x=>x*X;
const motionScale={xScale:X,zScale:-(D+S)/LANE.pinDeckZ,radius:R};
// The visual lane is widened for portrait clarity; the game model remains authoritative.
export function createBowlingScene(host,onLost,reduced=false,{championship=false}={}){
 const scene=new T.Scene();scene.background=new T.Color('#091923');scene.fog=new T.Fog('#091923',24,56);
 const r=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.16;
 const c=new T.PerspectiveCamera(40,1,.08,70);c.position.set(0,4.15,7.4);c.lookAt(0,.2,-8.5);
 const gs=new Set(),ms=new Set();
 const geometry=g=>(gs.add(g),g), material=m=>(ms.add(m),m);
 const mat=(color,roughness=.63,metalness=.05,emissive=0,emissiveIntensity=0)=>material(new T.MeshStandardMaterial({color,roughness,metalness,emissive,emissiveIntensity}));
 const box=(m,w,h,d,x,y,z)=>{const a=new T.Mesh(geometry(new T.BoxGeometry(w,h,d)),m);a.position.set(x,y,z);scene.add(a);return a;};
 const navy=mat(0x172b38),black=mat(0x06141c),carbon=mat(0x263a44,.38,.48),brass=mat(0xbe9257,.3,.65),teal=mat(0x4de2d0,.42,.2,0x4de2d0,1.35),warm=mat(0xffd398,.4,.1,0xffbd76,.52);
 const slats=(championship?[0xc49a73,0xbc9066,0xba8f63,0xc79c76,0xb88b61]:[0xa47343,0xbd8b56,0xad8053,0x956a44,0xba8f5e]).map(x=>mat(x,.39,.05));
 const strip=geometry(new T.BoxGeometry(.122,.10,26.2)),o=new T.Object3D();
 slats.forEach((m,p)=>{
   const xs=Array.from({length:28},(_,i)=>i).filter(i=>(i*7+(i%3))%5===p);
   const batch=new T.InstancedMesh(strip,m,xs.length);
   xs.forEach((i,j)=>{o.position.set((i-13.5)*.122,-.05,-8.4);o.updateMatrix();batch.setMatrixAt(j,o.matrix);});
   scene.add(batch);
 });
 box(navy,22,.24,33,0,-.46,-6);box(carbon,6.3,.14,4.2,0,-.11,6.2);box(black,5.22,.55,26.2,0,-.34,-8.4);
 for(const s of [-1,1]){
   box(carbon,.50,.13,26.2,s*1.97,-.1,-8.4);box(black,.23,.03,26.2,s*1.97,-.026,-8.4);
   box(brass,.10,.22,26.2,s*2.28,.0,-8.4);box(navy,.37,.42,26.2,s*2.52,.08,-8.4);
   box(teal,.031,.023,26.2,s*2.45,.307,-8.4);if(!championship)box(navy,1.50,4.1,27,s*5.15,1.65,-8.4);
   if(!championship)for(let i=0;i<4;i++){box(carbon,.11,3.5,.37,s*4.39,1.57,-4.5-i*4.6);box(warm,.095,.06,3.2,s*3.08,3.7,-4.5-i*4.6);}
 }
 const disposeArena=championship?buildBowlingChampionshipArena(T,scene,{box,mat,geometry,material}):()=>{};
  if(championship){
   box(black,4.44,2.8,.3,0,1.10,-22.26);
   box(brass,5.8,.075,.71,0,2.66,-22.3);
 }else{
   box(navy,14,5.5,.6,0,2.2,-23);box(black,4.44,3.2,.3,0,1.3,-22.26);
   box(carbon,5.8,1.05,.65,0,3.29,-22.3);box(brass,5.8,.075,.71,0,2.75,-22.3);
   box(teal,5.4,.071,.081,0,3.62,-21.95);box(warm,3.4,.029,.09,0,2.64,-22);
 }
 box(black,3.39,.013,.069,0,.009,S-.14);
 for(let i=-3;i<=3;i++){const t=new T.Shape();t.moveTo(-.043,0);t.lineTo(.043,0);t.lineTo(0,.16);t.closePath();const mesh=new T.Mesh(geometry(new T.ShapeGeometry(t).rotateX(-Math.PI/2)),carbon);mesh.position.set(i*.32,.009,-2+Math.abs(i)*.16);scene.add(mesh);}
 scene.add(new T.HemisphereLight(0xd3ebf6,0x654426,2.3));const key=new T.DirectionalLight(0xffdfb0,2);key.position.set(-3,8,-12);scene.add(key);
 const geo=geometry(new T.LatheGeometry(BOWLING_PIN_PROFILE.map(x=>new T.Vector2(...x)),20));
 const p=geo.getAttribute('position'),colors=new Float32Array(p.count*3),body=new T.Color(0xfff1d7),stripe=new T.Color(0xd2323c);
 for(let i=0;i<p.count;i++){const y=p.getY(i);((y>=.620&&y<=.644)||(y>=.665&&y<=.690)?stripe:body).toArray(colors,i*3);}
 geo.setAttribute('color',new T.BufferAttribute(colors,3));const pm=mat(0xffffff,.3);pm.vertexColors=true;
 const sg=geometry(new T.CircleGeometry(1,22).rotateX(-Math.PI/2)),sm=material(new T.MeshBasicMaterial({color:0x121a17,transparent:true,opacity:.28,depthWrite:false}));
 const shadow=(x,z,rx,rz)=>{const obj=new T.Mesh(sg,sm);obj.position.set(x,.014,z);obj.scale.set(rx,1,rz);scene.add(obj);return obj;};
 const pins=PIN_LAYOUT.map(({id,x,z})=>{const mx=laneX(x),mz=laneZ(z),mesh=new T.Mesh(geo,pm);scene.add(mesh);return{id,x:mx,z:mz,mesh,shade:shadow(mx,mz,.205,.17)};});
 const player=mat(0x159b95,.2,.32),rival=mat(0xe4c179,.23,.23);
 const ball=new T.Mesh(geometry(new T.SphereGeometry(R,30,18)),player),shade=shadow(0,S,.37,.31);scene.add(ball);
 // Three tangent finger recess marks expose the actual rotation visually.
 const finger=geometry(new T.CircleGeometry(R*.087,14));
 const recesses=new T.InstancedMesh(finger,mat(0x111a20,.72,.05),3);
 const peg=new T.Object3D(),fingerNormal=new T.Vector3(),fingerFront=new T.Vector3(0,0,1);
 [[-.126,.191,1],[.102,.19,1],[-.012,-.093,1]].forEach((coords,i)=>{
   fingerNormal.set(...coords).normalize();peg.position.copy(fingerNormal).multiplyScalar(R+.002);
   peg.quaternion.setFromUnitVectors(fingerFront,fingerNormal);peg.scale.setScalar(i===2?1.23:1);
   peg.updateMatrix();recesses.setMatrixAt(i,peg.matrix);
 });
 recesses.instanceMatrix.needsUpdate=true;ball.add(recesses);
 const fromRotation=new T.Quaternion(),toRotation=new T.Quaternion(),pinAxis=new T.Vector3();
 const returnAxis=new T.Vector3(),returnRotation=new T.Quaternion();
 const guideGeo=geometry(new T.BufferGeometry()),guide=new T.Line(guideGeo,material(new T.LineBasicMaterial({color:0x83eadd,transparent:true,opacity:.63})));
 const gp=new T.Float32BufferAttribute(new Float32Array(12),3);guideGeo.setAttribute('position',gp);guide.frustumCulled=false;scene.add(guide);
 let id=0,anim=null,dead=false,lost=false,lastIdle=0,aimPose={x:0,isAi:false};
 const cast=championship?makeBowlingHumanCast(r,scene,()=>request(),host):null;
 function request(){if(!id&&!dead&&!lost)id=requestAnimationFrame(draw);}
 function rack(mask){for(const {id,x,z,mesh,shade} of pins){mesh.visible=shade.visible=Boolean(mask&(1<<(id-1)));mesh.rotation.set(0,0,0);mesh.position.set(x,0,z);shade.position.set(x,.014,z);}request();}
 function focus({start=0,aim:heading=0,spin=0,isAi=false}={}){
   const x0=start*.385,target=heading*.625;
   for(let i=0;i<4;i++){const f=i*.22;gp.setXYZ(i,laneX(x0+(target-x0)*f+spin*.192*f**4),.027,laneZ(f*LANE.pinDeckZ));}
   gp.needsUpdate=true;
   if(!anim){aimPose={x:laneX(x0),isAi};cast?.focus(aimPose.x,S,isAi);}
   if(!anim){ball.visible=shade.visible=true;ball.material=isAi?rival:player;ball.position.set(laneX(x0),R,S);ball.rotation.set(0,0,0);shade.position.set(laneX(x0),.014,S);guide.visible=!isAi;}
   request();
 }
 function championshipView(queued=0){
   if(!championship)return;
   const k=reduced?0:queued, portrait=c.aspect<1;
   c.position.set(T.MathUtils.lerp(portrait?-.45:0,-3.38,k),T.MathUtils.lerp(portrait?3.28:4.15,4.07,k),T.MathUtils.lerp(portrait?10.4:8.8,10.0,k));
   c.lookAt(T.MathUtils.lerp(0,-3.78,k),T.MathUtils.lerp(portrait?.17:.2,.46,k),T.MathUtils.lerp(portrait?-7.25:-8.5,2.86,k));
   c.fov=T.MathUtils.lerp(portrait?40:35,portrait?47:39,k);c.updateProjectionMatrix();
 }
 function draw(now){
   id=0;
   if(dead||lost)return;
   let resolved;
   if(anim){
    let a=anim;if(a.start===null)a.start=now;const age=now-a.start;
    if(!a.returning){
    if(a.windup>0&&age<a.windup){
     const pose=cast.pose(age/a.windup*BOWLING_CAST_WINDUP_MS,a.castX,S,R,a.isAi);
     if(pose){ball.position.fromArray(pose.ball);shade.position.set(ball.position.x,.014,ball.position.z);}
     r.render(scene,c);request();return;
    }
    const ms=age-a.windup;
    if(a.windup>0)cast.pose(BOWLING_CAST_WINDUP_MS,a.castX,S,R,a.isAi,ms/1000,a.result.knockedCount===10);
    const t=Math.min(a.result.duration,ms/a.scale),samples=a.result.ballPath;
    while(a.i<samples.length-2&&samples[a.i+1].t<t)a.i++;
    const from=samples[a.i],to=samples[Math.min(samples.length-1,a.i+1)];
    if(from&&to){
     const f=Math.max(0,Math.min(1,(t-from.t)/Math.max(.0001,to.t-from.t))), x=T.MathUtils.lerp(from.x,to.x,f), z=T.MathUtils.lerp(from.z,to.z,f);
     const drop=a.result.gutterTime==null?0:.077*T.MathUtils.smoothstep(t-a.result.gutterTime,0,.17);
     ball.position.set(laneX(x),R-drop,laneZ(z));
     const current=a.rotations[a.i], next=a.rotations[Math.min(a.rotations.length-1,a.i+1)];
     if(current&&next)ball.quaternion.copy(fromRotation.fromArray(current)).slerp(toRotation.fromArray(next),f);
     shade.position.set(ball.position.x,.014,ball.position.z);
    }
    for(const pin of pins){
      const event=a.events.get(pin.id);if(!event)continue;
      const pose=sampleBowlingPinFall(event.direction,ms-event.t*a.scale,a.fall);
      pin.mesh.quaternion.setFromAxisAngle(pinAxis.set(pose.axisX,0,pose.axisZ),pose.angle);
      pin.mesh.position.set(pin.x+pose.x,pose.rise,pin.z+pose.z);
      pin.shade.position.set(pin.mesh.position.x,.014,pin.mesh.position.z);
    }
    if(ms>=a.result.duration*a.scale+a.fall){
      if(championship){a.returning={at:now,end:ball.position.toArray()};}
      else{anim=null;ball.visible=shade.visible=false;resolved=a.resolve;}
    }
    }
    if(a.returning){
      const duration=reduced?105:BOWLING_VENUE.returnTimeMs,phase=Math.min(1,(now-a.returning.at)/duration);
      const next=sampleBowlingReturn(a.returning.end,phase);host.dataset.bowlingReturn=phase>=1?'rack':next.visible?'visible':'conveyor';
      const dx=next.x-ball.position.x,dz=next.z-ball.position.z,length=Math.hypot(dx,dz);
      if(next.visible&&ball.visible&&length>1e-5){
        returnAxis.set(dz/length,0,-dx/length);
        returnRotation.setFromAxisAngle(returnAxis,length/R);
        ball.quaternion.premultiply(returnRotation).normalize();
      }
      ball.position.set(next.x,next.y,next.z);
      ball.visible=next.visible;
      shade.visible=false;
      championshipView(T.MathUtils.smoothstep(phase,0,.58)*(1-T.MathUtils.smoothstep(phase,.79,1)));
      if(phase>=1){anim=null;resolved=a.resolve;}
    }
    if(anim)request();
   }
   if(!anim&&cast&&!reduced&&document.visibilityState!=='hidden'){
    const animated=cast.hasAuthoredIdle();
    if(now-lastIdle>=42||resolved){
     cast.idle(Math.min(.078,(now-lastIdle)/1000));lastIdle=now;
     if(ball.visible&&cast.has(aimPose.isAi)){
      const pose=cast.pose(0,aimPose.x,S,R,aimPose.isAi);
      if(pose){ball.position.fromArray(pose.ball);shade.position.set(ball.position.x,.014,ball.position.z);}
     }
    }else if(animated){request();return;}
    if(animated)request();
   }
   r.render(scene,c);resolved?.(true);
 }
 function bowl(result,isAi){
   if(anim||dead||lost)return Promise.resolve(false);
   delete host.dataset.bowlingReturn;
   guide.visible=false;ball.material=isAi?rival:player;ball.visible=shade.visible=true;
   const events=new Map((result.pinEvents||[]).map(e=>[e.id,{...e,direction:bowlingPinDirection(e,motionScale)}]));
   for(const id of result.knockedIds)if(!events.has(id))events.set(id,{t:Math.max(0,result.duration-.18),direction:bowlingPinDirection({dx:0,dz:1},motionScale)});
   const rotations=buildBowlingBallRoll(result.ballPath,motionScale);
   return new Promise(resolve=>{anim={result,events,rotations,resolve,start:null,i:0,isAi,castX:laneX(result.ballPath[0]?.x??0),windup:!reduced&&cast?.has(isAi)?BOWLING_CAST_WINDUP_MS:0,scale:reduced?220:720,fall:reduced?75:390};request();});
 }
 function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;r.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,1.65));r.setSize(w,h,false);c.aspect=w/h;c.fov=c.aspect<1?40:35;c.updateProjectionMatrix();if(championship&&!anim?.returning)championshipView();request();}
 const contextLost=e=>{e.preventDefault();lost=true;if(id){cancelAnimationFrame(id);id=0;}let a=anim;anim=null;a?.resolve(false);onLost();};
 const visible=()=>{if(document.visibilityState==='visible')request();};
 if(cast)document.addEventListener('visibilitychange',visible);
 r.domElement.addEventListener('webglcontextlost',contextLost);r.domElement.setAttribute('aria-hidden','true');host.append(r.domElement);
 const observer=new ResizeObserver(resize);observer.observe(host);resize();rack(1023);focus();
 return {rack,focus,bowl,dispose(){dead=true;observer.disconnect();cancelAnimationFrame(id);anim?.resolve(false);anim=null;r.domElement.removeEventListener('webglcontextlost',contextLost);recesses.dispose();if(cast)document.removeEventListener('visibilitychange',visible);cast?.dispose();disposeArena();for(const g of gs)g.dispose();for(const m of ms)m.dispose();r.dispose();r.domElement.remove();}};
}
