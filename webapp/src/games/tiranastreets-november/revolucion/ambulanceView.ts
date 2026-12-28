import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { createAmbulance } from './ambulance.mjs';
import type { loadCrowd } from './cast';
import { Batch } from './streetCoachwork';
import { humanoidBoneGroups, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { createStreetVehicle } from './streetVehicles';

type Ride = ReturnType<typeof createAmbulance>;
type Factory = Awaited<ReturnType<typeof loadCrowd>>['createPerson'];
const white=0xf2f6f2, scarlet=0xdc2528, navy=0x15324c, steel=0x94a6a9, orange=0xff911c;
const { PI, sin, cos } = Math;

// A compact rear-loading conversion of the local street van. The open bay
// is deep enough for the whole cot, with a flush deck above the wheel wells.
function bay() {
  const b=new Batch();
  b.box(white,0,2.37,1.38,2,.13,2.9,.046);
  b.box(white,0,1.53,.04,1.99,1.69,.136,.053);
  b.box(navy,0,1.29,.117,1.62,1.32,.065);
  b.box(steel,0,.55,1.45,1.31,.092,2.84);
  b.box(steel,0,.55,2.443,1.88,.092,.86);
  b.box(navy,0,.4,2.59,1.89,.258,.634,.034);
  b.box(steel,0,.335,2.92,1.31,.06,.208);
  b.box(navy,0,2.44,.27,1.68,.054,.309,.02);
  for (const s of [-1,1]) {
    b.box(white,.953*s,1.54,1.41,.11,1.65,2.82,.029);
    b.box(white,.928*s,.59,2.409,.115,.45,.787);
    b.box(0xc4cbcb,.884*s,1.456,1.446,.053,1.73,2.76);
    b.box(steel,.724*s,.675,1.56,.222,.179,.96,.036);
    b.box(white,.487*s,2.28,1.53,.078,.052,1.92,.012);
    b.box(navy,.887*s,1.314,2.812,.179,1.426,.069,.022);
    b.box(orange,.892*s,1.13,2.855,.122,.165,.017);
    b.box(white,.889*s,1.314,2.851,.114,.114,.024);
    b.box(scarlet,1.012*s,1.03,1.396,.028,.252,2.754);
    b.box(orange,1.012*s,.846,1.396,.029,.059,2.754);
    b.box(scarlet,.942*s,.791,-.593,.027,.159,.946);
    b.box(navy,.934*s,2.223,2.114,.132,.051,.82);
    b.box(steel,.212*s,.61,1.464,.049,.048,2.78);
    // Reflective checkerboard along the raised roof.
    for(let i=0;i<13;i++) b.box(scarlet,1.012*s,2.26-(i%2)*.161,.18+i*.2,.024,.162,.199);
  }
  // Supply lockers and a display in the cabin, opposite the attendant.
  b.box(navy,.728,1.441,1.44,.269,1.26,1.79,.022);
  for (const z of [.85,1.44,2.03]) {
    b.box(white,.59,1.72,z,.045,.595,.56,.013);
    b.box(steel,.56,1.561,z,.022,.027,.19);
    b.box(0x478589,.59,1.097,z,.045,.48,.56,.013);
  }
  b.box(steel,0,1.47,.156,.64,.468,.07,.022);
  b.box(0x113345,0,1.47,.194,.58,.417,.019);
  for(const y of [1.393,1.52]) b.box(0x43d8ac,0,y,.206,.46,.02,.015);
  return b.build();
}

function rearDoor(s:number) {
  const b=new Batch(), x=-.404*s;
  b.box(white,x,1.45,0,.798,1.7,.09,.028);
  b.box(navy,x,1.823,.044,.64,.602,.034,.014);
  b.box(0x41657b,x,1.84,.064,.578,.537,.016);
  b.box(scarlet,x,1.057,.05,.79,.304,.017);
  b.box(orange,x,.841,.049,.789,.067,.016);
  b.box(navy,-.692*s,1.331,.059,.076,.205,.053,.021);
  for (const y of [.82,2.1]) b.box(steel,0,y,.05,.113,.067,.049,.011);
  return b.build();
}

function labels() {
  if (typeof document==='undefined') return;
  const canvas=document.createElement('canvas');
  canvas.width=768; canvas.height=164;
  const ctx=canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle='#f2f6f2';
  ctx.fillRect(0,0,768,164);
  ctx.fillStyle='#b31927';
  ctx.font='900 104px sans-serif';
  ctx.fillText('AMBULANCA',150,116,605);
  ctx.strokeStyle='#124374';
  ctx.lineWidth=12;
  ctx.lineJoin='round';
  ctx.lineCap='round';
  ctx.beginPath();
  for (const [x,y] of [[10,83],[41,83],[57,29],[78,133],[98,60],[110,83],[132,83]]) ctx.lineTo(x,y);
  ctx.stroke();
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const signs=[-1,1].map(side=>new T.PlaneGeometry(2.65,.566).rotateY(side*PI/2).translate(1.011*side,1.625,1.414));
  const mesh=new T.Mesh(mergeGeometries(signs)!, new T.MeshBasicMaterial({map,toneMapped:false}));
  for (const panel of signs) panel.dispose();
  return mesh;
}

function stretcher() {
  const seat=new Batch(), legs=new Batch();
  seat.box(0x2c8588,0,-.087,0,.655,.129,1.951,.055);
  seat.box(white,0,-.032,-.671,.519,.156,.415,.062);
  for (const side of [-1,1]) {
    const x=.286*side;
    seat.box(orange,x,-.159,0,.063,.071,2.067,.029);
    seat.rod(steel,[x,.079,-.54],[x,.079,.54],.019);
    for (const sign of [-1,1]) {
      seat.rod(steel,[x,-.15,.54*sign],[x,.079,.54*sign],.019);
      legs.rod(orange,[x,0,-.63*sign],[x,-.456,.63*sign],.028);
      legs.part(navy,new T.CylinderGeometry(.075,.075,.043,12).rotateZ(PI/2),x,-.485,.63*sign);
      legs.rod(steel,[x,-.4,.58*sign],[x,-.47,.63*sign],.014);
    }
    seat.rod(orange,[x,-.14,.952*side],[-x,-.14,.952*side],.024);
  }
  return {seat:seat.build(),legs:legs.build()};
}

function equipment() {
  const vehicle=createStreetVehicle('ambulance');
  const body=vehicle.group;
  const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.19});
  const shell=new T.Mesh(bay(),finish);
  const label=labels();
  if (label) body.add(label);
  body.add(shell);
  const doors=[-1,1].map(side=>{
    const leaf=new T.Mesh(rearDoor(side),finish);
    leaf.name='Ambulancë · rear leaf';
    leaf.position.set(side*.81,0,2.8);
    body.add(leaf);
    return leaf;
  });
  const beacon=new T.BoxGeometry(.645,.112,.26);
  const lights=[-1,1].map(side=>{
    const lamp=new T.Mesh(beacon,new T.MeshBasicMaterial({toneMapped:false}));
    lamp.position.set(.46*side,2.515,.27);
    body.add(lamp);
    return lamp;
  });
  const kit=stretcher();
  const cot=new T.Mesh(kit.seat,finish), wheels=new T.Mesh(kit.legs,finish);
  cot.name='Ambulancë · barelë';
  wheels.position.y=-.16;
  cot.add(wheels);
  const shade=new T.Mesh(new T.PlaneGeometry(2.1,5.41).rotateX(-PI/2),
    new T.MeshBasicMaterial({color:0x102032,transparent:true,opacity:.32,depthWrite:false}));
  shade.position.set(0,.035,.23);
  body.add(shade);
  function update(a:Ride,time:number,calm:boolean) {
    body.position.set(a.x,0,a.z);
    body.rotation.y=a.yaw;
    vehicle.update((a.z-a.start)*a.direction,a.phase==='collect',0,0,calm);
    const flash=calm ? .48 : .5+.5*sin(13*time);
    for (let i=0;i<2;i++) {
      lights[i].material.color.setRGB(.02,.12+.66*(i?flash:1-flash),1);
      doors[i].rotation.y=(i?1:-1)*a.door*1.59;
    }
    const c=a.cot;
    cot.visible=a.phase==='collect';
    cot.position.set(c.x,c.y,c.z);
    cot.rotation.y=c.yaw;
    wheels.scale.y=Math.max(.05,Math.min(1,(c.y-.16)/.56)*(1-.91*c.fold));
  }
  function dispose() {
    vehicle.dispose();
    shell.geometry.dispose();
    kit.seat.dispose();
    kit.legs.dispose();
    finish.dispose();
    for (const leaf of doors) leaf.geometry.dispose();
    for (const lamp of lights) lamp.material.dispose();
    beacon.dispose();
    label?.geometry.dispose();
    label?.material.map?.dispose();
    label?.material.dispose();
    shade.geometry.dispose();
    shade.material.dispose();
  }
  return {body,cot,update,dispose};
}

