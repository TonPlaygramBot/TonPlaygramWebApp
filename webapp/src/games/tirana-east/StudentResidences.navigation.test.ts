import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {CAMPUS_IDS,housingProfile} from './housingCore.mjs';
import {housingGeometry} from './HousingDetails';
import {studentEntrance,residenceNumber} from './studentResidences';

it('places one entrance on the surveyed wall and keeps all 21 residence meshes mergeable',()=>{
 const blocks=WORLD.buildings.filter(b=>CAMPUS_IDS.has(String(b.id)));
 expect(blocks).toHaveLength(21);
 const surveyed:string[]=[];
 for(const b of blocks){
  const geometry=housingGeometry(b);
  const position=geometry.getAttribute('position');
  expect(position.count).toBeGreaterThan(0);
  for(const key of ['normal','color'])expect(geometry.getAttribute(key).count).toBe(position.count);
  geometry.computeBoundingSphere();
  expect(Number.isFinite(geometry.boundingSphere?.radius)).toBe(true);
  const entrance=studentEntrance(b.id,facadeEdges(b.p));
  if(entrance){
   surveyed.push(b.name);
   const {x,z,yaw}=entrance;
   const sign=residenceNumber(b.name)!;
   // The number is the last part of the merged mesh. Its center projects
   // to the mapped node, on the outward edge of the existing canopy.
   const i=position.count-sign.getAttribute('position').count;
   expect((position.getX(i)+position.getX(i+2))/2).toBeCloseTo(x+1.565*Math.sin(yaw),3);
   expect((position.getZ(i)+position.getZ(i+2))/2).toBeCloseTo(z+1.565*Math.cos(yaw),3);
   const changed=b.p.map(([u,v]:number[])=>[u+.01,v]);
   expect(studentEntrance(b.id,facadeEdges(changed))).toBeUndefined();
   sign.dispose();
  }
  if(b.name==='Godina 16')expect(housingProfile(b)?.colour).toBe(0xf0efea);
  geometry.dispose();
 }
 expect(surveyed.sort()).toEqual(['Godina 2','Godina 3','Godina 28','Godina 18',
  'Godina 9 / Godina 10','Godina 20 / Godina 21','Godina 22 / Godina 23'].sort());
});
