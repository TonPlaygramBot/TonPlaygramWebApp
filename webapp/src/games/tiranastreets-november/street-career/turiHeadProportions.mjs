import {Matrix3,Vector3} from 'three';
import {sampleTuriSymmetry} from './turiSymmetryField.mjs';

const HEAD='Turi multi-view head';
const BEARD='Turi fine beard strands';
const BODY='model';
const HEAD_COUNTS=new Map([[HEAD,45062],[BEARD,12588]]);
const neck=1.528; // Above the authored body/collar seam in the original asset.
const transition=.040;
const midX=.00038,midZ=.0021;
const cubic=x=>x*x*(3-2*x);
const saturate=x=>Math.min(1,Math.max(0,x));

/** Match the original bind-space atlas and use one continuous shape for the
 * face and attached beard. The body, skin weights, indices and UVs stay intact. */
export function prepareTuriHeadProportions(root){
 const heads=[],body=[];
 root.traverse(o=>{
   if(!o.isSkinnedMesh||Array.isArray(o.material))return;
   const name=o.material?.name,position=o.geometry?.getAttribute('position');
   if(name===BODY&&position?.count===46515)body.push(o);
   if(HEAD_COUNTS.has(name)&&position?.count===HEAD_COUNTS.get(name))heads.push(o);
 });
 if(body.length!==1||heads.length!==2||new Set(heads.map(o=>o.material.name)).size!==2)return ()=>{};
 const owned=new Map(),warp=new Float64Array(12),normalTransform=new Matrix3(),direction=new Vector3();
 for(const mesh of heads){
  const source=mesh.geometry,base=source.getAttribute('position'),baseNormal=source.getAttribute('normal');
  if(!baseNormal||baseNormal.count!==base.count||source.morphAttributes.position?.length||source.morphAttributes.normal?.length){
    for(const [changed,{source,geometry}] of owned){changed.geometry=source;geometry.dispose();}
    return ()=>{};
  }
  const geometry=source.clone(),position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal');
  for(let i=0;i<position.count;i++){
   const x=base.getX(i),y=base.getY(i),z=base.getZ(i);
   if(y<=neck)continue;
   const u=saturate((y-neck)/transition),t=cubic(u),dt=6*u*(1-u)/transition;
   const q=saturate((y-1.593)/.095),c=cubic(q),dc=6*q*(1-q)/.095;
   const taper=.14-.065*c,dtaper=-.065*dc;
   const sx=1-t*taper,sz=1-.052*t;
   const sy=1-.11*(t+(y-neck)*dt);
   const kx=(x-midX)*(-dt*taper-t*dtaper),kz=(z-midZ)*(-.052*dt);
   const px=midX+(x-midX)*sx,py=y-.11*(y-neck)*t,pz=midZ+(z-midZ)*sz;
   sampleTuriSymmetry(px,py,pz,warp);
   position.setXYZ(i,px+warp[0],py+warp[1],pz+warp[2]);
   // Inverse transpose of the same local warp, preserving authored seam normals.
   const nx=baseNormal.getX(i)/sx,nz=baseNormal.getZ(i)/sz;
   const ny=(baseNormal.getY(i)-kx*nx-kz*nz)/sy;
   normalTransform.set(1+warp[3],warp[6],warp[9],warp[4],1+warp[7],warp[10],warp[5],warp[8],1+warp[11]).invert().transpose();
   direction.set(nx,ny,nz).applyMatrix3(normalTransform).normalize();
   normal.setXYZ(i,direction.x,direction.y,direction.z);
  }
  position.needsUpdate=true;normal.needsUpdate=true;
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  mesh.geometry=geometry;mesh.boundingBox=null;mesh.boundingSphere=null;
  owned.set(mesh,{source,geometry});
 }
 return instances=>{
  const geometrySources=new Map([...owned.values()].map(({source,geometry})=>[geometry,source]));
  const restore=mesh=>{if(!geometrySources.has(mesh.geometry))return;
    mesh.geometry=geometrySources.get(mesh.geometry);mesh.boundingSphere=null;mesh.boundingBox=null;};
  for(const [mesh,{geometry}] of owned){restore(mesh);geometry.dispose();}
  instances?.traverse(restore);
  owned.clear();
 };
}
