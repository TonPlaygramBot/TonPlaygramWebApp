import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {CivilianPlateRegistry,civilianPaint,PLATE_MOUNTS} from './shared/civilianAppearance.mjs';
import {followVehicleSky} from '../tirana-environment/vehicleSky';

/** Plate mounts are measured offline against exact GLBs; convert their
 * native +X coordinates to the existing centered +Z road model wrapper. */
function buildPlates(template:T.Object3D,assetId:string,nose:'x'|'z'){
 const rows=PLATE_MOUNTS[assetId];if(!rows)return undefined;
 const transform=nose==='z'?template.children[0]:undefined;
 transform?.updateMatrix();
 const parts=rows.map(([x,y,z,w,h])=>{
  const geometry=new T.PlaneGeometry(w,h).rotateY(Math.sign(x)*Math.PI/2).translate(x,y,z);
  if(transform)geometry.applyMatrix4(transform.matrix);
  return geometry;
 });
 const merged=mergeGeometries(parts)??undefined;parts.forEach(g=>g.dispose());return merged;
}

function plateTexture(label:string){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;
 const ctx=canvas.getContext('2d');if(!ctx)return undefined;
 // A pressed edge and two plain cobalt bands, on the existing small atlas.
 ctx.fillStyle='#20232a';ctx.fillRect(0,0,256,64);
 ctx.fillStyle='#a4abb2';ctx.fillRect(2,2,252,60);
 ctx.fillStyle='#f2f3ef';ctx.fillRect(3,3,250,58);
 ctx.fillStyle='#123e91';ctx.fillRect(3,3,21,58);ctx.fillRect(232,3,21,58);
 // Original miniature two-headed eagle. Mirror one head, wing and tail.
 ctx.fillStyle='#fff';
 for(const side of [-1,1]){
  const x=(offset:number)=>13.5+side*offset;
  ctx.beginPath();ctx.moveTo(x(0),18);
  ctx.lineTo(x(1),14);ctx.lineTo(x(4),14);ctx.lineTo(x(5),16);
  ctx.lineTo(x(2),16);ctx.lineTo(x(2),19);ctx.lineTo(x(8),15);
  ctx.lineTo(x(8),19);ctx.lineTo(x(5),21);ctx.lineTo(x(8),20);
  ctx.lineTo(x(7),24);ctx.lineTo(x(2),22);ctx.lineTo(x(1),25);
  ctx.lineTo(x(4),28);ctx.lineTo(x(0),29);ctx.fill();
 }
 ctx.textAlign='center';ctx.font='bold 13px Arial, sans-serif';
 ctx.fillText('AL',13.5,48,18);
 // Fixed centres keep the AA 123 AA rhythm even on phones without Arial.
 const glyphs=label.replace(/ /g,'');
 ctx.fillStyle='#101113';ctx.font='bold 57px Arial, sans-serif';
 for(let i=0;i<glyphs.length;i++){
  const gap=i<2?-7:i>=5?7:0;
  ctx.fillText(glyphs[i],128+(i-3)*26+gap,52,25);
 }
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
 texture.anisotropy=4;return texture;
}
export type CivilianAppearance={showPlates:(visible:boolean)=>void;dispose:()=>void};
export function applyCivilianAppearance(root:T.Group,template:T.Object3D,assetId:string,id:string,nose:'x'|'z',registry:CivilianPlateRegistry):CivilianAppearance{
 const materialCopies=new Map<T.Material,T.Material>(),paint=civilianPaint(assetId,id);
 if(paint)root.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  const replace=(m:T.Material)=>{
   // Never tint a shared albedo atlas, glass, light, tyre or interior.
   if(!(m instanceof T.MeshStandardMaterial)||m.map||!paint.materials.includes(m.name)||m.transparent)return m;
   let copy=materialCopies.get(m);
   if(!copy){
    const changed=m.clone();changed.color.set(paint.color);followVehicleSky(changed);
    copy=changed;materialCopies.set(m,copy);
   }
   return copy;
  };
  o.material=Array.isArray(o.material)?o.material.map(replace):replace(o.material);
 });
 const label=registry.plateFor(id);
 root.userData.civilianRegistration=label;
 let plate:T.Mesh|undefined,texture:T.CanvasTexture|undefined,geometry:T.BufferGeometry|undefined,material:T.MeshStandardMaterial|undefined;
 let built=false;
 function showPlates(visible:boolean){
  if(visible&&!built){
   built=true;
   if(PLATE_MOUNTS[assetId]&&typeof document!=='undefined'){
    texture=plateTexture(label);
    if(texture){
     geometry=buildPlates(template,assetId,nose);
     if(geometry){
      material=new T.MeshStandardMaterial({map:texture,roughness:.64,metalness:.04});
      plate=new T.Mesh(geometry,material);plate.name='Fictional Albanian registration';
      root.add(plate);
     }
    }
   }
  }
  if(plate)plate.visible=visible;
 }
 return {showPlates,dispose(){
  plate?.removeFromParent();geometry?.dispose();material?.dispose();texture?.dispose();
  for(const m of materialCopies.values())m.dispose();
 }};
}
