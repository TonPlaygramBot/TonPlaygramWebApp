import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Bound the extra RGB32 vertex storage rather than trading every draw for
// increased mobile memory. Only full-city views use this optimization.
const MAX_COLOR_BYTES = 4_000_000;
// These two authored frontages have coincident decorative faces whose
// visible tie-breaking changed in real day/night renders. Keep them separate.
const ORDER_SENSITIVE_WAYS=new Set(['256162004','534848431']);
type PlainMesh = T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
type Run = {group:T.Group; meshes:PlainMesh[]; vertices:number};
const materialSignature=(m:T.MeshStandardMaterial)=>{
  const {uuid,color,...properties}=m.toJSON();
  return JSON.stringify(properties);
};

export function batchFacadePalette(groups:readonly T.Group[],plainMeshes:ReadonlySet<T.Mesh>):T.MeshStandardMaterial|undefined {
  const reference=new T.MeshStandardMaterial({roughness:.88,metalness:0});
  const signature=materialSignature(reference);
  const eligible=(o:T.Object3D):o is PlainMesh => {
    if(!(o instanceof T.Mesh)||!plainMeshes.has(o)||!(o.material instanceof T.MeshStandardMaterial))return false;
    const m=o.material,g=o.geometry as T.BufferGeometry;
    return !Object.keys(m.userData).length && m.onBeforeCompile===T.Material.prototype.onBeforeCompile &&
      m.customProgramCacheKey===T.Material.prototype.customProgramCacheKey &&
      materialSignature(m)===signature &&
      !g.index && Object.keys(g.attributes).sort().join(',')==='normal,position,uv' &&
      Object.keys(g.morphAttributes).length===0 && g.drawRange.start===0 && g.drawRange.count===Infinity &&
      Object.values(g.attributes).every(a=>a instanceof T.BufferAttribute && a.array instanceof Float32Array && !a.normalized) &&
      o.castShadow && o.receiveShadow && o.matrixAutoUpdate && o.position.lengthSq()===0 &&
      o.quaternion.equals(new T.Quaternion()) && o.scale.equals(new T.Vector3(1,1,1)) && o.visible;
  };
  const runs:Run[]=[];
  for(const group of groups){
    if(ORDER_SENSITIVE_WAYS.has(group.userData.osmWay))continue;
    let meshes:PlainMesh[]=[];
    const flush=()=>{
      if(meshes.length>1)runs.push({group,meshes,vertices:meshes.reduce((sum,m)=>sum+m.geometry.attributes.position.count,0)});
      meshes=[];
    };
    // Keep the original first solid shell and never cross an intervening
    // special/glazed mesh or a nested assembly. Building culling is unchanged.
    for(const child of group.children.slice(1)){if(eligible(child))meshes.push(child);else flush();}
    flush();
  }
  runs.sort((a,b)=>a.vertices/(a.meshes.length-1)-b.vertices/(b.meshes.length-1));
  reference.vertexColors=true;
  reference.name='Tirana:opaque-facade-palette';
  let bytes=0;
  for(const {group,meshes,vertices} of runs){
    const cost=vertices*3*4;
    if(bytes+cost>MAX_COLOR_BYTES)continue;
    for(const mesh of meshes){
      const color=mesh.material.color, count=mesh.geometry.attributes.position.count;
      const rgb=new Float32Array(count*3);
      for(let i=0;i<rgb.length;i+=3){rgb[i]=color.r;rgb[i+1]=color.g;rgb[i+2]=color.b;}
      mesh.geometry.setAttribute('color',new T.BufferAttribute(rgb,3));
    }
    const geometry=mergeGeometries(meshes.map(m=>m.geometry),false);
    if(!geometry){for(const mesh of meshes)mesh.geometry.deleteAttribute('color');continue;}
    const merged=new T.Mesh(geometry,reference);
    merged.castShadow=true;merged.receiveShadow=true;
    const insertion=group.children.indexOf(meshes[0]);
    for(const mesh of meshes){group.remove(mesh);mesh.geometry.dispose();}
    group.add(merged);
    group.children.splice(insertion,0,group.children.pop()!);
    bytes+=cost;
  }
  if(!bytes){reference.dispose();return undefined;}
  return reference;
}
