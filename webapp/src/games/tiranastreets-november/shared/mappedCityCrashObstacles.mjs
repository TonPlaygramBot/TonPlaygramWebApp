import {buildWallCells,wallWorldMask} from '../../tirana-environment/perimeterWallCore.mjs';
import {CLIPPED_WALL_PANELS} from '../../tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../../tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {CANOPY_TREES} from '../../tirana-street-life/canopyRegistry.mjs';
import {withKavajeCanopy} from '../../tirana-street-life/kavajeCanopy.mjs';
import {MAPPED_TREES} from '../../tirana-city-source/registry.mjs';
import {keepSquareTree} from '../../tirana-environment/publicRealmCore.mjs';
import {pointInUrbanBounds} from '../../tiranastreets/shared/urbanBounds.mjs';

const fence=new Set(['metal-rail','wire-mesh','wood-rail']);
const sourceTrees=new Set(MAPPED_TREES.map(t=>t.id));
const grid=40,cache=new WeakMap();

export function railCrashFootprint(panel){
 const [ax,az]=panel.a,[bx,bz]=panel.b,w=Math.min(.20,panel.depth)*.5;
 const length=Math.hypot(bx-ax,bz-az);
 if(!(w>0&&length>.3))return null;
 const dx=-(bz-az)/length*w,dz=(bx-ax)/length*w;
 return {id:'mapped-rail:'+panel.id+':'+panel.edgeIndex+':'+ax+':'+az,kind:'railing',
  p:[[ax+dx,az+dz],[bx+dx,bz+dz],[bx-dx,bz-dz],[ax-dx,az-dz]]};
}

export function mappedCityCrashObstacles(world){
 const rows=[];
 // Reuse the same post-clip rows as the visual wall layer; do not fill gates or join segments.
 for(const panels of buildWallCells([...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS],world,undefined,{preclipped:true}).values()){
  for(const p of panels)if(fence.has(p.style)&&p.height>=.55){
   const shape=railCrashFootprint(p);if(shape)rows.push(shape);
  }
 }
 const clear=wallWorldMask(world);
 for(const t of CANOPY_TREES.map(withKavajeCanopy)){
  if(!sourceTrees.has(t.id)||!keepSquareTree(t)||!pointInUrbanBounds(t,Math.max(1,t.crown/2)))continue;
  if(![t.x,t.z,t.crown,t.height].every(Number.isFinite)||t.crown<=0||t.height<=0)continue;
  const r=Math.min(.33,Math.max(.11,t.crown*.035));
  // Entire small trunk clearance must be clear of roads, buildings, paths and water.
  if(!clear([t.x-r,t.z],[t.x+r,t.z],r*2))continue;
  rows.push({id:'mapped-tree:'+t.id,kind:'tree',
    p:Array.from({length:8},(_,i)=>[t.x+Math.cos(i*Math.PI/4)*r,t.z+Math.sin(i*Math.PI/4)*r])});
 }
 return rows;
}
export function cityCrashObstaclesNear(world,x,z,radius){
 if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(radius)||radius<=0)return [];
 let cells=cache.get(world);
 if(!cells){
  cells=new Map();cache.set(world,cells);
  for(const p of mappedCityCrashObstacles(world)){
   const xs=p.p.map(v=>v[0]),zs=p.p.map(v=>v[1]);
   for(let gx=Math.floor(Math.min(...xs)/grid);gx<=Math.floor(Math.max(...xs)/grid);gx++)
    for(let gz=Math.floor(Math.min(...zs)/grid);gz<=Math.floor(Math.max(...zs)/grid);gz++){
     const key=gx+','+gz,next=cells.get(key)||[];next.push(p);cells.set(key,next);
    }
  }
 }
 const seen=new Set();
 for(let gx=Math.floor((x-radius)/grid);gx<=Math.floor((x+radius)/grid);gx++)
  for(let gz=Math.floor((z-radius)/grid);gz<=Math.floor((z+radius)/grid);gz++)
   for(const p of cells.get(gx+','+gz)||[])seen.add(p);
 return [...seen];
}
