// Offline only. The road sampler tests the centre point, but a street arm
// also has a 153 mm pedestal, a tapered shaft and a 1.675 m overhang.
import {bounds,distance,inside,spatialIndex} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {mappedHedgeCells,mappedPerimeterCells} from '../../src/games/tirana-environment/mappedPerimeterPlan.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';
import {YARD_INFILL_ROWS} from '../../src/games/tirana-environment/yardInfillData.mjs';
import {rackFootprint} from '../../src/games/tirana-environment/kavajaRacks.mjs';
import {RAILINGS,RIVER_SEGMENTS} from '../../src/games/tiranastreets/shared/landscape.mjs';
import {SHOP,onCarriageway} from '../../src/games/tiranastreets/shared/streetLayout.mjs';
import {siteKey} from '../../src/games/tirana-environment/fixturePlacement.mjs';
import {PEDESTAL} from './streetFixtureClearance.mjs';

const meets=(x,z,b,r)=>inside(x,z,b.p,b.holes)||[b.p,...(b.holes??[])].some(ring=>
  ring.some((a,i)=>distance([x,z],a,ring[(i+1)%ring.length])<r));

export function lampBuildingTest(buildings) {
  const boxes=buildings.map(b=>({b,box:bounds(b.p)}));
  const near=spatialIndex(boxes,b=>b.box,32);
  return ({x,z,yaw,height},radius=.153)=>{
    for(const {b,box} of near(x,z,2)){
      if(x+2<box[0]||z+2<box[1]||x-2>box[2]||z-2>box[3])continue;
      const bottom=b.minHeight??b.minY??0;
      if(bottom>height+.13)continue;
      if(meets(x,z,b,bottom>.8 ? .09 : radius))return b;
      // Overlapping discs cover the arm and the whole head. At .30 m
      // spacing their narrowest half-width is .161 m (housing .152 m).
      if(b.h<height-.27)continue;
      for(const reach of [.30,.60,.90,1.20,1.50,1.675]){
        if(meets(x+Math.cos(yaw)*reach,z-Math.sin(yaw)*reach,b,.22))return b;
      }
    }
  };
}

// Slide only estimated lamps along their original verge. Both renderers,
// their emitters and the racing collider consume the same corrected point.
// The 1.2 m walking strip, mapped poles, gates and rack owners take priority.
export function fitLampBases(world,lights,props,racks,walking,conflict){
  const hit=lampBuildingTest(world.buildings);
  const walls=spatialIndex([...mappedPerimeterCells(world).values(),...mappedHedgeCells(world).values()].flat()
    .concat([...YARD_INFILL_ROWS,...RESIDENTIAL_YARD_ROWS].map(([x,z,u,v])=>({a:[x,z],b:[u,v],depth:.27})),RAILINGS),
    p=>bounds([p.a,p.b]),32);
  const water=spatialIndex([...world.water.filter(Array.isArray),...world.waterAreas.flatMap(w=>w.polygons.map(p=>p.outer))]
    .map(p=>({p})),b=>bounds(b.p));
  const streams=spatialIndex(RIVER_SEGMENTS,r=>bounds([r.a,r.b]));
  const fixed=spatialIndex([...props,...racks.map(rackFootprint)],p=>[p.x,p.z,p.x,p.z],32);
  const poles=spatialIndex(lights,p=>[p.x,p.z,p.x,p.z],32);
  const moved=new Map(),omitted=[],visible=[];
  for(const lamp of lights){
    if(lamp.sourceNodeId!=null||lamp.style!=='street-arm'||!hit(lamp)){
      visible.push(lamp);
      continue;
    }
    const {yaw}=lamp;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const neighbours=poles(lamp.x,lamp.z,25.01).filter(p=>p!==lamp);
    let accepted;
    search:for(let i=1;i<=40;i++)for(const sign of [1,-1]){
      const along=sign*i*.1;
      const x=+(lamp.x+s*along).toFixed(3),z=+(lamp.z+c*along).toFixed(3);
      const p={...lamp,x,z};
      if(hit(p,PEDESTAL)||conflict(p,PEDESTAL)||onCarriageway(x,z,.25)||Math.hypot(x-SHOP.x,z-SHOP.z)<12)continue;
      if(walking.blocked({...p,radius:.28,halfWidth:PEDESTAL,halfDepth:PEDESTAL}))continue;
      if(walls(x,z,1).some(w=>distance([x,z],w.a,w.b)<PEDESTAL+(w.depth??.2)*.5+.028))continue;
      if(water(x,z,.25).some(b=>meets(x,z,b,.25))||streams(x,z,25).some(r=>distance([x,z],r.a,r.b)<r.width/2+.25))continue;
      if(fixed(x,z,5).some(q=>Math.hypot(x-q.x,z-q.z)<q.radius+.31))continue;
      if(neighbours.some(q=>{const [u,v]=moved.get(siteKey(q))??[q.x,q.z];return Math.hypot(x-u,z-v)<17;}))continue;
      accepted=p;
      break search;
    }
    if(accepted){
      moved.set(siteKey(lamp),[accepted.x,accepted.z]);
      visible.push(accepted);
    }else omitted.push(siteKey(lamp));
  }
  return {visible,moved,omitted};
}
