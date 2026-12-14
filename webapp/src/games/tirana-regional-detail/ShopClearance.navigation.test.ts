import {expect,it} from 'vitest';
import {buildingDetails} from './layout';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {facadeModules} from '../tirana-city-completion/facadeCore.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../tirana-street-life/additionalCommercialFrontages.mjs';
import {storefrontOpenings} from '../tirana-street-life/shopWindows.mjs';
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
