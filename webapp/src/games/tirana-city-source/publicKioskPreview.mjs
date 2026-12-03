import * as T from 'three';
import {municipalKioskParts,charcoalFareKioskParts} from './publicKioskKit.mjs';

// Preview-only artifact. Runtime placement, occlusion/collision ownership,
// and verified variants belong to the later approved-site integration.
export function createMunicipalKioskPreview(options){
 const parts=options?.variant==='charcoal-fare'?charcoalFareKioskParts(options):municipalKioskParts(options);
 const root=new T.Group();
 root.name='Tirana municipal kiosk prototype';
 const geometry=new T.BoxGeometry(1,1,1);
 const objects=new Map();
 for(const p of parts){
  const key=p.emit?'led':'physical';
  let bucket=objects.get(key);
  if(!bucket)objects.set(key,bucket=[]);
  bucket.push(p);
 }
 const materials=[];
 const matrix=new T.Matrix4(),position=new T.Vector3(),rotation=new T.Quaternion(),size=new T.Vector3(),color=new T.Color();
 for(const [key,bucket] of objects){
  const material=key==='led'
   ?new T.MeshBasicMaterial({toneMapped:false})
   :new T.MeshStandardMaterial({roughness:.69,metalness:.19});
  materials.push(material);
  const mesh=new T.InstancedMesh(geometry,material,bucket.length);
  mesh.name=key==='led'?'Under-eave LED':'Painted metal and glazing';
  bucket.forEach((p,i)=>{
   mesh.setMatrixAt(i,matrix.compose(position.set(p.x,p.y,p.z),rotation,size.set(p.w,p.h,p.d)));
   mesh.setColorAt(i,color.setHex(p.color));
  });
  mesh.computeBoundingSphere();
  root.add(mesh);
 }
 let disposed=false;
 return {root,dispose(){
  if(disposed)return;
  disposed=true;
  for(const mesh of root.children)mesh.dispose();
  root.clear().removeFromParent();
  geometry.dispose();
  materials.forEach(m=>m.dispose());
 }};
}
