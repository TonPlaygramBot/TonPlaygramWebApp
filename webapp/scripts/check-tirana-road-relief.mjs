import assert from 'node:assert/strict';
import {WORLD as streets} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../src/games/tiranastreets/shared/world.mjs';
import {roadRing} from '../src/games/tirana-environment/roadSurfaceCore.mjs';
import {urbanReliefHeight} from '../src/games/tirana-east/urbanReliefCandidate.mjs';
import {urbanRoadReliefTriangles,isRoadReliefCandidate} from '../src/games/tirana-east/urbanRoadRelief.mjs';

function areaXZ(ring){const [x,z]=ring[0];let sum=0;for(let i=1;i+1<ring.length;i++){
 const [a,b]=ring[i],[c,d]=ring[i+1];sum+=(a-x)*(d-z)-(b-z)*(c-x);
}return sum/2;}
function check(world){
 const stats={records:world.roads.length,projected:0,protectedDeckOrLayer:0,triangles:0,nominalTriangles:0,maxError:0,maxAreaError:0};
 for(const road of world.roads){
  if(!isRoadReliefCandidate(road)){
   if(road.bridge||road.tunnel||Number(road.layer))stats.protectedDeckOrLayer++;
   assert.equal(urbanRoadReliefTriangles(road).next().done,true);
   continue;
  }
  const ring=roadRing(road);
  if(!ring)continue;
  stats.projected++;stats.nominalTriangles+=2;
  let area=0;
  for(const triangle of urbanRoadReliefTriangles(road)){
   stats.triangles++;
   const signed=areaXZ(triangle.map(([x,,z])=>[x,z]));
   assert.ok(signed<0,'upward object-space normal expected');
   area-=signed;
   // Interpolate interior and edge points actually rendered by the GPU;
   // checking vertices alone cannot detect a triangle spanning a terrain ridge.
   for(const w of [[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.15,.65,.20]]){
    const [x,y,z]=[0,1,2].map(axis=>triangle.reduce((s,p,i)=>s+w[i]*p[axis],0));
    stats.maxError=Math.max(stats.maxError,Math.abs(y-.09-urbanReliefHeight(x,z)));
   }
  }
  stats.maxAreaError=Math.max(stats.maxAreaError,Math.abs(area-Math.abs(areaXZ(ring))));
 }
 assert.ok(stats.projected>60_000);
 assert.ok(stats.protectedDeckOrLayer>50);
 assert.ok(stats.maxError<1e-7,JSON.stringify(stats));
 assert.ok(stats.maxAreaError<1e-6,JSON.stringify(stats));
 return stats;
}
const frozen={a:[0,0],b:[100,185],w:7};
for(const road of [{...frozen,bridge:true},{...frozen,tags:{tunnel:'yes'}},{...frozen,layer:'-1'},{...frozen,a:[NaN,0]}]){
 assert.equal(urbanRoadReliefTriangles(road).next().done,true);
}
assert.throws(()=>urbanRoadReliefTriangles(frozen,Infinity).next(),RangeError);
const a=check(streets),b=check(racing); assert.deepEqual(a,b);
console.log(JSON.stringify({streets:a,racing:b},null,2));
