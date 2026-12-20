import {insideRing} from './surfaceCore.mjs';

// Both draw layers stay below the lowest standing root datum (0.009 m)
// on this flat urban surface, while remaining above the terrain plane.
export const SQUARE_CONTACT_BASE_Y=.003;
export const SQUARE_CONTACT_STONE_Y=.006;

export function isSquarePavingPolygon(square:{x:number;z:number}|undefined,ring:number[][]){
  return !!square&&insideRing([square.x,square.z],ring);
}

export const SQUARE_CONTACT_PATH_Y=.004;
export const SQUARE_CONTACT_PATH_DETAIL_Y=.005;

type WorldSquare={landmarks?:{id:string;x:number;z:number}[];areas?:number[][][]};
type SquareSlabs={ring:number[][];bounds:[number,number,number,number]};
export function squareSlabAreas(world:WorldSquare){
  const square=world.landmarks?.find(site=>site.id==='square');
  return (world.areas||[]).filter(ring=>isSquarePavingPolygon(square,ring));
}

export function squarePathContact(world:WorldSquare){
  const areas=squareSlabAreas(world).map<SquareSlabs>(ring=>({ring,bounds:[
    Math.min(...ring.map(p=>p[0])),Math.min(...ring.map(p=>p[1])),
    Math.max(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[1]))
  ]}));
  return (road:{walk?:boolean;bridge?:boolean;tunnel?:boolean;layer?:number},ring:number[][])=>{
    // Do not flatten a curb, a carriageway or a path crossing the plaza edge.
    if(!road.walk||road.bridge||road.tunnel||road.layer||ring.length<3)return false;
    return areas.some(({ring:plaza,bounds:[minX,minZ,maxX,maxZ]})=>
      ring.every(([x,z])=>x>minX&&x<maxX&&z>minZ&&z<maxZ)&&
      ring.every(([x,z],i)=>{
        const next=ring[(i+1)%ring.length];
        return insideRing([x,z],plaza)&&insideRing([(x+next[0])/2,(z+next[1])/2],plaza);
      }));
  };
}
