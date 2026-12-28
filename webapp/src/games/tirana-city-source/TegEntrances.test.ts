// @vitest-environment node
import {expect,test} from 'vitest';
import {landmarkDetails} from './LandmarkDetails';
import {LANDMARK_DATA} from './landmarkData.mjs';
import {LANDMARK_PROFILES} from './landmarkCatalog.mjs';
import {facadeEdges} from './sourceCore.mjs';

const mall=LANDMARK_DATA.buildings.find(b=>b.id==='293898197')!;
function details(p:number[][]){
 const edges=facadeEdges(p);
 const leaves:number[][]=[],fins:string[]=[];
 landmarkDetails(LANDMARK_PROFILES[mall.id],edges,mall.h,(_,g)=>g.dispose(),()=>{},
  (e,color,u,_y,w,h)=>{
   if(w===.16&&h===mall.h-.3)fins.push([e.a,u].join(':'));
   if(color!==0x294756)return;
   expect(u-w/2).toBeGreaterThanOrEqual(-1e-6);
   expect(u+w/2).toBeLessThanOrEqual(e.length+1e-6);
   leaves.push(u<1?e.a:e.b);
  },{x:0,z:0});
 expect(new Set(fins).size).toBe(fins.length);
 expect(fins.length).toBeGreaterThan(0);
 return leaves;
}
test('TEG door leaves meet at three mapped vertices and skip a moved entrance',()=>{
 const leaves=details(mall.p);
 expect(leaves).toHaveLength(6);
 for(const i of [17,29,87])expect(leaves.filter(p=>p===mall.p[i])).toHaveLength(2);
 expect(details(mall.p.map((p,i)=>i===29?[p[0]+.2,p[1]]:p))).toHaveLength(4);
});
