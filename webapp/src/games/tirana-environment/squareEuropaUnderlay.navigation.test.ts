import clipping,{type MultiPolygon,type Polygon} from 'polygon-clipping';
import * as T from 'three';
import {expect,test} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {cityRoadMasks} from './cityRoadMasks';
import {cutChannels} from './riverGeometry';
import {polygonHas} from './surfaceCore.mjs';
import {europaUnderlayMask,hasCompleteParkSurface,squareGreenSurfaces} from './squareGreenSurfaces';

const area=(mp:MultiPolygon)=>mp.reduce((sum,p)=>sum+p.reduce((s,r,i)=>s+(i?-1:1)*Math.abs(r.reduce(
  (n,[x,z],j)=>n+x*r[(j+1)%r.length][1]-z*r[(j+1)%r.length][0],0))/2,0),0);
const union=(polygons:MultiPolygon)=>polygons.length?clipping.union(...polygons):[];

test('lower park vegetation yields only to actual emitted Europa lawn, preserving exterior surface',()=>{
 const mapped=squareGreenSurfaces(WORLD);
 expect(mapped.failures).toEqual([]);
 const lawn=union(squareGreenSurfaces(WORLD,[],true).polygons as MultiPolygon);
 const mask=europaUnderlayMask(mapped.polygons as MultiPolygon)!;
 expect(mask).toBeDefined();
 const before=WORLD.parks.filter(mask.overlaps).flatMap(r=>cutChannels(r).flatMap(cityRoadMasks().grass)) as MultiPolygon;
 let overlap=0,retainedOverlap=0,outsideLoss=0;
 const onEdge=(point:number[],polygon:Polygon)=>polygon.some(r=>r.some((a,i)=>{
  const b=r[(i+1)%r.length],dx=b[0]-a[0],dz=b[1]-a[1],d=dx*dx+dz*dz;
  const u=d?Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dz)/d)):0;
  return Math.hypot(point[0]-a[0]-dx*u,point[1]-a[1]-dz*u)<1e-7;
 }));
 // Each source fragment is an independent render owner. Combining all
 // coincident boundaries in one giant union can fail the sweep unnecessarily.
 for(const p of before){
  const after=mask.cut(p) as MultiPolygon,covered=clipping.intersection(p,lawn);
  overlap+=area(covered);
  retainedOverlap+=area(clipping.intersection(after,lawn));
  // Some coincident edges are below the sweep's floating-point tolerance;
  // test the returned vertices/midpoints without another polygon subtraction.
  for(const q of after)for(const r of q)for(let i=0;i<r.length;i++){
   const a=r[i],b=r[(i+1)%r.length];
   for(const point of [a,[(a[0]+b[0])/2,(a[1]+b[1])/2]])
    expect(polygonHas(point,p)||onEdge(point,p)).toBe(true);
  }
  outsideLoss+=Math.abs(area([p])-area(after)-area(covered));
 }
 expect(overlap).toBeGreaterThan(2000);
 expect(retainedOverlap).toBeCloseTo(0,7);
 expect(outsideLoss).toBeCloseTo(0,7);
});

test('missing upper geometry and unrelated lower surface retain fallback, including incomplete triangles',()=>{
 expect(europaUnderlayMask([])).toBeUndefined();
 const mapped=squareGreenSurfaces(WORLD,[],true).polygons as MultiPolygon;
 const mask=europaUnderlayMask(mapped)!;
 const outside=[[[1000,1000],[1001,1000],[1001,1001],[1000,1000]]] as Polygon;
 expect(mask.cut(outside)[0]).toBe(outside);
 const p=mapped[0];
 const shape=new T.Shape(p[0].map(([x,z])=>new T.Vector2(x,-z)));
 for(const h of p.slice(1))shape.holes.push(new T.Path(h.map(([x,z])=>new T.Vector2(x,-z))));
 const geometry=new T.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,.112,0);
 expect(hasCompleteParkSurface(p,geometry)).toBe(true);
 const empty=new T.BufferGeometry();
 expect(hasCompleteParkSurface(p,empty)).toBe(false);
 const index=geometry.index!;
 geometry.setIndex(Array.from(index.array).slice(0,index.count-3));
 expect(hasCompleteParkSurface(p,geometry)).toBe(false);
 geometry.dispose();empty.dispose();
});