// Nothing is built until the first call. One pooled attendant uses the
// shared crowd skeleton and leaves ownership of its mixer with loadCrowd.
export function createAmbulanceView(createPerson?: Factory) {
  const group=new T.Group();
  group.name='Shamikuqet · Ambulanca';
  group.visible=false;
  let parked:ReturnType<typeof equipment> | undefined;
  let worker:ReturnType<Factory> | undefined;
  let disposed=false;
  const care={aiding:0};
  const grip=new T.Vector3();
  let bones:Map<string,T.Bone>|undefined;
  function update(a:Ride|undefined,time:number,calm:boolean) {
    if (disposed) return;
    group.visible=!!a && a.phase!=='idle' && a.age>0;
    if (!a || !group.visible) return;
    if (!parked) {
      parked=equipment();
      group.add(parked.body,parked.cot);
    }
    parked.update(a,time,calm);
    if (worker) worker.group.visible=false;
    const treating=a.phase==='treatment';
    if (!createPerson || (!treating && a.phase!=='collect') || a.door<.35) return;
    if (!worker) {
      worker=createPerson('marcher',7);
      worker.outfit?.assign(7,true);
      group.add(worker.group);
    }
    if (treating) {
      worker.group.visible=true;
      worker.group.position.set(a.x+.73,0,a.z-4.05);
      worker.group.rotation.y=PI/2;
      care.aiding=.94;
      const pose=worker.outfit?.volunteer;
      if (pose) pose.pose(care,time,0,0,0,calm,false,true);
      else worker.animate(time,0,0,-1,0,true,care.aiding);
      return;
    }
    const c=a.cot;
    const step=1-T.MathUtils.smoothstep(Math.abs(c.z-a.z),2.51,3.08);
    care.aiding=.21+.69*(1-T.MathUtils.smoothstep(c.y-.59*step,.26,.71));
    worker.group.visible=true;
    worker.group.position.set(c.x-(.625-.075*step)*cos(c.yaw),.59*step,c.z-a.direction*.18);
    worker.group.rotation.y=c.yaw-PI/2;
    const gait=calm?0:.88*Math.abs(sin(PI*a.age));
    const pose=worker.outfit?.volunteer;
    if (pose) {
      pose.pose(care,time,gait,a.age*9,0,calm,false,true);
      // Attach both wrists to the side rail as the lift lowers and rolls
      // through the doors. Targets share the cot's local coordinate frame.
      bones ??= humanoidBoneGroups(pose.model)[0];
      for (const side of ['left','right'] as const) {
        grip.set(-.32,.126,side==='left' ? -.025 : .385);
        solveHumanoidLimb(pose.model,bones,side,parked.cot.localToWorld(grip));
      }
    } else worker.animate(time,gait,0,-1,0,true,care.aiding);
  }
  return {group, update, dispose() {
    if (disposed) return;
    disposed=true;
    group.removeFromParent();
    worker?.outfit?.clear();
    parked?.dispose();
    group.clear();
    bones=worker=parked=undefined;
  }};
}
