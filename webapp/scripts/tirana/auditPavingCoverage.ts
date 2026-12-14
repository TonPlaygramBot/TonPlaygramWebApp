// Run from webapp with ./node_modules/.bin/vite-node scripts/tirana/auditPavingCoverage.ts
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {signedArea, splitRoadCells, roadBendCaps, type Polygon} from '../../src/games/tirana-environment/roadSurfaceCore.mjs';
import {PavingMasks,PavingPartition} from '../../src/games/tirana-environment/pavingPartition';
import {pavingDonors} from '../../src/games/tirana-environment/roadSurfaceRegistry';

function area(p:Polygon) {
  return Math.abs(signedArea(p[0]))-p.slice(1).reduce((sum,hole)=>sum+Math.abs(signedArea(hole)),0);
}
// A second pass over the emitted polygons checks that applying
// the same exclusions again would not remove more paving.
function overlap(p:Polygon,index:PavingMasks) {
  return Math.max(0,area(p)-index.cut(p).reduce((s,part)=>s+area(part),0));
}
const stats=()=>({inCount:0,outCount:0,groundCuts:0,sharedCuts:0,inputArea:0,underBuildings:0,duplicateArea:0,outputArea:0,
  residualOverlap:0,residualUnderBuildings:0});
const counts={sidewalk:stats(),path:stats(),apron:stats()};
const buildings=new PavingMasks();
for(const b of WORLD.buildings)buildings.addBuilding(b);
const bends=roadBendCaps(WORLD.roads),cells=splitRoadCells(WORLD.roads,240,bends);
let groundCells=0,sharedCells=0;
for(const cell of cells.values()){
  const seen=new PavingMasks(),partition=new PavingPartition(buildings);
  let ground=false,shared=false;
  for(const item of pavingDonors(cell,bends)){
    if(!item)continue;
    const {polygon,r,raised}=item,s=raised?counts.sidewalk:r.walk?counts.path:counts.apron;
    const input=area(polygon);
    const clearGround=r.walk?input:buildings.cut(polygon).reduce((sum,p)=>sum+area(p),0);
    const output=partition.claim(polygon,!!r.walk);
    let sum=0;
    for(const p of output){
      sum+=area(p);
      const duplicate=overlap(p,seen);
      if(duplicate>.001)console.warn('Residual overlap in cell',cell.key,duplicate,JSON.stringify(p));
      s.residualOverlap+=duplicate;
      if(!r.walk)s.residualUnderBuildings+=overlap(p,buildings);
      seen.add(p);
    }
    if(!Number.isFinite(sum+input+clearGround)||sum>clearGround+.001||clearGround>input+.001)
      throw new Error(`Paving area changed unexpectedly in cell ${cell.key}`);
    if(clearGround<input-.01){s.groundCuts++;ground=true;}
    if(sum<clearGround-.01){s.sharedCuts++;shared=true;}
    s.inCount++;s.outCount+=output.length;s.inputArea+=input;s.outputArea+=sum;
    s.underBuildings+=input-clearGround;s.duplicateArea+=clearGround-sum;
  }
  if(ground)groundCells++;
  if(shared)sharedCells++;
}
console.log(JSON.stringify({cells:cells.size,groundCells,sharedCells,counts},null,2));
