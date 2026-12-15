// @vitest-environment node
import {expect,it} from 'vitest';
import {WORLD as streets} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {windowRows} from '../tirana-neighbourhood/buildingAppearance';
import {reviewedFrontage} from '../tirana-neighbourhood/reviewedFrontage.mjs';
import {RegionalArchitecture} from './RegionalArchitecture';
import {buildingDetails} from './layout';

for(const [game,world] of [['Tirana 27',streets],['Racing',racing]] as const){
  it(game+' reserves the photo-reviewed walls on Petro Nini Luarasi and Ali Demi',()=>{
    const sites=['1210708942','651919188','726180756'].map(id=>world.buildings.find(b=>b.id===id)!);
    for(const site of sites){
      const rows=windowRows(site);
      expect(facadeEdges(site.p).some(edge=>reviewedFrontage(site,edge,rows).length>0)).toBe(true);
      expect(buildingDetails(site)).toEqual([]);
    }
    const layer=new RegionalArchitecture(sites);
    try{
      expect(layer.group.userData.coverage).toEqual({});
    }finally{layer.dispose();}
  });

  it(game+' keeps trim around the single mapped grid on blocks reviewed only for height',()=>{
    for(const [id,levels] of [['726001462',2],['1210708944',4],['1210708945',5],['1512253127',8]] as const){
      const site=world.buildings.find(b=>b.id===id)!;
      expect(site).toMatchObject({visualLevels:levels});
      expect(windowRows(site)).toHaveLength(levels);
      const models=buildingDetails(site).map(d=>d.model);
      expect(models).toContain('gutter');
      expect(models.filter(m=>['window','balcony','ac','porch'].includes(m))).toEqual([]);
    }
  });
}

it('restores the ordinary kit if a source footprint no longer matches the review',()=>{
  const raw=NEIGHBOURHOOD.buildings.find(b=>b.id==='1210708942');
  const p=raw.p.map(([x,z]:number[],i:number)=>[x,z+(i===1?.25:0)]);
  const changed=reviewedBuildingHeight({...raw,p});
  const layer=new RegionalArchitecture([changed]);
  try{
    expect(layer.group.userData.coverage).toEqual({'njesia-2':1});
    expect(buildingDetails(changed).some(d=>d.model==='window')).toBe(true);
  }finally{layer.dispose();}
});
