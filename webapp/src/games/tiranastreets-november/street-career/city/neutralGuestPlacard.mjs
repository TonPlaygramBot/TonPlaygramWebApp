import * as T from 'three';
import {humanoidBones} from '../humanoidRig.mjs';

// Hekuran's GLB uses metres and faces +Z before the guest normalizer.
const WIDTH=.468, HEIGHT=.278, TOP=1.365, FRONT=.211;
const EYE_X=.199, EYE_Y=.016, EYE_Z=.0085;
export const NEUTRAL_PLACARD_TEXT='MIRATONI LIGJIN';

function canvasLabel(){
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas');
 canvas.width=768;
 canvas.height=456;
 const ctx=canvas.getContext('2d');
 if(!ctx)return null;

 ctx.fillStyle='#fffdf5';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#075c2c';
 ctx.textAlign='center';
 ctx.textBaseline='middle';
 const [first,second]=NEUTRAL_PLACARD_TEXT.split(' ');
 // Let the shorter second line grow. maxWidth also bounds fallback mobile fonts.
 ctx.font='900 166px Arial, sans-serif';
 ctx.fillText(first,384,146,704);
 ctx.font='900 200px Arial, sans-serif';
 ctx.fillText(second,384,324,704);
 const texture=new T.CanvasTexture(canvas);
 texture.colorSpace=T.SRGBColorSpace;
 texture.anisotropy=4;
 return texture;
}

function mesh(parent,name,geometry,material){
 const o=new T.Mesh(geometry,material);
 o.name=name;
 o.receiveShadow=true;
 parent.add(o);
 return o;
}

function boardGeometry(){
 const shape=new T.Shape(), l=-WIDTH/2, b=-HEIGHT, right=WIDTH/2, r=.006;
 shape.moveTo(l+r,0);
 shape.lineTo(right-r,0);
 shape.quadraticCurveTo(right,0,right,-r);
 shape.lineTo(right,b+r);
 shape.quadraticCurveTo(right,b,right-r,b);
 shape.lineTo(l+r,b);
 shape.quadraticCurveTo(l,b,l,b+r);
 shape.lineTo(l,-r);
 shape.quadraticCurveTo(l,0,l+r,0);
 const g=new T.ExtrudeGeometry(shape,{
  depth:.0055,bevelSize:.001,bevelThickness:.001,bevelSegments:1,curveSegments:3
 });
 // Print directly on the outward face. The rim and back sample blank paper.
 // This avoids fighting the depth buffer with a second plane at street distance.
 const {position,normal,uv}=g.attributes;
 for(let i=0;i<position.count;i++){
  if(normal.getZ(i)>.999)uv.setXY(i,.5+position.getX(i)/WIDTH,1+position.getY(i)/HEIGHT);
  else uv.setXY(i,0,0);
 }
 return g;
}

function neckCord(){
 // One continuous line from the eyelets, over the cape and around the nape.
 const path=[
  [EYE_X,TOP-EYE_Y,FRONT+EYE_Z],
  [.197,TOP+.003,FRONT+.012],
  [.177,1.410,.183],
  [.146,1.470,.139],
  [.121,1.527,.098],
  [.109,1.570,.066],
  [.108,1.592,.034],
  [.110,1.606,-.014],
  [.111,1.611,-.072],
  [.089,1.605,-.120],
  [.045,1.605,-.146]
 ];
 const points=path.map(p=>new T.Vector3(...p));
 points.push(new T.Vector3(0,1.605,-.149));
 for(const [x,y,z] of path.reverse())points.push(new T.Vector3(-x,y,z));
 const curve=new T.CatmullRomCurve3(points,false,'centripetal');
 return new T.TubeGeometry(curve,96,.0042,6,false);
}

export function mountNeutralGuestPlacard(model,id){
 if(id!=='venue-guest-8')return null;
 const chest=humanoidBones(model).get('spine1');
 if(!chest)return null;
 const hanger=new T.Group();
 hanger.name='Civic neck-hung placard';
 model.add(hanger);
 // Preserve authored coordinates even under a scaled or rotated guest root.
 chest.attach(hanger);
 const chestRestInverse=chest.quaternion.clone().invert();
 const lean=new T.Quaternion();
 const board=new T.Group();
 board.name='Placard suspended from top edge';
 board.position.set(0,TOP,FRONT);
 hanger.add(board);
 const label=canvasLabel();
 const paper=new T.MeshStandardMaterial({
  map:label,roughness:.94,emissiveMap:label,emissive:0xffffff,emissiveIntensity:.17
 });
 const metal=new T.MeshStandardMaterial({color:0xbdb6a1,roughness:.43,metalness:.54});
 const cord=new T.MeshStandardMaterial({color:0x44362b,roughness:1});
 mesh(board,'Printed green '+NEUTRAL_PLACARD_TEXT,boardGeometry(),paper);
 for(const side of [-1,1]){
  const eye=mesh(board,'Small suspension eyelet',new T.TorusGeometry(.007,.002,5,16),metal);
  eye.position.set(side*EYE_X,-EYE_Y,EYE_Z);
 }
 mesh(hanger,'Soft cord to back of neck',neckCord(),cord);
 let disposed=false;
 return {
  group:hanger,
  update(time,calmMotion=false){
   if(disposed)return;
   // Let the lower edge clear the jacket when leaning forward. Keep this
   // correction in reduced motion and suppress only the idle sway.
   lean.multiplyQuaternions(chestRestInverse,chest.quaternion);
   const pitch=Math.max(0,2*(lean.w*lean.x-lean.y*lean.z)-.08);
   const sway=calmMotion||!Number.isFinite(time)?0:.012*Math.sin(time*1.8);
   board.rotation.x=sway-Math.min(.19,.58*pitch);
  },
  dispose(){
   if(disposed)return;
   disposed=true;
   hanger.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
   for(const m of [paper,metal,cord])m.dispose();
   label?.dispose();
   hanger.removeFromParent();
   hanger.clear();
  }
 };
}
