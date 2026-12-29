import {Group,MeshStandardMaterial,SkinnedMesh,Sphere,Vector3} from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Both cast loaders share the same GLB byte cache. The protest cast
// needs separate panels for its uniforms. Merge the street version once,
// before cloning for pedestrians, remote players, drivers and cyclists.
export const CITY_CIVILIAN_URL='/assets/tirana-streets/living/city-civilian.glb'

export function prepareCityCivilian(scene:Group){
 const panels:SkinnedMesh[]=[]
 scene.traverse(node=>{if(node instanceof SkinnedMesh)panels.push(node)})
 if(panels.length<2)return
 const first=panels[0]
 if(!panels.every(p=>p.skeleton===first.skeleton&&p.bindMatrix.equals(first.bindMatrix)))return
 const geometry=mergeGeometries(panels.map(p=>p.geometry))
 if(!geometry)return
 const body=new SkinnedMesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.84}))
 body.name='City civilian'
 body.bind(first.skeleton,first.bindMatrix)
 body.boundingSphere=new Sphere(new Vector3(0,1,0),1.3)
 scene.add(body)
 for(const panel of panels){
  panel.removeFromParent()
  panel.geometry.dispose()
  for(const material of [panel.material].flat())material.dispose()
 }
}
