// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {STREET_LIFE} from './registry.mjs';
import {coffeeCounters,counterTrim} from './coffeeCounters.mjs';
import {CoffeeCounterLayer,coffeeGeometry} from './CoffeeCounterLayer';
import {buildStreetModel} from './streetModels.mjs';
import {windowPlan} from './shopWindows.mjs';
import {StreetLifeLayer} from './StreetLifeLayer';
import {makeTrack,TRACKS} from '../kartroyale/simulation.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';

const store=STREET_LIFE.storefronts.find(s=>s.id==='node/2609894078')!;
const site={...store,x:0,z:0,yaw:0,width:4.8};
const guards={clear:()=>true,avoid:()=>false,walks:[]};
it('preserves doors, previously dressed terraces and pedestrian clearance',()=>{
  const valid=coffeeCounters([site],guards);
  expect(valid.size).toBe(1);
  expect(coffeeCounters([site,{...site,id:'another'}],guards).size).toBe(1);
  for(const patch of [{terrace:true},{shallowMount:true},{width:3.1},{buildingId:''},
    {shop:'pharmacy'},{placementMatch:'estimated-adjacent-footprint'},{visualStyle:'bespoke'}]){
    expect(coffeeCounters([{...site,...patch}],guards).size).toBe(0);
  }
  for(const patch of [{clear:(p:{z:number})=>p.z<1.6},{avoid:()=>true},{blocked:()=>true},
    {walks:[{walk:true,a:[-10,1],b:[10,1],w:.6}]}]){
    expect(coffeeCounters([site],{...guards,...patch}).size).toBe(0);
  }
  const plan=windowPlan(site,buildStreetModel(site,'storefront').parts)!;
  for(const p of counterTrim(site,plan)){
    expect(p.p[0]+p.s[0]/2).toBeLessThan(plan.panes[1].x-plan.panes[1].w/2);
    expect(p.p[2]+p.s[2]/2).toBeLessThan(.341);
  }
});

it('encloses both furniture variants within the five checked disks, away from doors',()=>{
  for(const bakery of [false,true]){
    const geometry=coffeeGeometry(bakery);
    try{
      const pos=geometry.getAttribute('position');
      const light=geometry.getAttribute('counterLight');
      expect(light.count).toBe(pos.count);
      expect(light.array.some(x=>x>0)).toBe(true);
      expect(geometry.index!.count/3).toBeLessThan(6000);
      let max=0;
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),z=pos.getZ(i);
        const gap=Math.min(...[-.9,-.45,0,.45,.9].map(u=>Math.hypot(u-x,z-.81)));
        max=Math.max(max,gap);
      }
      expect(max).toBeLessThan(.56);
      expect(geometry.boundingBox!.max.x-4.2*.17).toBeLessThan(4.2*.165);
    }finally{geometry.dispose();}
  }
});

it('shares bounded geometry, respects reduced motion and battery, and disposes once',()=>{
  const layer=new CoffeeCounterLayer();
  const model=coffeeCounters([site],guards).get(site.id)!;
  const matrix=new T.Matrix4().makeRotationY(.6);
  const add=(battery=false)=>{for(let i=0;i<25;i++)layer.add(model,matrix,8,battery);layer.end();};
  layer.setNightRetail();
  layer.begin(0,false);
  layer.add(model,matrix,53,false);
  expect(layer.group.children).toHaveLength(0);
  add();
  const [counter,steam]=layer.group.children as T.InstancedMesh[];
  expect([counter.count,steam.count]).toEqual([8,16]);
  expect((counter.material as T.MeshStandardMaterial).emissiveIntensity).toBe(.84);
  layer.time(6);
  expect((steam.material as T.ShaderMaterial).uniforms.seconds.value).toBe(6);
  layer.begin(6,true);add(true);
  expect(counter.count).toBe(3);
  expect(steam.visible).toBe(false);
  vi.stubGlobal('matchMedia',()=>({matches:true}));
  try{
    layer.begin(7,false);add();
    expect(counter.visible).toBe(true);
    expect(steam.visible).toBe(false);
  }finally{vi.unstubAllGlobals();}
  const release=vi.spyOn(counter.geometry,'dispose');
  const releaseSteam=vi.spyOn(steam.material as T.Material,'dispose');
  layer.dispose();layer.dispose();
  expect(release).toHaveBeenCalledTimes(1);
  expect(releaseSteam).toHaveBeenCalledTimes(1);
  expect(layer.group.children).toHaveLength(0);
});

it('serves the full renderer only, excludes track incursions and retains the commercial registry',()=>{
  const spy=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
    (()=>new Proxy({}, {get:(o,key)=>key==='measureText'?()=>({width:80}):Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as unknown as typeof HTMLCanvasElement.prototype.getContext);
  const layer=new StreetLifeLayer();
  try{
    expect(layer.group.userData).toMatchObject({coffeeCounters:102,foodWindows:366});
    layer.update(0,store);
    const counter=layer.group.getObjectByName('Espresso counter') as T.InstancedMesh;
    expect(counter.count).toBeGreaterThan(0);
    const candidates=STREET_LIFE.storefronts.filter(s=>s.kind==='cafe'&&s.width>=4.2);
    for(const spec of TRACKS){
      const track=makeTrack(spec.id)!;
      const blocked=ribbonExclusion(track);
      const rows=coffeeCounters(candidates,{...guards,blocked});
      for(const area of rows.values())expect(blocked(area.x,area.z,1.25)).toBe(false);
    }
  }finally{layer.dispose();spy.mockRestore();}
},30000);
