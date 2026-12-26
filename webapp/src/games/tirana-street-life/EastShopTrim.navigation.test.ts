import {expect,it} from 'vitest';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from './additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from './arterialFrontageData.mjs';
import {arterialFrontageModel} from './arterialFrontageModel.mjs';
import {reviewedRetailSites} from './reviewedRetailSites.mjs';
import {buildStreetModel,type StreetPart} from './streetModels.mjs';
import {finishShop,type ShopFace} from './ReviewedShopFinish';
import {eastSigns} from './eastSigns';
import {windowPlan} from './shopWindows.mjs';

it('fits eastern display details to the existing shallow glass, preserving doors and panel text',()=>{
  const shops=reviewedRetailSites(ADDITIONAL_COMMERCIAL_FRONTAGES);
  const nodes=['6824109985','9124938929','6977725829','7890561600','4630841500','4630841692','6808361634','6808361633'];
  for(const node of nodes){
    const site=shops.find(s=>s.id==='commercial-frontage/node/'+node)!;
    const create=()=>({...buildStreetModel(site,'storefront'),trim:[] as StreetPart[]});
    const model=create(),base=create();
    finishShop(site,model);
    expect(model.signs).toHaveLength(1);
    expect(model.parts.filter(p=>p.shape==='glass')).toEqual(base.parts.filter(p=>p.shape==='glass'));
    const pane=model.parts.find(p=>p.shape==='glass')!;
    const display=windowPlan(site,model.parts);
    const front=Math.max(pane.p[2]+pane.s[2]/2,display?.panes[0]?.z??0);
    const trim=model.trim.filter(p=>p.p[1]<2.9);
    expect(trim.length,site.name).toBeGreaterThan(4);
    for(const p of trim){
      expect(Math.abs(p.p[0]-pane.p[0])+p.s[0]/2).toBeLessThan(pane.s[0]/2);
      expect(p.p[2]+p.s[2]/2).toBeLessThan(.21);
      expect(p.p[2]-p.s[2]/2-front).toBeGreaterThan(.005);
    }
    if(site.id===eastSigns[0].id){
      expect((model.signs[0] as ShopFace).observed).toBe(eastSigns[0]);
      expect(model.signs[0].s[0]).toBeLessThan(3);
      expect(trim.filter(p=>p.s[1]===1.56)).toHaveLength(12);
    }else expect(model.signs[0].text).toBe(site.name);
    const stale=create();
    finishShop({...site,yaw:site.yaw+.2},stale);
    expect(stale).toEqual(base);
  }
});

it('fits the reviewed Pjetër Budi corner and skips the wider source snapshot',()=>{
  const raw=ADDITIONAL_COMMERCIAL_FRONTAGES.find(s=>s.id==='commercial-frontage/node/4630841500')!;
  const [reviewed]=reviewedRetailSites([raw]);
  expect([raw.width,reviewed.width]).toEqual([4.8,4.24]);
  for(const site of [raw,reviewed]){
    const model={...buildStreetModel(site,'storefront'),trim:[] as StreetPart[]};
    finishShop(site,model);
    expect(model.trim.length).toBe(site===raw?0:6);
  }
});

it('locks Ali Demi finishes to their own hosts without adding to the arterial trim budget',()=>{
  const shops=reviewedRetailSites(ARTERIAL_FRONTAGES);
  for(const id of [eastSigns[1].id,eastSigns[2].id,'arterial/node/9128749877']){
    const site=shops.find(s=>s.id===id)!;
    const model=arterialFrontageModel(site),before=arterialFrontageModel(site);
    finishShop(site,model);
    expect((model.signs[0] as ShopFace).observed?.id).toBe(id);
    expect(model.trim?.length).toBe((before.trim?.length??0)+8);
    expect(model.parts.filter(p=>p.shopGlass)).toEqual(before.parts.filter(p=>p.shopGlass));
    expect(model.parts.some(p=>p.color===0x404d50)).toBe(true);
    const other=arterialFrontageModel(site);
    finishShop({...site,buildingId:'different'},other);
    expect(other.parts).toEqual(before.parts);
  }
});

it('keeps the Ali Demi Rossmann lower surround green and its sill and transoms charcoal',()=>{
  const site=reviewedRetailSites(ARTERIAL_FRONTAGES).find(s=>s.id==='arterial/node/9128749877')!;
  const before=arterialFrontageModel(site),actual=arterialFrontageModel(site);
  finishShop(site,actual);
  const changed=[...actual.parts].map((part,i)=>({part,before:before.parts[i]}));
  const indices=(y:number)=>changed.filter(x=>x.before.p[1]===y);
  expect(indices(.29)).toHaveLength(2);
  expect(indices(.29).every(({part})=>part.color===0x285848)).toBe(true);
  expect(indices(.16)).toHaveLength(1);
  expect(indices(.16)[0].part.color).toBe(0x404d50);
  const transoms=changed.filter(x=>x.before.p[0]!==0&&x.before.p[1]>=1.98&&x.before.p[1]<=2.29&&x.before.s[1]===.05);
  expect(transoms).toHaveLength(2);
  for(const {part,before} of [...indices(.29),...indices(.16),...transoms]){
    expect(part.p).toEqual(before.p);
    expect(part.s).toEqual(before.s);
    expect(part.color).not.toBe(before.color);
  }
  expect(transoms.every(({part})=>part.color===0x404d50)).toBe(true);
  const other=arterialFrontageModel(site);
  finishShop({...site,z:site.z+.01},other);
  expect(other.parts).toEqual(before.parts);
});
