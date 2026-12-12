// @vitest-environment node
import { it, expect } from 'vitest';
import { AgedHousingLayer } from './AgedHousingLayer';
import { AGED_HOUSING } from './housingRegistry.mjs';
import { apartmentDoors, entranceSites } from './housingEntranceSites';
import { entranceRows, housingEntranceSurvey } from './housingEntranceSurvey.mjs';
import { apartmentEntrance, apartmentGrille } from './housingEntrance';
import { facadeEdges } from './sourceCore.mjs';

it('matches each baked entrance to a free street bay on the active residential map', () => {
  const sites = housingEntranceSurvey();
  expect(entranceRows(sites)).toEqual(entranceSites);
  expect(apartmentDoors.size).toBe(sites.length);
  expect(sites.length).toBeGreaterThan(200);
  const city = new AgedHousingLayer([],false);
  try {
    for (const site of sites) {
      const host = AGED_HOUSING.find(b => String(b.id)===site.id);
      const e = facadeEdges(host.p)[site.edge];
      const pitch = e.length / Math.floor(e.length/3.4);
      for (const column of [site.column,...site.grilles]) {
        const u = (column+.5)*pitch;
        const width = column===site.column ? 2.46 : 1.72;
        expect(Math.min(u,e.length-u)).toBeGreaterThan(width/2);
        expect(city.overlapsShop(host.id,e.a[0]+u*e.ux,e.a[1]+u*e.uz,e.nx,e.nz,width)).toBe(false);
      }
    }
  } finally { city.dispose(); }
}, 20000);

it('keeps hardware flush with the sill and rain covers above head height', () => {
  for (let seed=0;seed<6;seed++) {
    const pieces=[];
    apartmentEntrance((...args)=>pieces.push(args),0,seed);
    expect(pieces.some(([m])=>m===2)).toBe(true);
    expect(pieces.some(([, , , , ,d])=>d>.6)).toBe(true);
    apartmentGrille((...args)=>pieces.push(args),0,1.85,seed);
    for(const [m,u,y,w,h,d,z] of pieces) {
      expect(m).toBeGreaterThan(0);
      expect(m).toBeLessThanOrEqual(4);
      expect(Math.abs(u)+w/2).toBeLessThanOrEqual(1.23);
      expect(y-h/2).toBeGreaterThan(0);
      expect(y+h/2).toBeLessThan(3);
      expect(z+d/2).toBeLessThan(y-h/2>2.65 ? .8 : .43);
    }
  }
});

it('shares existing batches, replaces exactly one window and falls back under Racing exclusions', () => {
  const host=AGED_HOUSING.find(b=>String(b.id)==='449528535');
  const city=new AgedHousingLayer([host],false);
  const track=new AgedHousingLayer([host],false,()=>true);
  try {
    for(const layer of [city,track]) layer.update(0,host);
    const model=city.group.children[0], bare=track.group.children[0];
    expect(model.userData).toMatchObject({entrances:1,grilles:2,windows:bare.userData.windows-1,tanks:bare.userData.tanks});
    expect(bare.userData).toMatchObject({entrances:0,grilles:0});
    expect(model.children).toHaveLength(5);
    const steel=model.children[3].geometry.attributes;
    expect(steel.color.normalized).toBe(true);
    expect(steel.color.count).toBe(steel.position.count);
    expect(steel.position.array.every(Number.isFinite)).toBe(true);
    let released=0;
    model.children.forEach(o=>o.geometry.addEventListener('dispose',()=>released++));
    city.dispose();
    expect(released).toBe(5);
  } finally {
    city.dispose();
    track.dispose();
  }
});
