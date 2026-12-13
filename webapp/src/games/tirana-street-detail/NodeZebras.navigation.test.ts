import * as T from 'three';
import {test,expect,vi} from 'vitest';
import {CrossingSlopes,CurbBatch,LIP_LEVEL} from '../tirana-neighbourhood/sidewalkLevels';
import type {Decal} from './roadDetailCore.mjs';

vi.mock('../tiranastreets/shared/streetLayout.mjs',()=>({SIDEWALK_HEIGHT:.23}));

function crossing(kerb:string):Decal[]{
 const reserved={x:32,z:0,dx:0,dz:1,length:3.63,half:1.36,kerb};
 return [-2.5,-1.5,-.5,.5,1.5,2.5].map(z=>({
   kind:'node-zebra',node:'source',x:32,z,w:.48,d:2.72,yaw:-Math.PI/2,reserved
 }));
}
function height(geometry:T.BufferGeometry,x:number,z:number){
 const material=new T.MeshBasicMaterial({side:T.DoubleSide});
 const mesh=new T.Mesh(geometry,material);
 const hit=new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0)).intersectObject(mesh)[0];
 material.dispose();return hit?.point.y;
}

test('one reservation lowers both lips across a spatial cell seam and blends into the untouched kerb',()=>{
 const paint=crossing('lowered'),slopes=new CrossingSlopes([],paint);
 for(const side of [-1,1]){
  const base=new T.PlaneGeometry(12,1.88).rotateX(-Math.PI/2).translate(32,.23,side*3.96);
  const geometry=base.toNonIndexed();base.dispose();geometry.computeBoundingBox();
  expect(slopes.candidates(geometry.boundingBox!)).toEqual([paint[0].reserved]);
  const batch=new CurbBatch([20,-6,44,6],3,slopes);
  batch.add(geometry,6,{x:0,z:1/3,bias:0});
  for(const shift of [-.6,.6])expect(height(geometry,32+shift,side*3.25)).toBeCloseTo(LIP_LEVEL,3);
  expect(height(geometry,33.85,side*3.25)).toBeCloseTo(.174,2);
  expect(height(geometry,35,side*3.25)).toBeCloseTo(.23,3);
  geometry.dispose();
 }
});

test('an explicitly raised node retains its existing footway profile',()=>{
 const slopes=new CrossingSlopes([],crossing('raised'));
 expect(slopes.candidates(new T.Box3(new T.Vector3(26,0,-5),new T.Vector3(38,1,5)))).toEqual([]);
});
