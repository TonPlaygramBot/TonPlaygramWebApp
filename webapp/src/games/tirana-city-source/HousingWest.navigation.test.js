// @vitest-environment node
import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {AgedHousingLayer} from './AgedHousingLayer';
import {AGED_HOUSING} from './housingRegistry.mjs';
import {partitionFacadeRows, WEST_REVIEW_HOLDS} from './housingFacadeReview.mjs';
import {housingWestSurvey,housingWestSource,westRowsForBake} from './housingWestSurvey.mjs';
import {westRows,westSites} from './housingWestSites';
import {HousingMetal} from './housingMetal';
import {facadeEdges} from './sourceCore.mjs';

it('matches the active map and avoids protected and hidden fronts',()=>{
  const sites=housingWestSurvey();
  const {bakeable,pending}=westRowsForBake(sites);
  expect(bakeable).toEqual(westRows);
  expect(pending).toEqual([['1241934700','dhjetori',[1,2,4,7]]]);
  expect(bakeable.length+pending.length).toBe(sites.length);
  expect(westSites.has('1241934700')).toBe(false);
  expect(westSites.size).toBe(westRows.length);
  expect(westRows.length).toBeGreaterThan(85);
  expect(new Set(westRows.map(([,district])=>district)).size).toBe(4);
},30000);

it('requires review of changed or missing held candidates and never hides unreviewed rows',()=>{
  const row=WEST_REVIEW_HOLDS[0].row;
  expect(()=>partitionFacadeRows([],WEST_REVIEW_HOLDS)).toThrow(/Missing facade review candidate/);
  expect(()=>partitionFacadeRows([[row[0],row[1],[1,2]]],WEST_REVIEW_HOLDS)).toThrow(/geometry changed/);
  expect(()=>partitionFacadeRows([row], [...WEST_REVIEW_HOLDS,...WEST_REVIEW_HOLDS])).toThrow(/Duplicate/);
  const fresh=['fresh','kavaja',[0]];
  expect(westRowsForBake([fresh,row])).toEqual({bakeable:[fresh],pending:[row]});
  expect(()=>westRowsForBake([row,row])).toThrow(/Duplicate facade survey candidate/);
  // The offline generator must not promote a held row.
  expect(housingWestSource()).toBe(readFileSync(new URL('./housingWestSites.ts',import.meta.url),'utf8'));
});

it('keeps upper shutters inside a bay, opposite its AC, on either winding',()=>{
  const seen=new Set();
  const p=[[0,0],[12,4],[10,10],[-2,6]];
  for(const ring of [p,p.slice().reverse()]){
    const e=facadeEdges(ring)[0];
    for(let seed=0;seed<72;seed++){
      const metal=new HousingMetal();
      metal.westBay(e,e.length/2,5.05,'kavaja',seed,0,0,1,false);
      for(const [k,n] of Object.entries(metal.west))if(n)seen.add(k);
      const g=metal.geometry(),{position,uv,normal}=g.attributes;
      expect(position.count/3).toBe(metal.west.triangles);
      expect(metal.west.triangles).toBeLessThanOrEqual(100);
      for(let i=0;i<position.count;i++){
        const dx=position.getX(i)-e.x,dz=position.getZ(i)-e.z;
        const u=dx*e.ux+dz*e.uz,d=dx*e.nx+dz*e.nz,y=position.getY(i)-5.05;
        if(Math.abs(u)>1.39||d<.11||d>.43||y<-.851||y>.918||
            (u>.75&&Math.abs(y+.6)<.25)||!Number.isFinite(u+d+y+normal.getZ(i))||uv.getX(i)<0)
          throw Error('Invalid shutter or planter '+seed+' @ '+[u,d,y]);
      }
      g.dispose();
    }
  }
  for(const kind of ['shade','roller','open','half','closed','bare','planters'])expect(seen.has(kind)).toBe(true);
  const metal=new HousingMetal(),e=facadeEdges(p)[0];
  for(let seed=0;seed<400;seed++)metal.westBay(e,3,5,'blloku',seed,0,0,1,false);
  expect(metal.west.triangles).toBeGreaterThan(2200);
  expect(metal.west.triangles).toBeLessThanOrEqual(2304);
});

it('shares five draws, stays above retail and preserves every window when Racing blocks an edge',()=>{
  const host=AGED_HOUSING.find(b=>String(b.id)==='415810112');
  const layer=new AgedHousingLayer([host],false),blocked=new AgedHousingLayer([host],false,()=>true);
  try{
    layer.update(0,host);
    blocked.update(0,host,true);
    const model=layer.group.children[0],control=blocked.group.children[0];
    expect(model.children).toHaveLength(5);
    expect(model.userData.west.triangles).toBeGreaterThan(0);
    expect(control.userData.west.triangles).toBe(0);
    expect(model.userData.rows.slice(1)).toEqual(control.userData.rows.slice(1));
    expect(model.userData.textiles).toEqual(control.userData.textiles);
    const {uv,position}=model.children[3].geometry.attributes;
    let slats=0;
    for(let i=0;i<uv.count;i++)if(uv.getX(i)>1.5){
      slats++;
      if(position.getY(i)<4.2)throw Error('Shutter below housing tier');
    }
    expect(slats).toBeGreaterThan(0);
    const wash=model.children[0].geometry.attributes.housingWash;
    expect(wash.count).toBe(model.children[0].geometry.attributes.position.count);
    expect(Array.from(wash.array).some(x=>x>0)).toBe(true);
    const steel={...T.ShaderLib.standard,uniforms:{}};
    model.children[3].material.onBeforeCompile(steel,{});
    expect(steel.fragmentShader).toContain('fwidth(vHousingBlind.y)');
  }finally{layer.dispose();blocked.dispose();}
});
