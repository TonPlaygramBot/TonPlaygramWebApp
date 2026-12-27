import {expect,it} from 'vitest';
import {buildingDetails} from './layout';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {ENTRANCE_POINTS} from '../tirana-city-completion/entrancePoints.mjs';
import {facadeModules} from '../tirana-city-completion/facadeCore.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../tirana-street-life/additionalCommercialFrontages.mjs';
import {storefrontOpenings} from '../tirana-street-life/shopWindows.mjs';
import {studentEntrance} from '../tirana-east/studentResidences';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';

it('keeps Mira on Pjetër Budi clear of the two apartment frames while preserving every upper window',()=>{
  const site=ADDITIONAL_COMMERCIAL_FRONTAGES.find(s=>s.id==='commercial-frontage/node/4637047068')!;
  expect(site.name).toBe('Mira');
  const b=NEIGHBOURHOOD.buildings.find(b=>String(b.id)===site.buildingId);
  const overlapsShop=storefrontOpenings([site]);
  const before=buildingDetails(b), after=buildingDetails(b,overlapsShop);
  const windows=(f:typeof before)=>f.filter(p=>p.model==='window');
  const upper=(f:typeof before)=>windows(f).filter(p=>p.y>buildingGround(b)+3);
  expect(windows(before).length-windows(after).length).toBe(2);
  expect(upper(before).length).toBeGreaterThan(0);
  expect(upper(after)).toEqual(upper(before));
  const generated=facadeModules(b,{allowEstimatedHeight:true});
  const retained=facadeModules(b,{allowEstimatedHeight:true,overlapsShop});
  expect(generated.some(p=>p.model==='entrance_bay')).toBe(true);
  expect(retained).toEqual(generated.filter(p=>p.model!=='entrance_bay'));
  const culled=storefrontOpenings([site],()=>true);
  expect(buildingDetails(b,culled)).toEqual(before);
  expect(facadeModules(b,{allowEstimatedHeight:true,overlapsShop:culled})).toEqual(generated);
});

it('keeps generic porches and low house window trim out of the occupied face',()=>{
  const b={id:'local',h:3.2,tags:{building:'house'},p:[[0,0],[15,0],[14,6],[0,6]]};
  const door=facadeModules(b).find(p=>p.model==='entrance_bay')!;
  // The two outer windows are centred 5.625 m either side of the door.
  const overlapsShop=storefrontOpenings([{...door,width:11}]);
  // Tagged houses use their own wall kit. Only generic shells get this porch.
  const shell={...b,tags:{building:'yes'}};
  expect(buildingDetails(shell).some(d=>d.model==='porch')).toBe(true);
  expect(buildingDetails(shell,overlapsShop).some(d=>d.model==='porch')).toBe(false);
  const bays=facadeModules(b,{overlapsShop});
  const countWindows=(pieces:typeof bays)=>pieces.filter(p=>p.model==='window_bay').length;
  expect(countWindows(bays)).toBeGreaterThan(0);
  expect(countWindows(bays)).toBeLessThan(countWindows(facadeModules(b)));
  expect(bays.every(d=>!overlapsShop(b.id,d.x,d.z,Math.sin(d.yaw),Math.cos(d.yaw),1.76))).toBe(true);
  expect(buildingDetails({...shell,id:'other'},overlapsShop)).toEqual(buildingDetails(shell));
});

it('leaves a clear opening in the regional kit on odd, even and tied frontage runs',()=>{
  for(const width of [5.1,7.2,8.6,11,15,18,22,36]){
    const b={id:'entry-fixture',tags:{building:'yes'},h:6.4,p:[[0,0],[width,0],[width,5],[0,5]]};
    const door=facadeModules(b).find(m=>m.model==='entrance_bay')!;
    const parts=buildingDetails(b);
    const porch=parts.find(p=>p.model==='porch')!;
    expect(porch.yaw).toBeCloseTo(door.yaw);
    expect(porch.sy*2.66).toBeGreaterThan(2.66);
    const plinths=parts.filter(p=>p.model==='plinth'&&p.yaw===porch.yaw);
    expect(plinths).toHaveLength(2);
    for(const p of plinths)expect(Math.abs(p.x-door.x)-p.sx/2).toBeCloseTo(1.4);
    const front=parts.filter(p=>p.model==='window'&&Math.cos(p.yaw-door.yaw)>.999);
    const count=Math.min(6,Math.floor(width/3.6));
    expect(front.filter(p=>p.y>3)).toHaveLength(count);
    const windows=front.filter(p=>p.y<3);
    expect(windows).toHaveLength(count-count%2);
    for(const w of windows){
      expect(Math.abs(w.x-door.x)).toBeGreaterThanOrEqual(2.4-1e-6);
      expect(Math.abs(w.x-door.x)+.9).toBeLessThan(width/2);
    }
    const blocked=storefrontOpenings([{...door,width:width+1}]);
    expect(buildingDetails(b,blocked).filter(p=>Math.cos(p.yaw-door.yaw)>.999&&
      (p.model==='porch'||p.model==='window'&&p.y<3))).toHaveLength(0);
  }
});

