import test from 'node:test';
import assert from 'node:assert/strict';
import {GOLF_HOLES} from './golfCore.mjs';
import {GOLF_MAP_DATA,GOLF_MAP_ATTRIBUTION} from './golfMapData.mjs';
function inside(points,x,z){
 let found=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [ax,az]=points[i],[bx,bz]=points[j];
  if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)found=!found;
 }
 return found;
}
test('compact and correctly attributed map slices use the original two lake sources',()=>{
 assert.match(GOLF_MAP_ATTRIBUTION,/OpenStreetMap|Copernicus/);
 assert.equal(GOLF_MAP_DATA['farke-approach'].source,'https://www.openstreetmap.org/way/27594253');
 assert.equal(GOLF_MAP_DATA['artificial-lake-edge'].source,'https://www.openstreetmap.org/way/249196321');
 assert.ok(JSON.stringify(GOLF_MAP_DATA).length<65_000);
 for(const v of Object.values(GOLF_MAP_DATA)){
  assert.ok(v.polygons.some(p=>p.outer.length>=3));
  for(const g of [v.grid,v.far])assert.equal(g.heights.length,g.nx*g.nz);
 }
});
test('fictional tees, cups and playable fairway centerlines do not overwrite sourced lake water',()=>{
 for(const hole of GOLF_HOLES){
  const source=GOLF_MAP_DATA[hole.id];
  for(const point of [hole.tee,hole.cup,...hole.fairway]){
   const actual=source.polygons.some(p=>inside(p.outer,point.x,point.z)&&!p.holes.some(r=>inside(r,point.x,point.z)));
   assert.equal(actual,false,hole.id+' fairway on a mapped lake');
  }
 }
});
