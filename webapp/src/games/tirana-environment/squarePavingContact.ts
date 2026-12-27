import {BufferAttribute,type BufferGeometry} from 'three';
import {refineSurface} from '../tirana-east/refineSurface';
import {alignWalkRelief,WALK_RELIEF_DIRECT_SPAN} from '../tirana-neighbourhood/walkReliefSampling';
import clipping,{type Polygon} from 'polygon-clipping';
import {insideRing} from './surfaceCore.mjs';

// Both draw layers stay below the lowest standing root datum (0.009 m)
// on this flat urban surface, while remaining above the terrain plane.
export const SQUARE_CONTACT_BASE_Y=.003;
export const SQUARE_CONTACT_STONE_Y=.006;

// CityRelief samples altitude at vertices. A triangle spanning the square
// can otherwise hide a player even at 6 mm local height. Limit the span of
// each clip job, then cut along the actual grid edges and diagonals. The
// renderer remains the sole owner of elevation (including its depth pass).
export function fitSquareRelief(geometry:BufferGeometry,level:number){
  alignWalkRelief(refineSurface(geometry,WALK_RELIEF_DIRECT_SPAN),level,level);
  // This flat layer has planar world UVs and one normal. The clipper keeps
  // corners separate for mixed street styles, but here an exact XZ match
  // can share a vertex. Never round across a kerb or a narrow garden gap.
  const p=geometry.getAttribute('position'),index=geometry.index;
  const ids=new Map<string,number>(),corners:number[]=[],indices:number[]=[];
  for(let i=0;i<(index?.count??p.count);i++){
    const vertex=index?index.getX(i):i;
    const key=p.getX(vertex)+','+p.getZ(vertex);
    let id=ids.get(key);
    if(id===undefined){
      id=corners.length;
      corners.push(vertex);
      ids.set(key,id);
    }
    indices.push(id);
  }
  for(const [key,attribute] of Object.entries(geometry.attributes)){
    const n=attribute.itemSize,data=new Float32Array(corners.length*n);
    for(let i=0;i<corners.length;i++){
      for(let j=0;j<n;j++)data[i*n+j]=attribute.array[corners[i]*n+j];
    }
    geometry.setAttribute(key,new BufferAttribute(data,n));
  }
  geometry.setIndex(indices);
  return geometry;
}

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
  type Footway={walk?:boolean;bridge?:boolean;tunnel?:boolean;layer?:number};
  const eligible=(road:Footway)=>road.walk&&!road.bridge&&!road.tunnel&&!road.layer;
  const whole=(road:Footway,ring:number[][])=>{
    // Do not flatten a curb, a carriageway or a path crossing the plaza edge.
    if(!eligible(road)||ring.length<3)return false;
    return areas.some(({ring:plaza,bounds:[minX,minZ,maxX,maxZ]})=>
      ring.every(([x,z])=>x>minX&&x<maxX&&z>minZ&&z<maxZ)&&
      ring.every(([x,z],i)=>{
        const next=ring[(i+1)%ring.length];
        return insideRing([x,z],plaza)&&insideRing([(x+next[0])/2,(z+next[1])/2],plaza);
      }));
  };
  // For a crossing footway keep its exterior polygon at the previous height,
  // and lower only the portion covered by the mapped square. No curb passes
  // this filter. On malformed clipping input fall back to the original path.
  const split=(road:Footway,polygon:number[][][])=>{
    const outer=polygon[0];
    if(!eligible(road)||!outer||outer.length<3)return;
    const west=Math.min(...outer.map(p=>p[0])),east=Math.max(...outer.map(p=>p[0]));
    const north=Math.min(...outer.map(p=>p[1])),south=Math.max(...outer.map(p=>p[1]));
    const cuts=areas.filter(({bounds:[x0,z0,x1,z1]})=>west<x1&&east>x0&&north<z1&&south>z0);
    if(!cuts.length)return;
    try{
      const plaza=cuts.length===1?[cuts[0].ring] as Polygon
        :clipping.union([cuts[0].ring] as Polygon,...cuts.slice(1).map(c=>[c.ring] as Polygon));
      const subject=polygon as Polygon;
      const inside=clipping.intersection(subject,plaza);
      if(!inside.length)return;
      const outside=clipping.difference(subject,plaza);
      if(!outside.length)return [{polygon,inside:true}];
      return [
        ...inside.map(polygon=>({polygon,inside:true})),
        ...outside.map(polygon=>({polygon,inside:false}))
      ];
    }catch{return;}
  };
  return Object.assign(whole,{split});
}
