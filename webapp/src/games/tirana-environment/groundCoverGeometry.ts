import {refineSurface} from '../tirana-east/refineSurface';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {drapeGeometry} from '../tirana-east/drapeGeometry';
import {roadSurfaceIndex} from './roadSurfaceCore.mjs';
import {cutChannels,surfaceGeometry} from './riverGeometry';

type Cover = 'grass' | 'plaza';
let grassMask:ReturnType<typeof roadSurfaceIndex>|undefined;
let plazaMask:ReturnType<typeof roadSurfaceIndex>|undefined;

export function groundPavingMask(){
  return grassMask??=roadSurfaceIndex(WORLD.roads,64,{groundOnly:true,includePaving:true});
}

/** Grass yields to pavement; plazas yield to asphalt. Elevated bridge
 * geometry and underground tunnels do not cut holes in the ground cover. */
export function groundCoverGeometry(outline:number[][],kind:Cover){
  const cut=kind==='grass'
    ? groundPavingMask()
    : (plazaMask??=roadSurfaceIndex(WORLD.roads,64,{groundOnly:true}));
  const pieces=cutChannels(outline).flatMap(rings=>cut(rings));
  const geometries=pieces
    .filter(rings=>rings[0]?.length>=3)
    .map(rings=>drapeGeometry(surfaceGeometry(rings,kind==='grass' ? .034 : .052),3));
  if(!geometries.length)return;
  if(geometries.length===1)return refineSurface(geometries[0]);
  // One draw per source surface, even when road subtraction creates fragments.
  const joined=mergeGeometries(geometries,false);
  geometries.forEach(g=>g.dispose());
  return joined?refineSurface(joined):undefined;
}
