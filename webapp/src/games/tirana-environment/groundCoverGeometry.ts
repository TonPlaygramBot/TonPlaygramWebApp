import {fitSquareRelief,SQUARE_CONTACT_BASE_Y} from './squarePavingContact';
import {refineSurface} from '../tirana-east/refineSurface';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {drapeGeometry} from '../tirana-east/drapeGeometry';
import {cityRoadMasks} from './cityRoadMasks';
import {cutChannels,surfaceGeometry} from './riverGeometry';

type Cover = 'grass' | 'plaza';

export function groundPavingMask(){
  return cityRoadMasks().grass;
}

/** Grass yields to pavement; plazas yield to asphalt. Elevated bridge
 * geometry and underground tunnels do not cut holes in the ground cover. */
export function groundCoverGeometry(outline:number[][],kind:Cover,plazaY=.052,presentationMask?:(polygon:number[][][])=>number[][][][]){
  const cut=cityRoadMasks()[kind];
  const dry=cutChannels(outline).flatMap(rings=>cut(rings));
  const pieces=presentationMask?dry.flatMap(presentationMask):dry;
  const geometries=pieces
    .filter(rings=>rings[0]?.length>=3)
    .map(rings=>drapeGeometry(surfaceGeometry(rings,kind==='grass' ? .034 : plazaY),3));
  if(!geometries.length)return;
  const fit=kind==='plaza'&&presentationMask&&plazaY===SQUARE_CONTACT_BASE_Y
    ? (g:typeof geometries[number])=>fitSquareRelief(g,plazaY)
    : refineSurface;
  if(geometries.length===1)return fit(geometries[0]);
  // One draw per source surface, even when road subtraction creates fragments.
  const joined=mergeGeometries(geometries,false);
  geometries.forEach(g=>g.dispose());
  return joined?fit(joined):undefined;
}
