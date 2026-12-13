import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AID_POST, aidPostDistance } from './aidPost.mjs';
import type { loadCrowd } from './cast';

type Factory = Awaited<ReturnType<typeof loadCrowd>>['createPerson'];
type Point = {x:number; z:number};
type XYZ = [number, number, number];
const { PI, sin, cos } = Math;
const red = 0xc22638, trim = 0x8c1a30, white = 0xfff6e7, steel = 0x9bacae;
const teal = 0x226d70, ink = 0x273945, rubber = 0x182631;

// +Z is the public entrance. Leave the mapped pavement in front clear.
// All the rigid tent pieces share a single draw, including the supplies.
function canopy() {
  const pieces:T.BufferGeometry[] = [];
  function add(g:T.BufferGeometry, colour:number) {
    const part = g.index ? g.toNonIndexed() : g;
    if (part !== g) g.dispose();
    part.deleteAttribute('uv');
    const c = new T.Color(colour), count = part.attributes.position.count;
    const rgb = new T.BufferAttribute(new Float32Array(count*3),3);
    for (let i=0;i<count;i++) rgb.setXYZ(i,c.r,c.g,c.b);
    part.setAttribute('color',rgb);
    pieces.push(part);
  }
  function box(colour:number, [x,y,z]:XYZ, [w,h,d]:XYZ, round=0) {
    const part = round ? new RoundedBoxGeometry(w,h,d,1,round) : new T.BoxGeometry(w,h,d);
    add(part.translate(x,y,z),colour);
  }
  const up = new T.Vector3(0,1,0), axis = new T.Vector3(), rot = new T.Quaternion();
  function bar(a:XYZ,b:XYZ,r=.024,colour=steel) {
    axis.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const g = new T.CylinderGeometry(r,r,axis.length(),8);
    g.applyQuaternion(rot.setFromUnitVectors(up,axis.normalize()));
    add(g.translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),colour);
  }
  function cloth(colour:number, uCount:number, vCount:number, sample:(u:number,v:number)=>XYZ) {
    const panel = new T.PlaneGeometry(1,1,uCount,vCount);
    const { position, uv } = panel.attributes;
    for (let i=0;i<position.count;i++) position.setXYZ(i,...sample(uv.getX(i),uv.getY(i)));
    panel.computeVertexNormals();
    add(panel,colour);
  }

  // Four stretched fabric faces, contrasting bindings and telescopic legs.
  const eaves:XYZ[] = [[-2.8,2.87,-.14],[2.8,2.87,-.14],[2.8,2.87,-4.14],[-2.8,2.87,-4.14]];
  const apex:XYZ = [0,3.99,-2.14];
  eaves.forEach(([x,y,z], i)=>{
    const [x1,,z1] = eaves[(i+1)%4];
    cloth(white,16,6,(u,v)=>[
      (x+u*(x1-x))*(1-v), y + (apex[1]-y)*v - .085*sin(PI*u)*sin(PI*v),
      (z+u*(z1-z))*(1-v)+v*apex[2]
    ]);
    bar([x,y,z],apex,.032,red);
    bar([x,y,z],[x1,y,z1],.038,trim);
    const w = Math.abs(x-x1), d = Math.abs(z-z1);
    box(red,[(x+x1)/2,2.54,(z+z1)/2],[w||.04,.62,d||.04]);
    box(trim,[(x+x1)/2,2.219,(z+z1)/2],[w||.06,.034,d||.06]);
    const foot = x*.95, end = z< -2 ? -4 : -.28;
    bar([foot,.04,end],[foot,2.81,end],.044);
    bar([foot,1.87,end],[foot*.78,2.57,end]);
    bar([foot,1.87,end],[foot,2.57,end< -2?-3.4:-.88]);
    box(rubber,[foot,.044,end],[.28,.08,.28]);
    for (const h of [.2,1.05,1.89,2.18]) box(ink,[foot,h,end],[.107,.093,.107]);
  });
  bar([-2.63,2.47,-2.15],[2.63,2.47,-2.15],.028);
  box(white,[0,2.41,-2.15],[1.89,.07,.19]);
  // Soft rear windbreak and tied, gathered side curtains.
  cloth(0xe8e4d6,42,3,(u,v)=>[(u-.5)*5.28,.05+2.29*v,-4+.036*sin(u*52)]);
  box(teal,[0,.34,-3.95],[5.25,.54,.025]);
  for (const side of [-1,1]) {
    cloth(white,24,14,(u,v)=>[
      side*(2.57+.044*sin(12*PI*u)), .035+v*2.36,
      -3.97+u*(.53+1.32*(2*v-1)**2)
    ]);
    box(red,[side*2.57,1.17,-3.73],[.155,.132,.66]);
  }
  // Grippy mat, edge tapes, equipment shadows.
  box(0x455961,[0,-.028,-2.09],[5.43,.066,4.01]);
  for (const side of [-1,1]) box(0xe8bc67,[side*1.08,.01,-.85],[.041,.008,1.46]);
  for (const x of [-1.93,1.98]) box(ink,[x,.012,-2.15],[1.02,.01,2.27]);

  // Canvas field cot with folding X frame, folded blanket and pillow.
  for (const x of [-2.26,-1.58]) {
    bar([x,.57,-.91],[x,.57,-3.27],.035);
    bar([x,.04,-1.11],[x,.55,-2.92],.029);
    bar([x,.04,-2.99],[x,.55,-1.24],.029);
  }
  box(teal,[-1.92,.585,-2.08],[.77,.135,2.18],.054);
  box(white,[-1.92,.705,-2.78],[.62,.136,.41],.066);
  box(0x86bcbc,[-1.92,.66,-1.53],[.8,.105,.96],.049);
  for (const z of [-1.61,-1.7]) box(white,[-1.92,.716,z],[.75,.01,.035]);
  // Equipment trolley, drinks, dressings, hard case and stackable coolers.
  for (const y of [.25,.93]) box(white,[1.98,y,-2.15],[.88,.064,2.09],.028);
  for (const x of [1.61,2.35]) for (const z of [-1.19,-3.11]) {
    bar([x,.07,z],[x,1.04,z],.031);
    add(new T.CylinderGeometry(.071,.071,.06,10).rotateZ(PI/2).translate(x,.09,z),rubber);
  }
  for (const z of [-1.6,-2.65]) {
    box(teal,[1.98,.47,z],[.675,.374,.75],.05);
    box(0xe2e7d9,[1.98,.695,z],[.707,.082,.79],.021);
    box(steel,[1.635,.514,z],[.025,.059,.27]);
  }
  for (let i=0;i<5;i++) {
    const x = 1.87+(i%2)*.215, z = -2.38 - .198*Math.floor(i/2);
    bar([x,.959,z],[x,1.224,z],.071,0x7cbad2);
    bar([x,1.034,z],[x,1.108,z],.073,white);
    bar([x,1.224,z],[x,1.283,z],.034,teal);
  }
  for (let i=0;i<3;i++) box(white,[1.87,1+i*.075,-1.95],[.41,.074,.29],.035);
  for (const [x,y,z] of [[1.97,.967,-1.441],[-.6,.014,-3.32]]) {
    box(red,[x,y+.204,z],[.65,.403,.326],.049);
    box(ink,[x,y+.433,z],[.23,.062,.075],.02);
    for (const side of [-1,1]) box(trim,[x+side*.205,y+.205,z],[.045,.419,.348]);
    // White pulse motif on every kit. No protected relief organisation emblem.
    const pulse = [[-.164,.2],[-.08,.2],[-.035,.274],[.026,.128],[.075,.2],[.164,.2]];
    for(let i=1;i<pulse.length;i++) bar([x+pulse[i-1][0],y+pulse[i-1][1],z+.171],
      [x+pulse[i][0],y+pulse[i][1],z+.171],.014,white);
  }
  const geometry = mergeGeometries(pieces)!;
  for (const part of pieces) part.dispose();
  const tent = new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  tent.name='Rinia · medical canopy and supplies';
  return tent;
}

