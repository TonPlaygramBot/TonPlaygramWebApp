import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createStreetVehicle } from './streetVehicles';

const blue=0x1051a3, light=0xf5f8fe, dark=0x141e2b, metal=0x758694, red=0xf3323d;
const half=Math.PI/2;

// One draw for the roof pod, one for the camcorder. Hard fittings and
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

export function broadcastCamera() {
  const {add,box,finish}=fittings();
  box(dark,0,0,0,.132,.133,.239);
  box(0x333947,0,.02,.09,.149,.082,.098);
  box(blue,0,.023,.089,.151,.04,.09);
  box(dark,.076,-.068,-.025,.058,.134,.052);
  box(0x141516,0,.104,0,.026,.021,.143);
  for (const s of [-1,1]) box(dark,0,.082,s*.061,.022,.04,.018);
  // Rubber focus rings, matte box and coated front optic.
  for (const [z,r,d,c] of [[-.138,.059,.055,metal],[-.17,.064,.047,dark],
      [-.191,.064,.005,red],[-.204,.064,.019,dark],[-.217,.049,.01,0x235586],
      [-.222,.03,.003,0x143850],[-.224,.014,.003,0x458fc1]]) {
    add(c,new T.CylinderGeometry(r,r,d,20).rotateX(half),0,0,z);
  }
  box(dark,0,.057,-.224,.156,.013,.06);
  box(dark,0,-.062,-.224,.156,.013,.06);
  for(const sign of [-1,1]) box(dark,sign*.073,0,-.224,.011,.122,.06);
  box(dark,-.07,.046,.091,.075,.047,.052);
  box(0x336099,-.084,.046,.118,.039,.025,.004);
  box(dark,.041,.089,-.069,.023,.051,.029);
  add(0x394552,new T.CylinderGeometry(.021,.021,.182,9).rotateX(half),.042,.112,-.115);
  const camera=finish();
  camera.name='Turi Press · camera';
  return camera;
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

// A single high-contrast patch for both vest faces and the van livery.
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
