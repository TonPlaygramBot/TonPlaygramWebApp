import test from 'node:test';
import assert from 'node:assert/strict';
import {elevation,TRAVEL_BOUNDS} from '../webapp/src/games/tirana-east/terrainCore.mjs';
import {cityAltitude} from '../webapp/src/games/tirana-east/cityTerrain.mjs';
import {TERRAIN} from '../webapp/src/games/tirana-east/terrainData.mjs';
import {HORIZON_MARGIN,regionalRings} from '../webapp/src/games/tirana-region/horizonCore.mjs';

const {positions:p,indices,fullCount,relief}=regionalRings();
const [west,north,east,south]=TRAVEL_BOUNDS;
const area=TERRAIN.grids[0];

test('skyline samples the archived DEM and the city apron, leaving all playable streets clear',()=>{
  assert.equal(relief.length/4,p.length/3);
  assert.ok(indices instanceof Uint16Array);
  assert.ok(p.byteLength+relief.byteLength+indices.byteLength<700000);
  assert.ok(fullCount/3<=44000);
  assert.ok((indices.length-fullCount)/3<=11500);
  for(let k=0;k<p.length;k+=3){
    const x=p[k],h=p[k+1],z=p[k+2];
    assert.ok(x>=area.x&&x<=area.x+(area.nx-1)*area.step);
    assert.ok(z>=area.z&&z<=area.z+(area.nz-1)*area.step);
    const clearance=Math.max(west-x,x-east,north-z,z-south);
    assert.ok(clearance>=HORIZON_MARGIN);
    assert.equal(h,Math.fround(clearance===HORIZON_MARGIN?cityAltitude(x,z):elevation(x,z)));
  }
  for(let k=0;k<indices.length;k+=3){
    const a=indices[k]*3,b=indices[k+1]*3,c=indices[k+2]*3;
    // Each triangle must be entirely outside at least one boundary half-plane.
    assert.ok(Math.min(p[a],p[b],p[c])>=east+HORIZON_MARGIN ||
      Math.max(p[a],p[b],p[c])<=west-HORIZON_MARGIN ||
      Math.min(p[a+2],p[b+2],p[c+2])>=south+HORIZON_MARGIN ||
      Math.max(p[a+2],p[b+2],p[c+2])<=north-HORIZON_MARGIN);
  }
});

// Trace a vertical section through the rendered triangle edges. The maximum
// elevation angle should track a dense independent scan, including Dajti.
function crest(x,z,azimuth,battery){
  const dx=Math.sin(azimuth*Math.PI/180),dz=-Math.cos(azimuth*Math.PI/180);
  const eye=cityAltitude(x,z)+1.68;
  let mesh=-Infinity,dem=-Infinity;
  for(let r=20;;r+=20){
    const X=x+dx*r,Z=z+dz*r;
    if(X<area.x||Z<area.z||X>area.x+(area.nx-1)*area.step||Z>area.z+(area.nz-1)*area.step)break;
    if(Math.max(west-X,X-east,north-Z,Z-south)<HORIZON_MARGIN)continue;
    dem=Math.max(dem,(elevation(X,Z)-eye)/r);
  }
  const start=battery?fullCount:0,end=battery?indices.length:fullCount;
  for(let i=start;i<end;i++){
    const a=indices[i]*3,b=indices[i%3===2?i-2:i+1]*3;
    const sideA=(p[a]-x)*dz-(p[a+2]-z)*dx,sideB=(p[b]-x)*dz-(p[b+2]-z)*dx;
    if(sideA*sideB>0||sideA===sideB)continue;
    const t=sideA/(sideA-sideB);
    const distance=(p[a]-x+t*(p[b]-p[a]))*dx+(p[a+2]-z+t*(p[b+2]-p[a+2]))*dz;
    if(distance>0)mesh=Math.max(mesh,(p[a+1]-eye+t*(p[b+1]-p[a+1]))/distance);
  }
  return [Math.atan(mesh)*180/Math.PI,Math.atan(dem)*180/Math.PI];
}

test('Dajti and surrounding hills follow the sampled horizon from both sides of town',t=>{
  for(const battery of [false,true]){
    const errors=[];
    for(const [x,z] of [[0,0],[2150,-1250],[-3100,650]]){
      for(const azimuth of [0,25,47,54,60,65,70,75,80,90,135,180,225,270,315]){
        const [angle,expected]=crest(x,z,azimuth,battery);
        errors.push(Math.abs(angle-expected));
      }
    }
    const mean=errors.reduce((s,v)=>s+v,0)/errors.length;
    t.diagnostic(`Angular error, ${battery?'battery':'full'} mode. Mean ${mean.toFixed(3)}°, max ${Math.max(...errors).toFixed(3)}°`);
    assert.ok(mean<(battery ? .4 : .2));
    assert.ok(Math.max(...errors)<(battery?1.5:1));
  }
});
