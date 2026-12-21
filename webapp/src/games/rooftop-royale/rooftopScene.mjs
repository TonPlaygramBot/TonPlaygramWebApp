import * as T from 'three';
import {roofAt} from './rooftopCore.mjs';
import {runnerPose,RUNNER_SCALE} from './rooftopRunnerPose.mjs';
import {buildTiranaBackdrop,TIRANA_MAP_URL} from './rooftopTiranaMap.mjs';
import {loadRooftopTuri,disposeRooftopVisual} from './rooftopOriginalTuri.mjs';

const wx=x=>-x; // Chase camera faces +Z; this maps positive steer to screen-right.
const M=(color,roughness=.76,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const flat=color=>new T.MeshBasicMaterial({color});
const fill=(rows,geo,material)=>{
  const batch=new T.InstancedMesh(geo,material,rows.length);
  const o=new T.Object3D();
  rows.forEach(([x,y,z,sx,sy,sz,ry=0],i)=>{
    o.position.set(wx(x),y,z);o.scale.set(sx,sy,sz);o.rotation.y=ry;o.updateMatrix();batch.setMatrixAt(i,o.matrix);
  });
  batch.computeBoundingSphere();
  return batch;
};
function mesh(parent,geometry,material,[x,y,z],scale){
  const a=new T.Mesh(geometry,material);a.position.set(x,y,z);
  if(scale)a.scale.set(...scale);parent.add(a);return a;
}
function athlete(parent,kit,box,sphere,taper){
  const group=new T.Group();parent.add(group);
  const textile=M('#263245',.9),shadow=M('#172132',.86),skin=M('#c69f81',.83);
  const pale=M('#cfebe5',.64),seam=M('#5d7d8d',.76);
  const torso=new T.Group();group.add(torso);
  mesh(torso,taper,kit,[0,.34,0],[.74,.52,.43]);
  mesh(torso,sphere,kit,[0,.55,.007],[.69,.30,.42]);
  mesh(torso,box,textile,[0,.20,-.215],[.36,.21,.023]);
  mesh(torso,box,pale,[0,.23,-.232],[.29,.035,.018]); // reflective sprint bib
  mesh(torso,taper,skin,[0,.67,.025],[.18,.17,.17]);
  mesh(torso,sphere,skin,[0,.845,.054],[.365,.43,.40]);
  mesh(torso,sphere,shadow,[0,.941,.027],[.376,.25,.401]);
  mesh(torso,box,seam,[0,.892,-.167],[.31,.081,.017]);
  const hips=mesh(group,sphere,textile,[0,.88,.005],[.60,.34,.40]);
  const arms=[],legs=[];
  for(const sign of [-1,1]){
    const shoulder=new T.Group();shoulder.position.set(sign*.34,.50,.018);torso.add(shoulder);
    mesh(shoulder,taper,kit,[0,-.11,0],[.237,.27,.25]);
    const elbow=new T.Group();elbow.position.y=-.262;shoulder.add(elbow);
    mesh(elbow,taper,skin,[0,-.11,.035],[.15,.24,.168]);
    mesh(elbow,sphere,skin,[0,-.238,.048],[.155,.164,.151]);
    arms.push({shoulder,elbow});
    const hip=new T.Group();hip.position.set(sign*.162,.86,.02);group.add(hip);
    mesh(hip,taper,textile,[0,-.203,.009],[.28,.45,.303]);
    const knee=new T.Group();knee.position.y=-RUNNER_SCALE.femur;hip.add(knee);
    mesh(knee,taper,textile,[0,-.166,.014],[.213,.43,.23]);
    const shoe=new T.Group();shoe.position.y=-RUNNER_SCALE.tibia;knee.add(shoe);
    mesh(shoe,sphere,shadow,[0,-.027,.078],[.214,.14,.326]);
    mesh(shoe,box,pale,[0,-.083,.071],[.198,.034,.29]);
    legs.push({hip,knee,shoe});
  }
  return {group,torso,hips,arms,legs,lastGrounded:true,reset:-1,compression:0};
}
function poseActor(a,r,dt,running,course){
  if(a.reset!==r.reset){a.compression=0;a.reset=r.reset;}
  else if(running&&r.grounded&&!a.lastGrounded)a.compression=.145;
  else a.compression=Math.max(0,a.compression-dt*.56);
  a.lastGrounded=r.grounded;
  const edge=r.roof+1<course.roofs.length?course.roofs[r.roof].end-r.z:Infinity;
  const p=runnerPose(r,{running,edge,landingCompression:a.compression});
  a.group.position.set(wx(r.x),r.y,r.z);
  a.group.rotation.y=p.turn;
  a.torso.position.y=p.hipY;a.torso.rotation.set(p.lean,0,p.roll);
  a.hips.position.y=p.hipY;
  for(let i=0;i<2;i++){
    const l=a.legs[i],pose=p.legs[i];
    l.hip.position.y=p.hipY;l.hip.rotation.x=pose.thigh;l.knee.rotation.x=pose.knee;
    l.shoe.rotation.x=pose.pitch-pose.thigh-pose.knee;
    a.arms[i].shoulder.rotation.x=p.arms[i].shoulder;
    a.arms[i].elbow.rotation.x=p.arms[i].elbow;
  }
}
export function makeRooftopScene(host,course,hasRival){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.20;
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-hidden','true');
  host.replaceChildren(renderer.domElement);
  const scene=new T.Scene();
  scene.background=new T.Color('#acb4cd');scene.fog=new T.FogExp2('#aeb7ce',.0047);
  const camera=new T.PerspectiveCamera(62,1,.1,310);
  scene.add(new T.HemisphereLight('#d8d8ef','#3c395e',2.05));
  const sun=new T.DirectionalLight('#ffd4a4',2.35);sun.position.set(-22,30,42);scene.add(sun);
  const box=new T.BoxGeometry(1,1,1),sph=new T.SphereGeometry(.5,12,8);
  const torus=new T.TorusGeometry(1,.043,6,24),taper=new T.CylinderGeometry(.43,.50,1,8,1);
  const rows={wall:[],roof:[],panel:[],stripe:[],edge:[],gate:[],launch:[],win:[],winWarm:[]};
  for(const [i,roof] of course.roofs.entries()){
    const {x,start,end,width,y,gate}=roof,mid=(start+end)/2,len=end-start;
    rows.wall.push([x,y-8.3,mid,width,16.3,len]);
    rows.roof.push([x,y-.10,mid,width,.20,len]);
    rows.panel.push([x,y+.008,mid,width*.52,.013,len*.98]);
    for(const sign of [-1,1]){
      rows.edge.push([x+sign*(width/2-.09),y+.045,mid,.12,.10,len]);
      rows.stripe.push([x+sign*width*.27,y+.018,mid,.045,.017,len*.88]);
      for(let z=start+1.25;z<end-1;z+=2){
        for(let level=0;level<4;level++){
          const r=[x+sign*(width/2+.006),y-2.05-level*3.3,z,.016,1.1,.98];
          ((level+Math.round(z)+i)%4===0?rows.winWarm:rows.win).push(r);
        }
      }
    }
    for(let col=x-width/2+1;col<x+width/2-.7;col+=1.7){
      for(let level=0;level<4;level++){
        const r=[col,y-2.05-level*3.3,start-.02,.92,1.1,.024];
        ((level+Math.round(col)+i)%5===0?rows.winWarm:rows.win).push(r);
      }
    }
    for(let z=start+2;z<end-1.0;z+=3.3)rows.stripe.push([x,y+.024,z,.15,.02,.86]);
    if(i<course.roofs.length-1){
      for(let col=x-width/2+.4;col<x+width/2-.3;col+=.55){
        rows.launch.push([col,y+.035,end-.48,.25,.02,.45,.4]);
      }
    }
    if(gate){
      const gateZ=gate==='finish'?end-4:start+3;
      for(const side of [-1,1]){
        rows.gate.push([x+side*(width/2-.68),y+.95,gateZ,.17,1.9,.22]);
        const halo=mesh(scene,torus,flat(gate==='finish'?'#ffd690':'#76dfdd'),[wx(x+side*(width/2-.68)),y+2.18,gateZ],[.25,.25,.25]);halo.rotation.y=.55*side;
      }
      rows.gate.push([x,y+.034,gateZ,width-.6,.02,.31]);
    }
  }
  const colors={wall:'#63748f',roof:'#30435c',panel:'#41657b',stripe:'#8bcacd',edge:'#173a4b',gate:'#a4e6df',launch:'#e7bf78',win:'#7994ac',winWarm:'#ffd291'};
  for(const [name,items] of Object.entries(rows)){
    scene.add(fill(items,box,name==='winWarm'?flat(colors[name]):M(colors[name])));
  }
  const owner=new AbortController();
  let turi;
  const map=fetch(TIRANA_MAP_URL,{signal:owner.signal})
    .then(response=>{if(!response.ok)throw Error('The Tirana map did not load.');return response.json();})
    .then(world=>buildTiranaBackdrop(world));
  const avatar=loadRooftopTuri(renderer,owner.signal);
  const assetsReady=Promise.allSettled([map,avatar]).then(([backdrop,player])=>{
    if(owner.signal.aborted||backdrop.status!=='fulfilled'||player.status!=='fulfilled'){
      if(backdrop.status==='fulfilled')disposeRooftopVisual(backdrop.value);
      if(player.status==='fulfilled')player.value.dispose();
      if(owner.signal.aborted)throw new DOMException('Rooftop scene closed','AbortError');
      throw Error(backdrop.status!=='fulfilled'?'The Tirana map could not open.':'The original Turi model could not open.');
    }
    turi=player.value;scene.add(backdrop.value,turi.model);
    return {...backdrop.value.userData.mapEvidence,turi:turi.model.userData.assetEvidence};
  });
  const rival=hasRival?athlete(scene,M('#e99e55',.84,.02),box,sph,taper):null;
  const shadowMat=new T.MeshBasicMaterial({color:'#141d2c',transparent:true,opacity:.41,depthWrite:false});
  const shadow=mesh(scene,new T.CircleGeometry(.7,18),shadowMat,[0,.024,0],[1,1.25,1]);shadow.rotation.x=-Math.PI/2;
  let lastReset=-1,lastW=0,lastH=0,lastDpr=0;
  const context=renderer.getContext();
  function resize(){
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    const ratio=Math.min(globalThis.devicePixelRatio||1,1.18);
    if(w===lastW&&h===lastH&&ratio===lastDpr)return;
    lastW=w;lastH=h;lastDpr=ratio;
    renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);camera.aspect=w/h;
    camera.fov=w>h?51:63;camera.updateProjectionMatrix();
  }
  const look=new T.Vector3(),target=new T.Vector3();
  function draw(state,dt){
    if(context.isContextLost())return;
    resize();
    const p=state.player;
    if(lastReset!==p.reset){
      camera.position.set(wx(p.x)+.62,p.y+3.45,p.z-7.20);
      lastReset=p.reset;
    }
    target.set(wx(p.x)+.62,p.y+3.45,p.z-7.20);
    camera.position.lerp(target,1-Math.exp(-dt*8));
    look.set(wx(p.x)*.84,p.y+1.08,p.z+6.2);
    camera.lookAt(look);turi?.update(p,dt,state.status==='running');
    if(rival)poseActor(rival,state.rival,dt,state.status==='running'&&state.rival.finishedAt===null,course);
    const floor=roofAt(course,p.x,p.z);shadow.visible=!!floor;
    if(floor){shadow.position.set(wx(p.x),floor.y+.026,p.z);shadowMat.opacity=Math.max(.09,.38-(p.y-floor.y)*.14);}
    renderer.render(scene,camera);
  }
  function dispose(){
    owner.abort();turi?.dispose();disposeRooftopVisual(scene);
    renderer.dispose();renderer.domElement.remove();
  }

  return {draw,dispose,assetsReady,canvas:renderer.domElement};
}
