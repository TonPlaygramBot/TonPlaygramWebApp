import * as T from 'three';

export const SHOP_SHOWCASE_URL='/assets/tirana-streets/retail-showcase.glb';
export const SHOP_SHOWCASE_DETAIL='Shop showcase: imported detail';
export const SHOP_SHOWCASE_FALLBACK_PREFIX='Shop showcase: fallback:';

/** Fit five CC0 fixtures inside the old counter box; batch equal replicas in
 * one instanced draw per source primitive. Closed pose only, no colliders. */
export function fitShopShowcase(source:T.Group):T.Group|null {
  source.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(source,true);
  const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
  if([size.x,size.y,size.z].some(n=>!Number.isFinite(n)||n<=0))return null;
  const meshes:T.Mesh[]=[];
  source.traverse(obj=>{if(obj instanceof T.Mesh)meshes.push(obj);});
  if(!meshes.length||meshes.length>8||meshes.some(m=>Array.isArray(m.material)))return null;
  const group=new T.Group();group.name=SHOP_SHOWCASE_DETAIL;
  const sx=1.56/size.x,sy=.885/size.y,sz=1.06/size.z;
  const placement=new T.Matrix4(),transform=new T.Matrix4();
  for(const part of meshes){
    const material=part.material as T.Material;
    if(material.transparent)material.depthWrite=false;
    const copies=new T.InstancedMesh(part.geometry,material,5);
    copies.name=part.name;copies.castShadow=false;copies.receiveShadow=true;
    for(let i=0;i<5;i++){
      placement.makeScale(sx,sy,sz);
      placement.setPosition((i-2)*1.585-center.x*sx,.18-bounds.min.y*sy,-7.9-center.z*sz);
      transform.multiplyMatrices(placement,part.matrixWorld);
      copies.setMatrixAt(i,transform);
    }
    copies.instanceMatrix.needsUpdate=true;copies.computeBoundingSphere();copies.computeBoundingBox();
    group.add(copies);
  }
  return group;
}
