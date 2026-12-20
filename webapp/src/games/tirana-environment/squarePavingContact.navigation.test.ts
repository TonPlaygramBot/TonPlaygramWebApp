// @vitest-environment node
import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {groundCoverGeometry} from './groundCoverGeometry';
import {SQUARE_CONTACT_BASE_Y,SQUARE_CONTACT_STONE_Y,SQUARE_CONTACT_PATH_Y,
 SQUARE_CONTACT_PATH_DETAIL_Y,squarePathContact,squareSlabAreas} from './squarePavingContact';

it('lowers only fully interior grade-level footways, not boundary paths, streets, bridges or tunnels',()=>{
 const world={landmarks:[{id:'square',x:0,z:0}],areas:[[[-10,-10],[10,-10],[10,10],[-10,10]]]};
 const eligible=squarePathContact(world),path=[[-2,-2],[2,-2],[2,2],[-2,2]];
 expect(eligible({walk:true},path)).toBe(true);
 for(const road of [{walk:false},{walk:true,layer:1},{walk:true,bridge:true},{walk:true,tunnel:true}])expect(eligible(road,path)).toBe(false);
 expect(eligible({walk:true},[[9,1],[12,2],[12,3],[9,4]])).toBe(false);
 expect(eligible({walk:true},[[10,1],[0,2],[0,4]])).toBe(false);
 expect(SQUARE_CONTACT_BASE_Y).toBeLessThan(SQUARE_CONTACT_PATH_Y);
 expect(SQUARE_CONTACT_PATH_Y).toBeLessThan(SQUARE_CONTACT_PATH_DETAIL_Y);
 expect(SQUARE_CONTACT_PATH_DETAIL_Y).toBeLessThan(SQUARE_CONTACT_STONE_Y);
});

it('builds the real mapped plaza base just above terrain and preserves the established default elsewhere',()=>{
 const areas=squareSlabAreas(WORLD);expect(areas).toHaveLength(1);
 const a=groundCoverGeometry(areas[0],'plaza')!,b=groundCoverGeometry(areas[0],'plaza',SQUARE_CONTACT_BASE_Y)!;
 const ax=a.getAttribute('position'),bx=b.getAttribute('position');
 expect(ax.count).toEqual(bx.count);
 for(let i=0;i<ax.count;i+=Math.max(1,Math.floor(ax.count/200))){
  const x=ax.getX(i),z=ax.getZ(i),y=groundHeight(x,z);
  expect(bx.getX(i)).toEqual(x);expect(bx.getZ(i)).toEqual(z);
  expect(ax.getY(i)-y).toBeCloseTo(.052,5);
  expect(bx.getY(i)-y).toBeCloseTo(SQUARE_CONTACT_BASE_Y,5);
 }
 expect(b.getAttribute('uv').array).toEqual(a.getAttribute('uv').array);
 a.dispose();b.dispose();
});

it('splits the real boundary footway without changing its exterior or adding uncovered area',async()=>{
 const {roadRing}=await import('./roadSurfaceCore.mjs');
 const {insideRing}=await import('./surfaceCore.mjs');
 const path=WORLD.roads.find(r=>r.walk&&r.a[0]===25.28&&r.a[1]===-18.16&&r.b[0]===31.21&&r.b[1]===-19)!;
 expect(path).toBeDefined();
 const ring=roadRing(path,path.w,.06)!;
 const contact=squarePathContact(WORLD);
 expect(contact(path,ring)).toBe(false);
 const pieces=contact.split(path,[ring])!;
 const contains=(point:number[],inside:boolean)=>pieces.some(p=>p.inside===inside&&insideRing(point,p.polygon[0])&&!p.polygon.slice(1).some(h=>insideRing(point,h)));
 expect(contains([28.245,-18.58],true)).toBe(true);
 expect(contains([31.08,-19.97],false)).toBe(true);
 const area=(r:number[][])=>Math.abs(r.reduce((sum,a,i)=>{const b=r[(i+1)%r.length];return sum+a[0]*b[1]-b[0]*a[1];},0)/2);
 expect(pieces.reduce((sum,p)=>sum+area(p.polygon[0])-p.polygon.slice(1).reduce((v,r)=>v+area(r),0),0)).toBeCloseTo(area(ring),7);
 expect(contact.split({...path,bridge:true},[ring])).toBeUndefined();
});
