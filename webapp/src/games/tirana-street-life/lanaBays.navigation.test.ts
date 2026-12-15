import {it,expect} from 'vitest';
import {buildStreetModel} from './streetModels.mjs';
import {STREET_LIFE} from './registry.mjs';
import {finishShop,type ShopFace} from './ReviewedShopFinish';
import {lanaBays} from './lanaBays';
import type {StreetPart} from './streetModels.mjs';

it('keeps independent branch addresses and both Lana banks in the shared atlas',()=>{
  expect(lanaBays).toHaveLength(8);
  expect(lanaBays.filter(s=>s.name==='Vodafone').map(s=>s.subtitle))
    .toEqual(['Rr. Sami Frashëri','Blv. Bajram Curri']);
  for(const s of lanaBays)expect(s.z).toBeGreaterThan(470);
});

it('fits the frame to fixed panes and preserves the mapped Sami Frashëri café name and colours',()=>{
  for(const name of ['Inter-Office','Gena Nail\'s','Coffee Point','REN Wine Lounge','Ox Bar','Belfiore Floral Design']){
    const site=STREET_LIFE.storefronts.find(s=>s.name===name&&s.x<0&&s.x>-750)!;
    const model={...buildStreetModel(site,'storefront'),trim:[] as StreetPart[]};
    const before=structuredClone(model.signs[0]);
    const panes=model.parts.filter(p=>p.shape==='glass');
    expect(panes).toHaveLength(2);
    const entry=panes.find(p=>p.p[1]===1.4)!;
    const glass=structuredClone(panes);
    finishShop(site,model);
    const face=model.signs[0] as ShopFace;
    expect(face.fitted).toBe(true);
    expect(panes).toEqual(glass);
    const reveals=model.trim.filter(p=>p.p[1]<2.95);
    expect(reveals).toHaveLength(5);
    for(const p of reveals){
      expect(Math.abs(p.p[0])+p.s[0]/2).toBeLessThan(site.width/2);
      expect(p.p[2]+p.s[2]/2).toBeLessThan(.34);
      expect(Math.abs(p.p[0]-entry.p[0])).toBeGreaterThan((p.s[0]+entry.s[0])/2);
    }
    if(site.street==='Rruga Sami Frashëri'){
      expect(face).toMatchObject(before);
      expect(face.observed).toBeUndefined();
    }else expect(face.observed?.name).toBe(name);
  }
});
