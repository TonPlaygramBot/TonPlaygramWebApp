// Dedicated to an exclusively-owned parsed detail actor; never use on shared base/cached objects.
const retired=new WeakSet();
export function disposeOwnedDetailedActor(model){
 if(!model||retired.has(model))return;
 retired.add(model);
 const geometries=new Set(),materials=new Set(),textures=new Set(),skeletons=new Set(),images=new Set();
 model.traverse(o=>{
  if(o.isSkinnedMesh)skeletons.add(o.skeleton);
  if(!o.isMesh)return;
  geometries.add(o.geometry);
  for(const m of Array.isArray(o.material)?o.material:[o.material]){
   materials.add(m);
   for(const t of Object.values(m))if(t?.isTexture)textures.add(t);
  }
 });
 model.removeFromParent();
 for(const t of textures){const image=t.source?.data;if(typeof image?.close==='function')images.add(image);t.dispose();}
 for(const g of geometries)g.dispose();
 for(const m of materials)m.dispose();
 for(const s of skeletons)s.dispose();
 for(const image of images)image.close();
}
