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
