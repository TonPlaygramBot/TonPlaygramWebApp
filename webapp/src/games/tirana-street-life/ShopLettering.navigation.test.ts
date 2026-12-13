import * as T from 'three';
import {afterEach,expect,it,vi} from 'vitest';
import {ShopLettering} from './ShopLettering';
import {doorHours,schedules} from './shopHours';
import {weeklyLines,words} from './shopGlassArt';
import {windowPlan} from './shopWindows.mjs';

const site={id:'test',buildingId:'42',kind:'cafe',width:4};
const plan=windowPlan(site)!;
const id=Array.from(doorHours.keys())[0];
const matrix=new T.Matrix4();
afterEach(()=>vi.unstubAllGlobals());

it('uses specific trades and leaves ambiguous, custom and unanchored openings alone',()=>{
  expect(words[plan.etching!]).toBe('KAFE');
  const chemist=windowPlan({...site,kind:'chemist'})!;
  expect(chemist.showcase).toBe(5);
  expect(chemist.etching).toBeUndefined();
  expect(windowPlan({...site,kind:'pharmacy'})!.etching).toBe(5);
  expect(windowPlan(site,undefined,{tile:0,flip:false})!.etching).toBeUndefined();
  expect(windowPlan({...site,buildingId:undefined})).toBeUndefined();
  expect(windowPlan({...site,facadeEntrance:true})).toBeUndefined();
});

it('fits the weekly plates in the atlas and keeps split shifts, overnight hours and days off',()=>{
  expect(weeklyLines('Mo-Fr 08:00-12:00,14:00-01:00; Su off')).toEqual([
    ['Hën–Pre','08:00–12:00'],['','14:00–01:00'],['Die','Mbyllur']]);
  expect(weeklyLines('24/7')).toEqual([['ÇDO DITË','24 / 7']]);
  expect(schedules.length).toBeLessThanOrEqual(160);
  expect(new Set(doorHours.values()).size).toBe(schedules.length);
  for(const slot of new Set(doorHours.values())){
    const rows=weeklyLines(schedules[slot]);
    expect(rows.length).toBeLessThanOrEqual(3);
    expect(rows[0][0]).toBeTruthy();
  }
});

it('anchors the right plate to its own door and preserves physical size on scaled kits',()=>{
  const layer=new ShopLettering();
  const m=new T.Matrix4().makeScale(2,1,1).setPosition(5,2,7);
  layer.add('missing',plan,m,10,false);
  expect(layer.mesh.count).toBe(1);
  layer.add(id,plan,m,10,false);
  expect(layer.mesh.count).toBe(3);
  const world=new T.Matrix4(),door=plan.panes[1];
  layer.mesh.getMatrixAt(2,world);
  expect(world.elements[0]).toBeCloseTo(.405);
  expect(world.elements[12]).toBeCloseTo(5+2*door.x);
  expect(world.elements[14]).toBeGreaterThan(7+door.z);
  layer.begin();
  layer.add(id,plan,m,14.1,true);
  layer.add(id,plan,m,28.1,false);
  expect(layer.mesh.count).toBe(0);
  for(const battery of [true,false]){
    layer.begin();
    for(let i=0;i<60;i++)layer.add(id,plan,m,1,battery);
    expect(layer.mesh.count).toBe(battery?16:48);
  }
  layer.dispose();
});

it('shares one atlas across active scenes and releases it exactly once',()=>{
  const drawing=new Proxy({},{get:()=>()=>{}});
  vi.stubGlobal('Path2D',class {});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>drawing})});
  const a=new ShopLettering(),b=new ShopLettering();
  for(const layer of [a,b]){
    layer.begin();layer.add(id,plan,matrix,1,false);layer.end();
    expect(layer.mesh.visible).toBe(true);
    expect(layer.mesh.material.emissiveMap).toBe(layer.mesh.material.map);
  }
  const atlas=a.mesh.material.map!;
  expect(b.mesh.material.map).toBe(atlas);
  const clean=vi.fn();
  atlas.addEventListener('dispose',clean);
  a.dispose();a.dispose();
  expect(clean).not.toHaveBeenCalled();
  b.begin();b.end();
  expect(b.mesh.visible).toBe(false);
  b.dispose();
  expect(clean).toHaveBeenCalledTimes(1);
});

it('keeps both prints entirely on one side of a central metal divider',()=>{
  const parts=[-1,1].flatMap(x=>[
    {shape:'glass',p:[x,1.42,.16],s:[1.8,2.5,.04]},
    {shape:'box',p:[x,1.42,.24],s:[.05,2.45,.1]}
  ]);
  const split=windowPlan(site,parts)!;
  expect(split.panes.every(p=>p.split)).toBe(true);
  const layer=new ShopLettering(), print=new T.Matrix4();
  layer.add(id,split,matrix,1,false);
  expect(layer.mesh.count).toBe(2);
  for(const [i,pane] of split.panes.entries()){
    layer.mesh.getMatrixAt(i,print);
    const offset=Math.abs(print.elements[12]-pane.x),half=print.elements[0]/2;
    expect(offset-half).toBeGreaterThan(.025);
    expect(offset+half).toBeLessThan(pane.w/2);
  }
  layer.dispose();
});