function signage() {
  const canvas = document.createElement('canvas');
  canvas.width=1024;
  canvas.height=128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle='#be2037';
  ctx.fillRect(0,0,1024,128);
  ctx.fillStyle='#fff7eb';
  ctx.font='900 94px sans-serif';
  ctx.textAlign='center';
  ctx.fillText('NDIHMA E PARË',512,97,729);
  ctx.strokeStyle=ctx.fillStyle;
  ctx.lineCap='round';
  ctx.lineJoin='round';
  ctx.lineWidth=6;
  for (const x of [74,950]) {
    ctx.beginPath();
    ctx.moveTo(x,108);
    ctx.bezierCurveTo(x-99,37,x-28,1,x,39);
    ctx.bezierCurveTo(x+28,1,x+99,37,x,108);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x-56,63);
    for (const [dx,y] of [[-17,63],[-10,52],[0,78],[10,47],[18,63],[56,63]]) ctx.lineTo(x+dx,y);
    ctx.stroke();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const signs = [new T.PlaneGeometry(5.573,.609).translate(0,2.54,-.112),
    new T.PlaneGeometry(3.21,.424).translate(0,1.77,-3.94)];
  for (const side of [-1,1]) signs.push(
    new T.PlaneGeometry(3.94,.579).rotateY(side*PI/2).translate(side*2.828,2.54,-2.14));
  const plates = new T.Mesh(mergeGeometries(signs)!,new T.MeshBasicMaterial({map,toneMapped:false}));
  for (const sign of signs) sign.dispose();
  plates.name='Rinia · Ndihma e parë';
  return plates;
}

