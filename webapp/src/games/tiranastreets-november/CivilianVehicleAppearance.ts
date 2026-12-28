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
 ctx.fillStyle='#20242a';ctx.fillRect(0,0,256,64);
 ctx.fillStyle='#ededed';ctx.fillRect(2,2,252,60);
 ctx.fillStyle='#23548c';ctx.fillRect(3,3,19,58);ctx.fillRect(234,3,19,58);
 ctx.fillStyle='#ebeef2';ctx.font='bold 13px sans-serif';ctx.textAlign='center';
 ctx.fillText('AL',12,38);ctx.font='bold 8px sans-serif';ctx.fillText('TPG',243,37);
 ctx.fillStyle='#121418';ctx.font='bold 43px sans-serif';ctx.textBaseline='middle';
 ctx.fillText(label,128,34,207);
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
