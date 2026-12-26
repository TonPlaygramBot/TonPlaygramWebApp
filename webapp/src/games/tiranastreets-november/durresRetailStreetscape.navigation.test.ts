import {expect,it} from 'vitest';
import {BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute} from 'three';
import {DURRES_RAIL_PANELS,DURRES_RETAIL_TREES,DurresRetailRailings} from './durresRetailStreetscape';
import {pavementHeight} from './shared/streetLayout.mjs';
import {coversCrossing} from '../tirana-street-detail/sharedRoadDetails.mjs';

it('fits a bounded Durrësit block, keeping its mapped crossings clear',()=>{
 expect(DURRES_RETAIL_TREES.length).toBeGreaterThanOrEqual(5);
 expect(DURRES_RAIL_PANELS.length).toBeGreaterThanOrEqual(5);
 expect(new Set(DURRES_RETAIL_TREES.map(t=>t.id)).size).toBe(DURRES_RETAIL_TREES.length);
 for(const {x,z} of DURRES_RETAIL_TREES)expect(pavementHeight(x,z)).toBeGreaterThan(.20);
 for(const [a,b] of DURRES_RAIL_PANELS)expect(coversCrossing([...a],[...b],.35,1.3)).toBe(false);
});
it('places one dimensional railing batch only on streamed sidewalk, then clears it',()=>{
 const g=new BufferGeometry(),y=.23;
 g.setAttribute('position',new Float32BufferAttribute([-471,y,-287,-405,y,-285,-401,y,-237,-471,y,-287,-401,y,-237,-473,y,-235],3));
 g.setAttribute('corridorMaterial',new Uint8BufferAttribute([36,0,36,0,36,0,36,0,36,0,36,0],2));
 const layer=new DurresRetailRailings(),mesh=layer.group.children[0] as {count:number};
 try{
  layer.update({raisedPavingAt:()=>undefined},{x:-465,z:-272});expect(mesh.count).toBe(0);
  layer.update({raisedPavingAt:()=>g},{x:-465,z:-272});expect(mesh.count).toBeGreaterThan(0);
  layer.update({raisedPavingAt:()=>undefined},{x:-465,z:-272});expect(mesh.count).toBe(0);
 }finally{g.dispose();layer.dispose();}
});
