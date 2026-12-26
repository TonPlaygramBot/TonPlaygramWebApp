import * as THREE from 'three';
import {hasImageSize} from '../tirana-environment/textureDimensions';
import {installSoloFacadeResponse, retireSoloFacadeResponse} from './soloFacadeResponse';

const root='/assets/tirana-streets/environment/';
const scans={tile:{file:'solo-concrete-tile-normal-512.webp',owner:'soloConcreteTileScanNormal',strength:.45},stucco:{file:'solo-white-stucco-normal-512.webp',owner:'soloWhiteStuccoScanNormal',strength:.45},preconcrete:{file:'solo-preconcrete-wall-001-normal-512.webp',owner:'soloPreconcreteWallScanNormal',strength:.20}} as const;
const owners=Object.values(scans).map(scan=>scan.owner);
export type DetailOptions={
  color:THREE.Texture;materials:readonly THREE.MeshStandardMaterial[];
  surface?:keyof typeof scans;
  worldTextures:Set<THREE.Texture>;maxAnisotropy:number;
  enabled:()=>boolean;isDisposed:()=>boolean;signal?:AbortSignal;
  load?:(url:string)=>Promise<THREE.Texture>;budgetMs?:number;
};
/** Optional matching surface response. Its bounded image request never delays
 * the first city palette; ownership remains with the existing scene. */
export function requestSoloFacadeNormalDetail(o:DetailOptions):Promise<boolean>{
 const {color,materials,worldTextures,maxAnisotropy,enabled,isDisposed,signal,load=(url=>new THREE.TextureLoader().loadAsync(url)),budgetMs=4500}=o;
 const {file,owner,strength}=scans[o.surface??'tile'];
 if(signal?.aborted||isDisposed()||!enabled()||!materials.some(m=>m?.map===color&&!m.normalMap))return Promise.resolve(false);
 return new Promise(resolve=>{
   let active=true;
   let timer:ReturnType<typeof setTimeout>;
   const finish=(ready:boolean)=>{if(!active)return;active=false;clearTimeout(timer);signal?.removeEventListener('abort',cancel);resolve(ready);};
   const cancel=()=>finish(false);
   signal?.addEventListener('abort',cancel,{once:true});
   timer=setTimeout(cancel,budgetMs);
   Promise.resolve().then(()=>{if(!active||signal?.aborted||isDisposed()||!enabled())throw new Error('detail retired');return load(root+file);}).then(map=>{
     if(!active||signal?.aborted||isDisposed()||!enabled()) {map.dispose();finish(false);return;}
     if(!hasImageSize(map.image,512,512)){map.dispose();finish(false);return;}
     const targets=materials.filter(m=>m?.map===color&&!m.normalMap);
     if(!targets.length){map.dispose();finish(false);return;}
     map.colorSpace=THREE.NoColorSpace;
     map.wrapS=color.wrapS;map.wrapT=color.wrapT;map.repeat.copy(color.repeat);map.offset.copy(color.offset);map.center.copy(color.center);map.rotation=color.rotation;map.flipY=color.flipY;
     map.anisotropy=Math.max(1,Math.min(4,maxAnisotropy));
     map.userData[owner]=true;map.needsUpdate=true;
     worldTextures.add(map);
     for(const m of targets){
       m.userData[owner]=m.normalScale.toArray();m.normalMap=map;m.normalScale.set(strength,strength);
       installSoloFacadeResponse(m,o.surface??'tile');
       m.needsUpdate=true;
     }
     finish(true);
   },()=>finish(false));
 });
}
/** Drop only the optional owned map, leaving all unrelated material state
 * and texture ownership untouched. A fresh High entry can restore it. */
export function retireSoloFacadeNormalDetail(materials:readonly THREE.MeshStandardMaterial[],worldTextures:Set<THREE.Texture>){
 const maps=new Set<THREE.Texture>();
 for(const m of materials){
  if(!m)continue;
  const owned=m.normalMap;const owner=owners.find(key=>owned?.userData[key]===true);if(!owned||!owner)continue;
  retireSoloFacadeResponse(m);
  m.normalMap=null;const before=m.userData[owner];if(Array.isArray(before))m.normalScale.fromArray(before);delete m.userData[owner];m.needsUpdate=true;maps.add(owned);
 }
 for(const map of maps)if(!materials.some(m=>m&&(m.map===map||m.normalMap===map||m.roughnessMap===map))&&worldTextures.delete(map))map.dispose();
}