// Like ambientCity, this layer lives in city space. Only the shared cast
// owns the two rigs, their animation mixers, and the optional volunteer skin.
export function createAidPost(createPerson:Factory) {
  const group = new T.Group();
  group.name=AID_POST.name;
  group.position.set(AID_POST.x,AID_POST.y,AID_POST.z);
  group.rotation.y=AID_POST.yaw;
  group.visible=false;
  let tent:ReturnType<typeof canopy> | undefined;
  let signs:ReturnType<typeof signage> | undefined;
  let greeter:ReturnType<Factory> | undefined, assistant:ReturnType<Factory> | undefined;
  let disposed=false, last=-1, active=false;
  const status={aiding:0};
  function update(viewer:Point,time:number,calm:boolean,treating=false) {
    if (disposed) return;
    const distance=aidPostDistance(viewer);
    group.visible=distance<172;
    if (!group.visible) return;
    if (!tent) {
      tent=canopy();
      signs=signage();
      group.add(tent,signs);
    }
    if (distance>56) {
      if (greeter && assistant) greeter.group.visible=assistant.group.visible=false;
      last=-1;
      return;
    }
    if (!greeter || !assistant) {
      greeter=createPerson('marcher',1);
      greeter.outfit?.assign(1,true);
      assistant=createPerson('marcher',9);
      assistant.group.position.set(1.06,.01,-2.07);
      assistant.group.rotation.y=-PI/2;
      group.add(greeter.group,assistant.group);
    }
    greeter.group.visible=assistant.group.visible=true;
    if (last>=0 && time>=last && time-last<(distance>20 ? .2 : 1/24) && treating===active) return;
    last=time;
    active=treating;
    const dx=viewer.x-AID_POST.x, dz=viewer.z-AID_POST.z;
    const lateral=dx*cos(AID_POST.yaw)-dz*sin(AID_POST.yaw);
    const span=dx*sin(AID_POST.yaw)+dz*cos(AID_POST.yaw);
    const reach=treating ? 1 : calm ? 0 : .14+.08*sin(time*2);
    greeter.group.position.set(0,.01,-.73+.46*reach);
    greeter.group.rotation.y=PI+T.MathUtils.clamp(Math.atan2(lateral,span+.73),-.85,.85);
    status.aiding=reach;
    const helper=greeter.outfit?.volunteer;
    if (helper) helper.pose(status,time,0,0,0,calm);
    else greeter.animate(time,0,0,-1,0,true,reach);
    assistant.animate(time,0,0,-1,0,true,calm ? .56 : .59+.25*sin(time*2.4));
  }
  function dispose() {
    if (disposed) return;
    disposed=true;
    group.removeFromParent();
    greeter?.outfit?.clear();
    group.clear();
    tent?.geometry.dispose();
    tent?.material.dispose();
    signs?.geometry.dispose();
    signs?.material.map?.dispose();
    signs?.material.dispose();
    greeter=assistant=undefined;
    tent=signs=undefined;
  }
  return {group,update,dispose};
}
