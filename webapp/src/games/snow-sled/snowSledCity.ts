import {makeSnowWinterTree} from './SnowWinterTree';
import * as THREE from 'three';
import {buildSnowSledRoute,type SnowRouteOptions} from './snowSledRoute.mjs';
function snowMesh(buffers:{positions:Float32Array,uvs:Float32Array,indices:Uint32Array},material:THREE.Material,name:string){
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(buffers.positions,3));
 geometry.setAttribute('uv',new THREE.BufferAttribute(buffers.uvs,2));
 geometry.setIndex(new THREE.BufferAttribute(buffers.indices,1));
 geometry.computeVertexNormals();geometry.computeBoundingSphere();
 const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=false;return mesh;
}
export async function loadSnowSledWorld({trackId='tirana-prokop-mima',freshMaterial,options={}}:{
 trackId?:string;freshMaterial:THREE.Material;options?:SnowRouteOptions;
}){
 if(!freshMaterial?.isMaterial)throw new TypeError('Pass the owned sports snow material');
 const [{TiranaCityScene},{buildRaceCatalog},{normalizeTrack},{URBAN_RACE_ROUTES},{surfaceHeight}]=await Promise.all([
  import('../tiranastreets/TiranaCityScene'),import('../kartroyale/raceCatalog.mjs'),
  import('../kartroyale/trackMigration.mjs'),import('../kartroyale/urban-race-routes.mjs'),import('../kartroyale/racingSurface.mjs')
 ]);
 // Existing raceCatalog validates the original road graph before any new asset.
 // The exact existing catalog configuration used by actual-route QA; no unrelated racing simulation/gameplay imports.
 const catalog=buildRaceCatalog({TRACKS:[],CUPS:[],normalizeTrack},[],[],URBAN_RACE_ROUTES);
 const track=catalog.makeTrack(trackId);
 const route=buildSnowSledRoute(track,(x:number,z:number)=>surfaceHeight(track,x,z),options);
 const city=new TiranaCityScene(true,undefined,true,false);
 const group=new THREE.Group();group.name='Snow Sled · shared city';
 const snow=snowMesh(route.geometry,freshMaterial,'Sports snowpack ribbon');
 const caps=snowMesh(route.caps,freshMaterial,'Snow launch and finish edges');
 group.add(city.group,snow,caps);
 // Original tree only in this winter sports scene. No former Festival route or arenas.
 const winterTree=makeSnowWinterTree(route);if(winterTree)group.add(winterTree.group);
 let disposed=false;
 return {group,city,route,update(viewer:THREE.Vector3,seconds:number,battery:boolean,camera?:THREE.PerspectiveCamera){
  if(!disposed)city.update(viewer,seconds,battery,camera);
 },dispose(){if(disposed)return;disposed=true;group.removeFromParent();winterTree?.dispose();snow.geometry.dispose();caps.geometry.dispose();city.dispose();}};
}
