import * as T from 'three';
import {humanoidBones} from '../humanoidRig.mjs';

// Fit cross sections taken from the actual three draft GLBs, over 18mm of
// each hand near the proximal palm. Their authored fingers are open with no
// finger joints: use honest, lowered fabric carry loops, not a fake clenched
// grasp, finger animation, or an interactive role. Coordinates are hand-local
// metres before the guest's normalizer.
const ARBEN=[[.0655,-.0411],[.0583,-.0142],[.039,.0192],[.0265,.0317],[.0215,.0345],[.0145,.0364],[.0079,.0364],[.002,.0348],[-.0034,.0317],[-.007,.0281],[-.0119,.0196],[-.0161,.0041],[-.0161,-.0145],[-.0121,-.0294],[-.0065,-.039],[.0037,-.0493],[.0214,-.0595],[.0387,-.0641],[.0473,-.0641],[.0535,-.0625],[.0586,-.0595],[.0618,-.0563],[.064,-.0524],[.0655,-.047]];
const BORA=[[.0508,-.0489],[.0393,-.006],[.0078,.0486],[.0063,.0502],[.0023,.0525],[.0018,.0526],[-.0027,.0526],[-.006,.0517],[-.0123,.0481],[-.0196,.0408],[-.0288,.0248],[-.034,.0054],[-.034,-.0132],[-.0297,-.0295],[-.0223,-.0423],[-.0164,-.0481],[.0068,-.0616],[.0369,-.0696],[.0397,-.0696],[.0422,-.069],[.0453,-.0671],[.0477,-.0647],[.0501,-.0606],[.0508,-.0578]];
const IRIS_R=[[.0361,-.0258],[.0246,.0172],[.0132,.0369],[.0071,.043],[.0028,.0455],[-.0015,.0466],[-.0064,.0466],[-.0096,.0458],[-.0128,.0439],[-.0171,.0396],[-.0223,.0307],[-.0295,.0036],[-.0295,-.0084],[-.0268,-.0188],[-.0204,-.0298],[-.0096,-.0406],[.0029,-.0478],[.0118,-.0502],[.0189,-.0502],[.0255,-.0484],[.0307,-.0454],[.0319,-.0442],[.0352,-.0385],[.0361,-.0351]];
const IRIS_L=[[.0296,.0075],[.0224,.0344],[.0174,.0431],[.014,.0465],[.0112,.0481],[.0062,.0495],[.0015,.0495],[-.0018,.0486],[-.0069,.0456],[-.0123,.0402],[-.0248,.0186],[-.0361,-.0234],[-.0361,-.0316],[-.0344,-.0378],[-.0326,-.0408],[-.0297,-.0438],[-.0268,-.0455],[-.0201,-.0473],[-.011,-.0473],[-.0029,-.0451],[.0102,-.0375],[.0208,-.0269],[.027,-.0162],[.0296,-.0064]];
const FITS={
  'venue-guest-3':[{side:'right',kind:'megaphone',ring:ARBEN}],
  'venue-guest-5':[{side:'right',kind:'megaphone',ring:BORA}],
  'venue-guest-7':[{side:'right',kind:'scarf',ring:IRIS_R},{side:'left',kind:'saline',ring:IRIS_L}]
};
function material(color,roughness=.7,metalness=0){
 return new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide});
}
function mesh(parent,name,geometry,mat,x=0,y=0,z=0){
 const m=new T.Mesh(geometry,mat);m.name=name;m.position.set(x,y,z);m.castShadow=false;m.receiveShadow=true;parent.add(m);return m;
}
function lathe(parent,name,points,segments,mat,x,y,z){
 return mesh(parent,name,new T.LatheGeometry(points.map(([r,h])=>new T.Vector2(r,h)),segments),mat,x,y,z);
}
function ribbon(parent,ring,mat){
 const n=ring.length,s=[];for(const h of [.046,.064])for(const [x,z] of ring)s.push(x,h,z);
 const idx=[];for(let i=0;i<n;i++){const j=(i+1)%n;idx.push(i,j,i+n,j,j+n,i+n);}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(s,3));g.setIndex(idx);g.computeVertexNormals();
 return mesh(parent,'Fitted fabric carry loop',g,mat);
}
function span(parent,name,a,b,r,mat){
 const p=new T.Vector3(...a),q=new T.Vector3(...b),d=q.clone().sub(p);
 const out=mesh(parent,name,new T.CylinderGeometry(r,r,d.length(),10),mat);
 out.position.copy(p.add(q).multiplyScalar(.5));out.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return out;
}
function megaphone(group,ring){
 const strap=material(0x242528,.95),shell=material(0xe5e8e2,.36),lining=material(0x343b40,.63),trim=material(0x24292c,.82);
 ribbon(group,ring,strap);
 const x0=Math.max(...ring.map(x=>x[0])),cx=x0+.105,y=.07,z=-.018;
 // Body profile is a real closed, hollow cone with a 3.5mm shell, neck,
 // shoulder and separate soft rubber lip. Its opening faces downwards;
 // no mouth proximity or speaking animation is introduced.
 lathe(group,'Hollow moulded loudspeaker shell',
 [[.036,0],[.040,.006],[.041,.038],[.045,.055],[.058,.092],[.080,.145],[.092,.212],[.092,.220],[.0885,.220],[.0885,.211],[.0765,.145],[.0545,.092],[.0415,.055],[.0365,.038],[.036,0]],32,shell,cx,y,z);
 lathe(group,'Dark rear driver enclosure',[[0,-.013],[.034,-.013],[.039,-.007],[.039,.025],[.036,.030],[0,.030]],24,lining,cx,y,z);
 lathe(group,'Recessed inner cone',[[.035,.042],[.041,.055],[.054,.092],[.076,.145],[.088,.211],[.088,.219]],32,lining,cx,y,z);
 lathe(group,'Tapered centre horn',[[0,.035],[.022,.035],[.023,.065],[.013,.145],[.021,.194],[.020,.205],[0,.205]],20,trim,cx,y,z);
 lathe(group,'Rear housing accent seam',[[.0397,.028],[.0412,.029],[.0412,.033],[.040,.034]],24,lining,cx,y,z);
 lathe(group,'Bell edge gasket',[[.088,.213],[.094,.213],[.095,.216],[.094,.224],[.088,.224],[.088,.213]],32,trim,cx,y,z);
 span(group,'Lowered carry handle',[x0,.055,z],[cx-.028,.055,z],.014,trim);
 span(group,'Handle lower brace',[cx-.038,.055,z],[cx-.038,.10,z],.010,trim);
}
function saline(group,ring){
 const strap=material(0x4c5355,.95),body=material(0xf4f8f0,.38),cap=material(0x1f7193,.55),label=material(0xf5f7f9,.8);
 ribbon(group,ring,strap);
 const x0=Math.min(...ring.map(x=>x[0])),cx=x0-.049,y=.065,z=-.009;
 // Opalescent, matte polyethylene squeeze bottle rather than glass;
 // slight neck, rounded shoulder and rounded base; cap has ribs.
 lathe(group,'Saline bottle',[[0,.018],[.012,.018],[.014,.026],[.019,.033],[.028,.045],[.033,.062],[.035,.137],[.033,.157],[.026,.166],[0,.166]],28,body,cx,y,z);
 const screw=lathe(group,'Knurled blue screw cap',[[0,0],[.015,0],[.0185,.006],[.0185,.024],[.015,.026],[0,.026]],48,cap,cx,y,z);
 const sk=screw.geometry.attributes.position;
 for(let i=0;i<sk.count;i++)if(sk.getY(i)>.005&&sk.getY(i)<.025){
   const x=sk.getX(i),z=sk.getZ(i),a=Math.atan2(z,x);
   const f=1+.065*(.5+.5*Math.cos(12*a));sk.setX(i,x*f);sk.setZ(i,z*f);
 }sk.needsUpdate=true;screw.geometry.computeVertexNormals();
 lathe(group,'White wraparound label',[[.0347,.072],[.036,.076],[.036,.123],[.0347,.127]],32,label,cx,y,z);
 lathe(group,'Blue label top band',[[.0361,.076],[.0361,.081]],32,cap,cx,y,z);
 lathe(group,'Blue label bottom band',[[.0361,.119],[.0361,.123]],32,cap,cx,y,z);
 // The visual is only a labelled closed bottle. It is not dispensing a
 // fluid or providing treatment instructions.
 if(typeof document!=='undefined'){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;const c=canvas.getContext('2d');
  if(c){c.fillStyle='#f8fafb';c.fillRect(0,0,256,128);c.fillStyle='#1d7599';c.fillRect(0,4,256,14);c.fillRect(0,112,256,12);c.fillStyle='#1a4558';c.textAlign='center';c.font='bold 28px sans-serif';c.fillText('SALINE',128,57);c.font='20px sans-serif';c.fillText('0.9% NaCl',128,85);
   const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;label.map=tex;label.needsUpdate=true;}
 }
 span(group,'Bottle cap carrying tether',[x0,.055,z],[cx,.055,z],.006,strap);
 span(group,'Cap tether loop',[cx,.055,z],[cx,.069,z],.005,strap);
}
function scarf(group,ring){
 const cloth=material(0xb81727,.98);
 ribbon(group,ring,cloth);
 const x0=Math.min(...ring.map(x=>x[0])),animated=[];
 const hanging=new T.Group();hanging.name='Gravity-hung red fabric';hanging.position.set(x0-.018,.057,-.012);group.add(hanging);
 span(group,'Small folded scarf knot',[x0,.055,-.012],[x0-.019,.057,-.012],.009,cloth);
 orientScarfDown(hanging);
 for(let k=0;k<2;k++){
  const rows=15,cols=7,a=[],idx=[];
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
   const s=i/rows,u=j/cols-.5,spread=.021+.146*Math.pow(s,.8),phase=k*1.6+u*8;
   const x=-.006-.045*(1-Math.exp(-7*s))+(k===0?.006:-.006)+.012*Math.sin(phase)*s;
   const y=(.228+k*.053)*s+.012*s*s*Math.sin(u*5+k);
   const z=(k===0?-.016:.014)+u*spread+.018*Math.sin(phase+3*s)*s;
   a.push(x,y,z);
  }
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const v=i*(cols+1)+j,w=v+cols+1;idx.push(v,w,v+1,v+1,w,w+1);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(a,3));geo.setIndex(idx);geo.computeVertexNormals();
  mesh(hanging,'Folded red scarf tail',geo,cloth);
  animated.push({geo,base:Float32Array.from(a),cols,rows,k,hanging});
 }
 return animated;
}
const hangDown=new T.Vector3(),hangRotation=new T.Quaternion(),hangY=new T.Vector3(0,1,0);
function orientScarfDown(hanging){
 hanging.parent.getWorldQuaternion(hangRotation);
 hangDown.set(0,-1,0).applyQuaternion(hangRotation.invert());
 hanging.quaternion.setFromUnitVectors(hangY,hangDown);
}
function poseUpper(bone,side,kind){
 // A small side carry pose measured independently from the unposed hand;
 // this is not a gesturing, striking or speaking pose.
 bone.updateWorldMatrix(true,true);
 const parent=bone.parent.getWorldQuaternion(new T.Quaternion());
 const world=bone.getWorldQuaternion(new T.Quaternion());
 const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),side==='right'?(kind==='scarf'?-.06:-.24):.17);
 bone.quaternion.copy(parent.invert().multiply(q.multiply(world)));bone.updateWorldMatrix(false,true);
}
/** Call only after verifying the exact guest source. Does not spawn an NPC,
 * add a hit target or affect simulation. No audio, projection, action or use. */
