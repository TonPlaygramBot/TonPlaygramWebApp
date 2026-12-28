import * as T from 'three';
import {humanoidBones} from '../humanoidRig.mjs';

// Neutral, presentation-only accessory for the exact user-approved eighth
// guest. The two cords route over the cape and join behind the model's neck.
// Measurements in this module use the source GLB, before guest normalization.
const WIDTH=.432,HEIGHT=.257,TOP=1.365,FRONT=.222,HOLES=.19;
export const NEUTRAL_PLACARD_TEXT='MIRATONI LIGJIN';
function canvasLabel(){
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=448;const ctx=canvas.getContext('2d');
 if(!ctx)return null;
 ctx.fillStyle='#fcfcfa';ctx.fillRect(0,0,768,448);
 ctx.fillStyle='#0b7e32';ctx.font='bold 115px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText('MIRATONI',384,158,700);ctx.fillText('LIGJIN',384,292,700);
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;return texture;
}
function mesh(parent,name,g,m){
 const o=new T.Mesh(g,m);o.name=name;o.castShadow=false;o.receiveShadow=true;parent.add(o);return o;
}
function boardShape(w,h,r){
 const s=new T.Shape(),l=-w/2,top=0,b=-h,right=w/2;
 s.moveTo(l+r,top);s.lineTo(right-r,top);s.quadraticCurveTo(right,top,right,top-r);s.lineTo(right,b+r);s.quadraticCurveTo(right,b,right-r,b);s.lineTo(l+r,b);s.quadraticCurveTo(l,b,l,b+r);s.lineTo(l,top-r);s.quadraticCurveTo(l,top,l+r,top);return s;
}
export function mountNeutralGuestPlacard(model,id){
 if(id!=='venue-guest-8')return null;
 const chest=humanoidBones(model).get('spine1');
 if(!chest)return null;
 const hanger=new T.Group();hanger.name='Civic neck-hung placard';model.add(hanger);model.updateMatrixWorld(true);
 // Reparent while preserving the exact authored model coordinate system.
 chest.attach(hanger);
 const board=new T.Group();board.name='Placard suspended from top edge';board.position.set(0,TOP,FRONT);hanger.add(board);
 const backing=new T.MeshStandardMaterial({color:0xf5f4ec,roughness:.88});
 const faceTex=canvasLabel(),faceMat=new T.MeshStandardMaterial({color:0xffffff,map:faceTex,roughness:.88});
 const metal=new T.MeshStandardMaterial({color:0xa8a69b,roughness:.37,metalness:.65});
 const cordMat=new T.MeshStandardMaterial({color:0x4b4842,roughness:1});
 const g=new T.ExtrudeGeometry(boardShape(WIDTH,HEIGHT,.004),{depth:.0055,bevelEnabled:true,bevelSize:.001,bevelThickness:.001,bevelSegments:1,curveSegments:3});
 mesh(board,'Rounded thin rectangular backing',g,backing);
 const surface=mesh(board,'Printed green MIRATONI LIGJIN',new T.PlaneGeometry(WIDTH-.014,HEIGHT-.014),faceMat);surface.position.set(0,-HEIGHT/2,.0066);
 for(const sign of [-1,1]){
  const eye=mesh(board,'Small suspension eyelet',new T.TorusGeometry(.007,.0018,5,16),metal);eye.position.set(sign*HOLES,-.008,.0084);
  const path=[
   [sign*HOLES,TOP-.008,FRONT+.0084],
   [sign*.180,1.404,.184],
   [sign*.151,1.46,.139],
   [sign*.130,1.515,.123],
   [sign*.112,1.565,.101],
   [sign*.106,1.597,.094],
   [sign*.105,1.61,.047],
   [sign*.105,1.61,-.022],
   [sign*.109,1.61,-.081],
   [sign*.075,1.61,-.137],
   [sign*.030,1.61,-.152],
   [0,1.61,-.155]
  ];
  const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)),false,'centripetal');
  mesh(hanger,'Soft cord to back of neck',new T.TubeGeometry(curve,48,.0033,6,false),cordMat);
 }
 let disposed=false;
 return {group:hanger,
  update(time,calmMotion=false){
   if(disposed)return;
   // Pivot about top edge; the eyelets remain essentially fixed and skirt
   // motion is only millimetres. No real-world interaction or messaging.
   board.rotation.x=calmMotion||!Number.isFinite(time)?0:.008*Math.sin(time*1.8);
  },
  dispose(){
   if(disposed)return;disposed=true;
   hanger.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
   for(const m of [backing,faceMat,metal,cordMat])m.dispose();faceTex?.dispose();hanger.removeFromParent();hanger.clear();
  }
 };
}
