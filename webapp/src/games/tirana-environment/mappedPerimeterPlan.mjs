import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {buildWallCells,wallWorldMask} from './perimeterWallCore.mjs';
import {CLIPPED_WALL_PANELS} from './clippedPerimeterWallData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from './mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_RETURN_PANELS} from './mappedResidentialReturnData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from './mappedResidentialFrontageData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from './mappedOrdinaryBoundaryData.mjs';
import {YARD_ENCLOSURES,YARD_HEDGES,YARD_OPENINGS} from './mappedYardEnclosures.mjs';
import {PITCH_FENCES} from './mappedPitchFences.mjs';
import {BOUNDARY_INFILL} from './mappedBoundaryInfill.mjs';
import {BOUNDARY_EXTENSIONS} from './mappedBoundaryExtensions.mjs';

// © OpenStreetMap contributors, ODbL 1.0. Geofabrik Albania 2026-12-12,
// SHA-256 93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf.
// These ways gained fence_type=railing with the same ordered node IDs as
// the September archive. Only the type is transferred. Six ways have moved
// nodes, so retain the project's clipped alignment and estimated heights.
const reviewedRailings=new Set([
  // Dritan Hoxha, 15 October. Version 2 except 1184906110 (version 3).
  1184247133,1184320832,1184323879,1184323880,1184323881,1184323883,1184906110,
  // Llazi Miho, 10 October. Version 2.
  1239504783,1239504784,1239504790,1239510957,1239510958,1239510959,1239510964,1239510967
]);

// StreetSimulation uses WORLD. The renderer passes a wrapper with extra
// parks and areas but the same three clearance layers. Share the filtered
// alignment without retaining the scene or invalidating another viewer.
const layouts=new WeakMap();

export function mappedPerimeterCells(world,excluded){
  const key=world.buildings;
  const saved=!excluded&&layouts.get(key);
  if(saved&&saved.roads===world.roads&&saved.water===world.water)return new Map(saved.cells);
  const panels=[
    ...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,
    ...RESIDENTIAL_AREA_BOUNDARY_PANELS,...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_RETURN_PANELS,
    ...BOUNDARY_EXTENSIONS,...BOUNDARY_INFILL,...PITCH_FENCES,...YARD_ENCLOSURES
  ];
  const cells=buildWallCells(panels,world,excluded,{preclipped:true});
  for(const rows of cells.values())for(const p of rows){
    if(p.style==='wire-mesh'&&!p.surveyedHeight&&reviewedRailings.has(p.id))p.style='metal-rail';
  }
  if(!excluded)layouts.set(key,{roads:world.roads,water:world.water,cells});
  return new Map(cells);
}

// Keep living barriers in the streaming plan without creating obstacles at
// arbitrary contact heights inside the foliage.
export function mappedHedgeCells(world,excluded){
  return buildWallCells(YARD_HEDGES,world,excluded,{preclipped:true});
}

// Gate nodes in the December extract coincide with two ends of the
// *existing* clipped geometry. The opening belongs to the pedestrian, so
// fold both leaves parallel to the surviving spans on the same side. Clip
// the folded footprint again and omit the pair if either flank is missing.
export function mappedGateLeaves(world,cells,excluded){
  const result=new Map();
  if(!YARD_OPENINGS.length)return result;
  const clear=wallWorldMask(world);
  const ways=new Set(YARD_OPENINGS.map(row=>row[5])),ends=[];
  for(const [key,rows] of cells)for(const p of rows)if(ways.has(p.id)&&p.len>=1.09){
    ends.push({key,p,a:p.a,b:p.b},{key,p,a:p.b,b:p.a});
  }
  for(const [x,z,width,tx,tz,id] of YARD_OPENINGS){
    function leaf(side,face){
      const end=ends.find(({p,a})=>p.id===id&&Math.hypot(a[0]-x-side*tx*width/2,a[1]-z-side*tz*width/2)<.001);
      if(!end)return;
      const {key,p,a,b}=end;
      const dx=(b[0]-a[0])/p.len,dz=(b[1]-a[1])/p.len;
      if((dx*tx+dz*tz)*side<.99)return;
      const steel=p.style==='metal-rail'||p.style==='wire-mesh'||p.style==='wood-rail';
      const offset=face*side*((steel?Math.min(.2,p.depth):p.depth+.055)/2+.054);
      const sx=a[0]+.02*dx-offset*dz,sz=a[1]+.02*dz+offset*dx;
      const ex=sx+dx*1.05,ez=sz+dz*1.05;
      const cx=(sx+ex)/2,cz=(sz+ez)/2;
      if(!clear([sx,sz],[ex,ez],.10)||excluded?.(cx,cz,.54))return;
      return {key,x:cx,z:cz,yaw:Math.atan2(dz,-dx),height:p.height,id};
    }
    for(const face of [1,-1]){
      const a=leaf(-1,face),b=leaf(1,face);
      if(!a||!b)continue;
      for(const item of [a,b]){
        if(!result.has(item.key))result.set(item.key,[]);
        result.get(item.key).push(item);
      }
      break;
    }
  }
  return result;
}

function solid(panel,a,b,baseY,h,depth,index){
  const dx=b[0]-a[0],dz=b[1]-a[1],scale=depth/(2*Math.hypot(dx,dz));
  const x=-dz*scale,z=dx*scale;
  return {
    id:'yard-wall:'+panel.id+':'+panel.edgeIndex+':'+index,
    p:[[a[0]+x,a[1]+z],[a[0]-x,a[1]-z],[b[0]-x,b[1]-z],[b[0]+x,b[1]+z]],
    baseY,h,style:panel.style,surveyedHeight:panel.surveyedHeight
  };
}

// Use the same open ends as the rendered meshes. Never bridge a missing
// section, even where two surviving fragments share a source edge ID.
export function mappedPerimeterSolids(world){
  const cells=mappedPerimeterCells(world);
  const saved=layouts.get(world.buildings);
  if(saved.solids)return saved.solids;
  const solids=[];
  for(const rows of cells.values())for(const panel of rows){
    const {a,b,x,z,height,depth,style}=panel;
    if(style==='masonry'||style==='stone'||style==='concrete'){
      solids.push(solid(panel,a,b,groundHeight(x,z)-.03,height+.0525,depth+.055,solids.length));
      continue;
    }
    const count=Math.ceil(panel.len/1.85);
    const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    let first=0,base=groundHeight(...at(.5/count))-.025;
    for(let j=1;j<=count;j++){
      const next=j===count?Infinity:groundHeight(...at((j+.5)/count))-.025;
      // Flat sites need just one collider. Keep each change of grade
      // precise at the first bay with a different ground sample.
      if(base===next)continue;
      solids.push(solid(panel,at(first/count),at(j/count),base,height*.991,Math.min(.20,depth),solids.length));
      base=next;
      first=j;
    }
  }
  saved.solids=solids;
  return solids;
}
