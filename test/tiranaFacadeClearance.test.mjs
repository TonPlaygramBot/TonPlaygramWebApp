import test from 'node:test';
import assert from 'node:assert/strict';
import {NEIGHBOURHOOD} from '../webapp/src/games/tirana-neighbourhood/data.mjs';
import {indexPartyWalls} from '../webapp/src/games/tirana-neighbourhood/partyWalls.mjs';
import {HERO_IDS} from '../webapp/src/games/tirana-neighbourhood/assets.mjs';
import {AGED_HOUSING_IDS} from '../webapp/src/games/tirana-city-source/housingRegistry.mjs';
import {COMPLETED_BUILDING_IDS} from '../webapp/src/games/tirana-city-completion/buildingRegistry.mjs';
import {NEIGHBOURHOOD_REFERENCE_PROFILES} from '../webapp/src/games/tirana-city-source/neighbourhoodProfiles.mjs';
import {facadeModules} from '../webapp/src/games/tirana-city-completion/facadeCore.mjs';
import {facadeEdges} from '../webapp/src/games/tirana-city-source/sourceCore.mjs';

test('neighbourhood condenser brackets land on the source walls and leave the window surrounds clear', t=>{
  // Inspect the authored base shells before any runtime shop, LOD or streaming filters.
  const buildings=NEIGHBOURHOOD.buildings.filter(b=>!HERO_IDS.has(b.id)&&!COMPLETED_BUILDING_IDS.has(b.id)&&
    !AGED_HOUSING_IDS.has(b.id)&&!NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]&&b.reviewedWall==null);
  const partyWalls=indexPartyWalls(buildings);
  let total=0,aligned=0,fallback=0;
  const faults=[];
  const mounts={window_bay:0,balcony_bay:0,air_conditioner:0,entrance_bay:0};
  for(const b of buildings){
    let edges;
    const bays=facadeModules(b,{allowEstimatedHeight:true,partyWalls,onWall(bay,offset,side,below,above){
      mounts[bay.model]++;
      edges??=facadeEdges(b.p);
      const nx=Math.sin(bay.yaw),nz=Math.cos(bay.yaw);
      // Validate every contact footprint against the polygon, including
      // angled edges, party walls, shifted AC mounts and ground windows.
      if(!Number.isFinite(below+above+side)||!edges.some(e=>{
        if(e.nx*nx+e.nz*nz<.999999)return false;
        const dx=bay.x-e.a[0]-nx*offset,dz=bay.z-e.a[1]-nz*offset;
        const along=dx*e.ux+dz*e.uz;
        return Math.abs(dx*nx+dz*nz)<1e-6 &&
          Math.abs(side-Math.min(along,e.length-along))<1e-6;
      }))faults.push([b.id,bay.model,'wall']);
    }});
    for(const [index,unit] of bays.entries()){
      if(unit.model!=='air_conditioner')continue;
      total++;
      const window=bays[index-1];
      assert.equal(window.model,'window_bay',String(b.id));
      if(window.flat)aligned++;
      else fallback++;
      const nx=Math.sin(unit.yaw),nz=Math.cos(unit.yaw);
      const width=Math.abs((unit.x-window.x)*nz-(unit.z-window.z)*nx);
      if(width<.4+.88*window.scaleX+.06-1e-6)faults.push([b.id,index,'sill']);
      // Check the bracket against the polygon itself rather than inferring
      // the wall from the window pivot. Mapped and fallback offsets differ.
      edges??=facadeEdges(b.p);
      const supported=edges.some(e=>{
        if(e.nx*nx+e.nz*nz<.999999)return false;
        const dx=unit.x-e.a[0],dz=unit.z-e.a[1];
        const distance=dx*nx+dz*nz;
        const along=dx*e.ux+dz*e.uz;
        return Math.abs(distance+.015)<1e-6 && along>=.44-1e-6 && e.length-along>=.44-1e-6;
      });
      if(!supported)faults.push([b.id,index,'mount']);
    }
  }
  t.diagnostic(`${buildings.length} shells, ${total} condensers, ${aligned} on flats and ${fallback} on other bays`);
  t.diagnostic('Contact candidates before distance and quality culling '+JSON.stringify(mounts));
  assert.ok(Object.values(mounts).every(n=>n>0));
  assert.ok(aligned>0&&fallback>0);
  assert.equal(faults.length,0,JSON.stringify(faults.slice(0,8)));
});
