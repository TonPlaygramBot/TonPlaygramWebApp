import {describe,expect,it} from 'vitest';
import {Box3,Vector3} from 'three';
import {WORLD as streets} from '../tiranastreets/shared/world.mjs';
import {WORLD as november} from '../tiranastreets-november/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {REFERENCE_BUILDINGS} from './profiles.mjs';
import {facadeEdges} from './sourceCore.mjs';
import {shallvaretFacadeEdge} from './ShallvaretFacadeDetails';

describe('Shallvaret residential frontage',()=>{
 for(const [profile,world] of Object.entries({streets,november})){
  it('owns one verified façade in '+profile+' without displacing street life',()=>{
   const id='405309558';
   const b=world.buildings.find(record=>record.id===id)!;
   expect(b.h).toBe(9);
   expect(facadeEdges(b.p).filter(shallvaretFacadeEdge)).toHaveLength(1);
   expect(REFERENCE_BUILDINGS[id]).toMatchObject({streetLifeCompatible:true,photo:null});
   const renderer=new ReferenceFacades(world,new Set([id]));
   try{
    expect(renderer.group.children).toHaveLength(1);
    const building=renderer.group.children[0];
    expect(building.userData.osmWay).toBe(id);
    expect(building.children.length).toBeGreaterThan(5);
    expect(building.children.length).toBeLessThan(20);
    const bounds=new Box3().setFromObject(building).getSize(new Vector3());
    expect(bounds.y).toBeCloseTo(9,1);
   }finally{renderer.dispose();}
  });
 }
});
