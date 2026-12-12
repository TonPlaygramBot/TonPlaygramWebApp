// @vitest-environment node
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
