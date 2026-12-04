import assert from 'node:assert/strict';
import {WORLD as racing} from '../src/games/tiranastreets/shared/world.mjs';
import {WORLD as streets} from '../src/games/tiranastreets-november/shared/world.mjs';
import {corridorRoadMaterialId as material,baseCorridorRoadMaterialId as prior} from '../src/games/tirana-neighbourhood/streetCorridorMaterial.mjs';
function audit({roads}){
 let nw=0,sw=0,m=0,unchanged=0;const cells=new Set(),names=new Set(),byPalette={};
 for(const r of roads){
  const a=prior(r),b=material(r);
  assert.equal(material(r,true),prior(r,true),'sidewalk changed');
  if(a===b){unchanged++;continue;}
  assert.equal(a,0,'authored surface overwritten');
  assert.ok(!r.bridge&&!r.tunnel&&!r.walk&&!r.cycle&&!Number(r.layer));
  assert.ok(!['no','private'].includes(r.access)&&!['no','private'].includes(r.motorVehicle));
  const x=(r.a[0]+r.b[0])/2,z=(r.a[1]+r.b[1])/2;
  assert.ok(x<-1400);
  if(z<400)nw++;else sw++;
  if(r.name)names.add(r.name);
  cells.add(Math.floor(x/500)+':'+Math.floor(z/500));
  m+=Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1]);
  byPalette[b]=(byPalette[b]||0)+1;
 }
 return {nw,sw,total:nw+sw,unchanged,metres:Math.round(m),cells:cells.size,namedLabels:names.size,byPalette};
}
const a=audit(racing),b=audit(streets);assert.deepEqual(a,b);assert.ok(a.nw>=400&&a.sw>=1800);
console.log(JSON.stringify(a,null,2));
