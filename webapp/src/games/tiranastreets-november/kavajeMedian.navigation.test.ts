import {expect,it} from 'vitest';
import {BufferGeometry,Float32BufferAttribute,InstancedMesh,Matrix4,Uint8BufferAttribute,Vector3} from 'three';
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
 const r=new KavajeMedianRail(), batch=r.group.children[0] as InstancedMesh,eye={x:-1050,z:97};
 try{
  r.update({raisedPavingAt:()=>undefined},eye);expect(batch.count).toBe(0);
  const expectedPosts=new Set(KAVAJE_MEDIAN_RAILS.flatMap(panel=>panel.map(p=>p.join(','))));
  expect(expectedPosts.size).toBeLessThan(KAVAJE_MEDIAN_RAILS.length*2);
  r.update({raisedPavingAt:()=>g},eye);
  expect(batch.count).toBe(KAVAJE_MEDIAN_RAILS.length*4+expectedPosts.size);
  const matrix=new Matrix4(),size=new Vector3(),position=new Vector3();
  const actualPosts:string[]=[];
  for(let i=0;i<batch.count;i++){
   batch.getMatrixAt(i,matrix);
   size.setFromMatrixScale(matrix);
   if(Math.abs(size.x-.058)>1e-6)continue;
   position.setFromMatrixPosition(matrix);
   actualPosts.push([position.x,position.z].map(v=>v.toFixed(3)).join(','));
  }
  expect(actualPosts.sort()).toEqual([...expectedPosts].map(p=>p.split(',').map(v=>Number(v).toFixed(3)).join(',')).sort());

  // When a neighbouring panel has not streamed in, the visible panel still
  // retains the post at the shared point, without a ghost panel or post.
  const panelIndex=KAVAJE_MEDIAN_RAILS.findIndex(([a,b],i)=>{
   const next=KAVAJE_MEDIAN_RAILS[i+1];return !!next&&b.join(',')===next[0].join(',')&&a.join(',')!==next[1].join(',');
  });
  expect(panelIndex).toBeGreaterThanOrEqual(0);
  const [first,join]=KAVAJE_MEDIAN_RAILS[panelIndex];
  const loaded=new Set([first.join(','),join.join(',')]);
  r.update({raisedPavingAt:(x,z)=>loaded.has([x,z].join(','))?g:undefined},eye);
  expect(batch.count).toBe(6);
  r.update({raisedPavingAt:()=>g},eye);
  expect(batch.count).toBe(KAVAJE_MEDIAN_RAILS.length*4+expectedPosts.size);
  r.update({raisedPavingAt:()=>undefined},eye);expect(batch.count).toBe(0);
 }finally{r.dispose();g.dispose();}
});
