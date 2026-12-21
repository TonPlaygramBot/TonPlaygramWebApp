import {expect,it} from 'vitest';
import {BufferGeometry,Float32BufferAttribute,Uint8BufferAttribute} from 'three';
import {KAVAJE_MEDIAN_TREES,KAVAJE_MEDIAN_RAILS,KavajeMedianRail} from './kavajeMedian';
import {clearRoadSegment,clearStreetPoint} from './shared/streetSafety.mjs';
import {coversCrossing} from '../tirana-street-detail/sharedRoadDetails.mjs';
it('keeps trees and all accepted rails on the existing median between the two lanes',()=>{
 expect(KAVAJE_MEDIAN_TREES.length).toBeGreaterThanOrEqual(3);
 expect(KAVAJE_MEDIAN_RAILS.length).toBeGreaterThanOrEqual(12);
 for(const t of KAVAJE_MEDIAN_TREES)expect(clearStreetPoint(t,.58)).toBe(true);
 for(const [a,b] of KAVAJE_MEDIAN_RAILS){
  expect(clearRoadSegment([...a],[...b],.35)).toBe(true);
  expect(coversCrossing([...a],[...b],.35,1.5)).toBe(false);
 }
});
it('mounts only on original loaded paving and clears when it streams out',()=>{
 const y=.23,g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute([-1130,y,80,-1030,y,80,-1030,y,150,-1130,y,80,-1030,y,150,-1130,y,150],3));
 g.setAttribute('corridorMaterial',new Uint8BufferAttribute([29,0,29,0,29,0,29,0,29,0,29,0],2));
 const r=new KavajeMedianRail(), batch=r.group.children[0] as {count:number},eye={x:-1050,z:97};
 try{
  r.update({raisedPavingAt:()=>undefined},eye);expect(batch.count).toBe(0);
  r.update({raisedPavingAt:()=>g},eye);expect(batch.count).toBe(KAVAJE_MEDIAN_RAILS.length*6);
  r.update({raisedPavingAt:()=>undefined},eye);expect(batch.count).toBe(0);
 }finally{r.dispose();g.dispose();}
});
