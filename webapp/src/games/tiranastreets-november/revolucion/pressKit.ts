import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createStreetVehicle } from './streetVehicles';

const blue=0x1051a3, light=0xf5f8fe, dark=0x141e2b, metal=0x758694, red=0xf3323d;
const half=Math.PI/2;

// One draw for the roof pod, one for the phone. Hard fittings and
// lettering never touch the shared street vehicle's cached geometry.
function fittings() {
  const pieces:T.BufferGeometry[]=[];
  function add(colour:number, g:T.BufferGeometry, x:number,y:number,z:number) {
    const piece=g.index ? g.toNonIndexed() : g;
    if (g!==piece) g.dispose();
    piece.deleteAttribute('uv');
    piece.translate(x,y,z);
    const rgb=new T.Color(colour), pixels=new Float32Array(piece.getAttribute('position').count*3);
    for(let j=0;j<pixels.length;j+=3) rgb.toArray(pixels,j);
    piece.setAttribute('color',new T.BufferAttribute(pixels,3));
    pieces.push(piece);
  }
  const box=(colour:number,x:number,y:number,z:number,w:number,h:number,d:number) =>
    add(colour,new T.BoxGeometry(w,h,d),x,y,z);
  function finish() {
    const g=mergeGeometries(pieces);
    pieces.forEach(p=>p.dispose());
    return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.18,side:T.DoubleSide}));
  }
  return {add,box,finish};
}

// Draw our own case in landscape orientation, keeping the emblem upright
// between the hands. Reuse the same texture for every frame of recording.
function phoneSurface(screen:boolean) {
  const canvas=document.createElement('canvas');
  canvas.width=1024;canvas.height=496;
  const c=canvas.getContext('2d')!;
  const fill=c.createLinearGradient(0,0,1024,496);
  fill.addColorStop(0,screen?'#385268':'#49515b');
  fill.addColorStop(1,screen?'#0d1927':'#1d2126');
  c.fillStyle=fill;
  c.beginPath();
  if(c.roundRect)c.roundRect(0,0,1024,496,33);
  else c.rect(0,0,1024,496);
  c.fill();
  c.textAlign='center';
  if(screen){
    c.strokeStyle='#a6c0c9';c.lineWidth=1;
    for(let i=1;i<3;i++){
      c.beginPath();c.moveTo(i*340,0);c.lineTo(i*340,496);
      c.moveTo(0,i*165);c.lineTo(1024,i*165);c.stroke();
    }
    c.strokeStyle='white';c.lineWidth=5;
    c.beginPath();c.arc(939,248,44,0,2*Math.PI);c.stroke();
    c.strokeRect(469,210,86,76);
    c.fillStyle='black';c.beginPath();c.arc(29,248,13,0,2*Math.PI);c.fill();
    c.font='bold 24px sans-serif';c.fillStyle='white';c.fillText('UHD   60',252,53);
  } else {
    const gold='#ffd06a';
    c.translate(512,240);c.save();c.scale(.89,.96);
    c.lineJoin='round';c.lineWidth=10;
    c.strokeStyle=gold;c.fillStyle='#b0151f';
    c.beginPath();c.moveTo(-161,-146);c.lineTo(0,-184);c.lineTo(161,-146);
    c.bezierCurveTo(168,34,143,133,0,194);
    c.bezierCurveTo(-143,133,-168,34,-161,-146);
    c.closePath();c.fill();c.stroke();
    c.font='900 88px sans-serif';c.fillStyle=gold;c.fillText('UÇK',0,-65,229);
    for(const side of [-1,1]){
      c.save();c.scale(side,1);c.fillStyle='#0b0c0f';
      // The curved necks, beaks, stepped wing feathers and split tail are
      // mirrored around the shield's centre line.
      c.beginPath();c.moveTo(-2,4);c.lineTo(17,-32);c.lineTo(9,-46);
      c.lineTo(39,-42);c.quadraticCurveTo(69,-52,65,-24);c.lineTo(55,-30);
      c.lineTo(37,-22);c.lineTo(27,5);
      c.quadraticCurveTo(83,2,122,-45);
      for(let i=0;i<5;i++){
        c.quadraticCurveTo(127-i*6,-10+i*20,62-i*4,20+i*13);
        if(i<4)c.lineTo(117-i*6,-12+i*24);
      }
      c.lineTo(24,59);c.lineTo(13,84);c.lineTo(47,112);c.lineTo(25,122);
      c.lineTo(16,105);c.lineTo(0,148);c.lineTo(-3,85);
      c.closePath();c.fill();
      c.fillStyle=gold;c.beginPath();c.arc(36,-35,3.6,0,2*Math.PI);c.fill();
      c.restore();
    }
    c.restore();c.translate(235,0);c.rotate(-half);c.fillStyle='#bec3c8';
    c.font='bold 31px sans-serif';c.fillText('SAMSUNG',0,10);
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const face=new T.Mesh(new T.PlaneGeometry(.163,.079),new T.MeshBasicMaterial({map,alphaTest:.4}));
  face.name=screen?'Viewfinder':'UÇK · eagle';
  face.rotation.y=screen?0:Math.PI;
  face.position.z=screen?.0047:-.0047;
  return face;
}

export function pressPhone() {
  const {add,box,finish}=fittings();
  add(0x929399,new RoundedBoxGeometry(.166,.082,.009,3,.0043),0,0,0);
  box(dark,.012,.041,0,.022,.0016,.0035);
  box(dark,-.013,.041,0,.012,.0016,.0035);
  for(const [x,y,r] of [[.069,.027,.0094],[.048,.027,.0094],[.027,.027,.0094],
    [.068,.008,.0061],[.048,.008,.0061]]) {
    for(const [depth,size,col] of [[.0053,1,metal],[.0062,.94,0x0d1116],
      [.0068,.68,0x27405d],[.0072,.47,0x070b16],[.0076,.22,0x294b80]]) {
      add(col,new T.CylinderGeometry(r*size,r*size,.001,18).rotateX(half),x,y,-depth);
    }
    add(0xb2e6ff,new T.CircleGeometry(.0009,7),x+.002,y+.002,-.008);
  }
  add(0xffe4bc,new T.CircleGeometry(.0026,12),.032,.015,-.005);
  const body=finish();
  body.name='Samsung Galaxy S25 Ultra';
  const screen=phoneSurface(true),back=phoneSurface(false);
  body.add(screen,back);
  return {body,dispose(){
    body.geometry.dispose();body.material.dispose();
    for(const surface of [screen,back]){
      surface.geometry.dispose();surface.material.map!.dispose();surface.material.dispose();
    }
  }};
}

function roof() {
  const {add,box,finish}=fittings();
  for(const side of [-1,1]){
    box(dark,side*.62,1.966,.52,.047,.082,2.67);
    box(metal,0,2,side*.95+.45,1.38,.044,.094);
  }
  box(blue,0,2.058,.48,1.23,.11,2.19);
  box(light,0,2.16,1.12,1.12,.139,.76);
  for(let i=0;i<6;i++)box(metal,0,2.23,.856+i*.096,.84,.017,.042);
  add(metal,new T.CylinderGeometry(.14,.2,.37,16),0,2.29,.018);
  // A lipped parabolic surface above the van. The feed and supporting
  // struts follow the same rigid transform and can't drift with the van.
  const bowl=new T.LatheGeometry(Array.from({length:8},(_,i)=>{
    const x=i*.079;
    return new T.Vector2(x,.53*x*x);
  }),30);
  add(light,bowl.rotateX(-.72),0,2.509,0);
  add(blue,new T.TorusGeometry(.553,.022,6,32).rotateX(half-.72),0,2.632,-.107);
  for(const side of [-1,1]){
    const a=new T.Vector3(side*.51,2.62,-.106), b=new T.Vector3(0,2.898,-.342);
    const direction=b.clone().sub(a);
    const rod=new T.CylinderGeometry(.012,.012,direction.length(),6);
    rod.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize()));
    a.lerp(b,.5);
    add(metal,rod,a.x,a.y,a.z);
  }
  add(dark,new T.CylinderGeometry(.063,.049,.121,12).rotateX(-.72),0,2.898,-.342);
  for(const side of [-1,1]){
    box(blue,.95*side,.762,.012,.014,.193,3.61);
    box(red,.952*side,.64,.015,.013,.036,3.25);
  }
  return finish();
}