it('keeps generic windows and residential entry kits off mapped roofs, ruins, greenhouses and garages',()=>{
  for(const id of ['56015539','256162006','806899947','1435384886','725942464']){
    const b=NEIGHBOURHOOD.buildings.find(h=>h.id===id)!;
    expect(['roof','ruins','greenhouse','garage']).toContain(b.tags.building);
    expect(facadeModules(b,{allowEstimatedHeight:true})).toEqual([]);
    expect(buildingDetails(b)).toEqual([]);
  }
});

it('keeps the five sampled regions clear of misaligned ground-floor sills on actual oblique shells',()=>{
  for(const id of ['822633796','822633795','1348684861','1554317131','1512253116','1512253134',
    '1147681074','488431738','1210711120','1267692998']){
    const b=NEIGHBOURHOOD.buildings.find(h=>h.id===id)!;
    const door=facadeModules(b,{allowEstimatedHeight:true}).find(p=>p.model==='entrance_bay')!;
    const pieces=buildingDetails(b);
    expect(pieces.some(p=>p.model==='porch'),id).toBe(true);
    for(const p of pieces){
      if(p.model!=='window'||Math.cos(p.yaw-door.yaw)<.999||p.y>buildingGround(b)+3)continue;
      const distance=(p.x-door.x)*Math.cos(door.yaw)-(p.z-door.z)*Math.sin(door.yaw);
      expect(Math.abs(distance),id).toBeGreaterThanOrEqual(1.5+.9*p.sx-1e-6);
    }
  }
});

it('cuts back every selected plinth against surveyed doorways on split walls',()=>{
  let left=0,right=0;
  for(const b of NEIGHBOURHOOD.buildings){
    const ref=ENTRANCE_POINTS[b.id];
    if(!ref)continue;
    const door=facadeModules(b,{allowEstimatedHeight:true}).find(p=>p.model==='entrance_bay')!;
    // Only the four longest eligible spans on each building receive plinths.
    for(const p of buildingDetails(b)){
      if(p.model!=='plinth'||Math.cos(p.yaw-door.yaw)<.9998)continue;
      const x=p.x-door.x,z=p.z-door.z;
      if(Math.abs(x*Math.sin(p.yaw)+z*Math.cos(p.yaw)-.1)>.001)continue;
      const u=x*Math.cos(p.yaw)-z*Math.sin(p.yaw);
      expect(Math.abs(u)-p.sx/2).toBeGreaterThanOrEqual(1.4*door.scaleX!-1e-6);
      if(Math.abs(u)-p.sx/2<1.4*door.scaleX!+.001){
        if(u<0)left++;else right++;
      }
    }
  }
  expect(left).toBeGreaterThan(0);
  expect(right).toBeGreaterThan(0);
});


it('leaves room for the house and campus doors without adding any regional porch',()=>{
  for(const id of ['396427041','174188540','344111059','1217286573']){
    const b=NEIGHBOURHOOD.buildings.find(h=>h.id===id)!;
    const edges=facadeEdges(b.p);
    const entrance=studentEntrance(id,edges)??edges.sort((a,c)=>c.length-a.length)[0];
    const parts=buildingDetails(b);
    expect(parts.some(p=>p.model==='porch')).toBe(false);
    let checked=0;
    for(const p of parts){
      if(p.model!=='plinth'||Math.cos(p.yaw-entrance.yaw)<.999)continue;
      const x=p.x-entrance.x,z=p.z-entrance.z;
      if(Math.abs(x*Math.sin(p.yaw)+z*Math.cos(p.yaw)-.1)>.001)continue;
      const u=x*Math.cos(p.yaw)-z*Math.sin(p.yaw);
      expect(Math.abs(u)-p.sx/2).toBeGreaterThanOrEqual((id==='396427041'?.95:1.75)-1e-6);
      checked++;
    }
    if(id==='396427041'||id==='174188540')expect(checked).toBe(2);
  }
});
