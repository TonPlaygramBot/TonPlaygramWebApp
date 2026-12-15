import * as T from 'three';
import polygonClipping from 'polygon-clipping';
import {HYDROGRAPHY} from './hydrography.mjs';

export type WaterPath = {id: string; line: number[][]; width: number; lana?: boolean};
export const WATER_LEVEL = -2.85;
export const BED_LEVEL = -3.35;
export const BANK_LEVEL = .025;
import {BANK_WIDTH, riverDisplayProfile} from './riverShapeCore.mjs';
export {BANK_WIDTH};

export const WATER_PATHS: WaterPath[] = HYDROGRAPHY.paths;
export const {offsetRiver,riverRing}=riverDisplayProfile(WATER_PATHS);
export const CHANNEL_RINGS = WATER_PATHS.map(p => riverRing(p));
const boundsOf = (p: number[][]) => [Math.min(...p.map(v=>v[0])),Math.min(...p.map(v=>v[1])),Math.max(...p.map(v=>v[0])),Math.max(...p.map(v=>v[1]))];
const channelBounds = CHANNEL_RINGS.map(boundsOf);

/** Used for the base ground AND every overlaid park/paving surface. */
export function cutChannels(polygon: number[][], holes: number[][][] = []) {
  const box = boundsOf(polygon);
  const cuts = CHANNEL_RINGS.filter((_,i) => {
    const b=channelBounds[i];return b[0]<=box[2] && b[2]>=box[0] && b[1]<=box[3] && b[3]>=box[1];
  });
  if(!cuts.length)return [[polygon,...holes]];
  try{return polygonClipping.difference([polygon,...holes] as any,...cuts.map(p=>[p]) as any) as number[][][][];}
  catch{
    // Cell clipping can leave 1e-16 m seam coordinates. Snap only on numeric
    // sweep failure; the millimetre grid is far below the source's accuracy.
    const snap=(ring:number[][])=>ring.map(p=>p.map(n=>Math.round(n*1000)/1000));
    return polygonClipping.difference([polygon,...holes].map(snap) as any,...cuts.map(p=>[snap(p)]) as any) as number[][][][];
  }
}
export function surfaceGeometry(rings: number[][][], y: number, metres = 3) {
  const shape = new T.Shape(rings[0].map(p=>new T.Vector2(p[0],-p[1])));
  for (const hole of rings.slice(1)) shape.holes.push(new T.Path(hole.map(p=>new T.Vector2(p[0],-p[1]))));
  const geometry = new T.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,y,0);
  const p=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
  for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/metres,p.getZ(i)/metres);
  return geometry;
}
// A single 1.1 km source segment used to produce long sliver triangles
// across the relief grid. Split *along* each mapped span, interpolating the
// original miter instead of recomputing it at the additional vertices.
export function riverStations(path:WaterPath,origin=0) {
  const points:{i:number;t:number;distance:number}[]=[];
  let start=origin;
  for(let i=1;i<path.line.length;i++){
    const a=path.line[i-1],b=path.line[i];
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const steps=path.lana ? Math.max(1,Math.ceil(length/6)) : 1;
    for(let j=i===1?0:1;j<=steps;j++)points.push({i,t:j/steps,distance:start+length*j/steps});
    start+=length;
  }
  return points;
}

export function bankGeometry(path:WaterPath,inner:number,y0:number,outer:number,y1:number,
  waterLevel?:number,origin=0,cap=false) {
  // Five independently shaded facets on the Lana liner. Keep its original
  // foot, upper shoulder and full slope below the higher of the waterlines.
  const profile=[[inner,y0]],side=Math.sign(outer-inner);
  if(cap && path.lana && Math.abs(outer-inner)>1){
    profile.push([outer-side*.26,y1-(y1-y0)*.26/Math.abs(outer-inner)],
      [outer-side*.25,y1+.053],[outer-side*.213,y1+.094],[outer-side*.012,y1+.094]);
  }
  profile.push([outer,y1]);
  const positions:number[]=[],uv:number[]=[],indices:number[]=[];
  const stations=riverStations(path,origin);
  const lines=profile.map(([offset])=>offsetRiver(path.line,offset));
  let across=0;
  for(let k=1;k<profile.length;k++){
    const width=Math.hypot(profile[k][0]-profile[k-1][0],profile[k][1]-profile[k-1][1]);
    const begin=positions.length/3;
    for(const {i,t,distance} of stations){
      const at=positions.length/3;
      for(let j=k-1;j<=k;j++){
        const a=lines[j][i-1],b=lines[j][i];
        positions.push(a[0]+t*(b[0]-a[0]),profile[j][1],a[1]+t*(b[1]-a[1]));
        uv.push(distance/2.5,(across+(j===k?width:0))/2.5);
      }
      if(at!==begin){
        if(side>0)indices.push(at-2,at,at-1,at,at+1,at-1);
        else indices.push(at-2,at-1,at,at,at-1,at+1);
      }
    }
    across+=width;
  }
  const geometry=new T.BufferGeometry();
  if(waterLevel!==undefined)geometry.setAttribute('linerWaterLevel',new T.BufferAttribute(new Float32Array(positions.length/3).fill(waterLevel),1));
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return geometry;
}
