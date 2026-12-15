// @vitest-environment node
import {Mesh} from 'three';
import {expect,it} from 'vitest';
import {AGED_HOUSING} from './housingRegistry.mjs';
import {AgedHousingLayer} from './AgedHousingLayer';

it.each(['1194143133','406072160'])('keeps the ground-floor display clear on apartment block %s',id=>{
  const host=AGED_HOUSING.find(b=>String(b.id)===id)!;
  const city=new AgedHousingLayer([host],false);
  const excluded=new AgedHousingLayer([host],false,()=>true);
  try {
    city.update(0,host);
    excluded.update(0,host);
    const active=city.group.children[0].userData;
    const bare=excluded.group.children[0].userData;
    expect(active.windows).toBeLessThan(bare.windows);
    expect(active.airConditioners).toBeLessThan(bare.airConditioners);
    expect(active.windows).toBeGreaterThan(bare.windows*.7);
    expect(active.tanks).toBe(bare.tanks);
  } finally {
    city.dispose();
    excluded.dispose();
  }
});

it('keeps the Petro Nini stair glazing above Ozone and retires the detail on a revised street edge',()=>{
  const host=AGED_HOUSING.find(b=>b.id==='1210708943')!;
  const edge=host.p[1],end=host.p[2];
  const shifted={...host,p:host.p.map(([x,z]:number[],i:number)=>[x+(i===2 ? .01 : 0),z])};
  const inspect=(b:typeof host)=>{
    const layer=new AgedHousingLayer([b],false);
    try {
      layer.update(0,b);
      const house=layer.group.children[0];
      const pane=house.children.find(o=>o instanceof Mesh&&o.material.name==='Tirana:aged-apartment-panes') as Mesh;
      const vertices=pane.geometry.getAttribute('position');
      // The landing has its own continuous glazing between two window columns.
      const positions=[];
      for(let i=0;i<vertices.count;i++){
        const dx=vertices.getX(i)-edge[0],dz=vertices.getZ(i)-edge[1];
        const x=end[0]-edge[0],z=end[1]-edge[1],length=Math.hypot(x,z);
        if(Math.abs((x*dx+z*dz)/length-length*5.5/8)<1.2&&Math.abs(z*dx-x*dz)/length<.3&&vertices.getY(i)>3.2){
          positions.push(vertices.getY(i));
        }
      }
      return {low:Math.min(...positions),high:Math.max(...positions),count:positions.length};
    } finally {
      layer.dispose();
    }
  };
  const glazing=inspect(host);
  expect(glazing.count).toBe(36);
  expect(glazing.low).toBeCloseTo(3.57,2);
  expect(glazing.high).toBeCloseTo(15.51,2);
  expect(inspect(shifted).count).toBeGreaterThan(glazing.count);
});
