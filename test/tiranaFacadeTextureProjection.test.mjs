import test from 'node:test';
import assert from 'node:assert/strict';
import {buildingSurfaceUV,facadeTextureUV,facadeTextureVariant} from '../webapp/src/games/tirana-environment/buildingSurfaceUV.mjs';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} not near ${b}`);

test('diagonal and cardinal source walls retain the same material repeat per metre',()=>{
 const variant=facadeTextureVariant('46571','city-apartment');
 for(const angle of [0,.17,Math.PI/4,Math.PI/2,Math.PI]){
  const nx=Math.cos(angle),nz=Math.sin(angle);
  const a=facadeTextureUV(110,3,-95,nx,0,nz,5,variant);
  const b=facadeTextureUV(110-5*nz,8,-95+5*nx,nx,0,nz,5,variant);
  near(b[0]-a[0],variant.scale);
  near(b[1]-a[1],variant.scale);
 }
});

test('neighbouring source IDs decorrelate tiled decorative scans without a different material',()=>{
 const a=facadeTextureVariant('172234177','city-retail');
 const b=facadeTextureVariant('172234178','city-retail');
 assert.deepEqual(a,facadeTextureVariant('172234177','city-retail'));
 assert.equal(a.scale,b.scale);
 assert.notDeepEqual([a.u,a.v],[b.u,b.v]);
 assert.equal(facadeTextureVariant('protected',null),null);
});

test('unedited caps, special shell callers and other surfaces retain prior UV projections',()=>{
 const v=facadeTextureVariant('42','city-neutral');
 assert.deepEqual(facadeTextureUV(10,8,15,0,1,0,4,v),buildingSurfaceUV(10,8,15,0,1,0,4));
 assert.deepEqual(facadeTextureUV(10,8,15,1,0,0,2.2,null),buildingSurfaceUV(10,8,15,1,0,0,2.2));
 assert.deepEqual(facadeTextureUV(10,8,15,0,1,0,5),[2,3]);
});