export function mountNeutralGuestAccessories(model,guestId){
 const fits=FITS[guestId];if(!fits)return null;
 const bones=humanoidBones(model);
 if(!fits.every(f=>bones.get(f.side+'hand')&&bones.get(f.side+'arm')?.parent))return null;
 const mounted=[],animated=[],rest=[];
 for(const fit of fits){
  const upper=bones.get(fit.side+'arm');rest.push([upper,upper.quaternion.clone()]);
  poseUpper(upper,fit.side,fit.kind);
  const hand=bones.get(fit.side+'hand'),group=new T.Group();group.name='Neutral carry '+fit.kind;hand.add(group);mounted.push(group);
  if(fit.kind==='megaphone')megaphone(group,fit.ring);
  if(fit.kind==='saline')saline(group,fit.ring);
  if(fit.kind==='scarf')animated.push(...scarf(group,fit.ring));
 }
 let disposed=false;
 return {
  groups:mounted,
  update(time,calmMotion=false){
   if(disposed)return;
   const t=Number.isFinite(time)&&!calmMotion?time:0;
   for(const {geo,base,cols,rows,k,hanging} of animated){if(k===0)orientScarfDown(hanging);const p=geo.attributes.position;
    for(let i=0;i<=rows;i++){const s=i/rows;for(let j=0;j<=cols;j++){const index=i*(cols+1)+j,at=index*3,u=j/cols;
     p.setXYZ(index,base[at]-.016*s*s*Math.sin(t*2.2-5*s+u+k),base[at+1],base[at+2]+.012*s*s*Math.sin(t*1.7-4*s+u*2+k));}}
    p.needsUpdate=true;geo.computeVertexNormals();}
  },
  dispose(){
   if(disposed)return;disposed=true;
   const geometries=new Set(),materials=new Set(),textures=new Set();
   for(const group of mounted){group.traverse(o=>{if(!o.isMesh)return;geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){materials.add(m);if(m.map)textures.add(m.map);}});group.removeFromParent();group.clear();}
   for(const g of geometries)g.dispose();for(const t of textures)t.dispose();for(const m of materials)m.dispose();
   for(const [bone,q] of rest){bone.quaternion.copy(q);bone.updateWorldMatrix(false,true);}
  }
 };
}