// A single high-contrast patch for the van livery.
export function pressBadge() {
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=164;
  const c=canvas.getContext('2d')!;
  c.fillStyle='#124993';c.fillRect(0,0,512,164);
  c.fillStyle='white';c.fillRect(0,0,512,6);
  c.font='900 138px sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.fillText('PRESS',256,90,480);
  c.fillStyle='#ff4649';c.fillRect(0,154,512,10);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const badge=new T.Mesh(new T.PlaneGeometry(.296,.096),new T.MeshBasicMaterial({map}));
  badge.name='PRESS';
  return badge;
}

export function pressVan(badge:T.Mesh, shadow:T.Mesh) {
  const vehicle=createStreetVehicle('van');
  const group=vehicle.group;
  group.name='Tirana 27 · PRESS';
  const roofUnit=roof();
  const shade=shadow.clone();
  shade.scale.set(.999,1,2.61);
  shade.position.y=.018;
  group.add(roofUnit,shade);
  for(const sign of [-1,1]){
    const label=badge.clone();
    label.position.set(sign*.923,1.461,1.135);
    label.rotation.y=sign*half;
    label.scale.setScalar(6.72);
    group.add(label);
  }
  const rear=badge.clone();
  rear.scale.setScalar(4.25);
  rear.position.set(0,1.45,2.395);
  group.add(rear);
  return {group,dispose(){
    roofUnit.geometry.dispose();roofUnit.material.dispose();
    vehicle.dispose();
  }};
}
