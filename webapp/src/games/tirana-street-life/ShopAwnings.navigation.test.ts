// @vitest-environment node
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {expect,test} from 'vitest';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {ShopAwnings,cafeFascia,finishCafeArms} from './ShopAwnings';
import {awningPlan,cafeKitCover} from './awningPlan';
import {buildStreetModel} from './streetModels.mjs';
import {reviewedRetailSites} from './reviewedRetailSites.mjs';
import {shopTrim,windowPlan} from './shopWindows.mjs';
import {mottaGardenModels} from './mottaGarden.mjs';
import {todiVenues} from './todiVenues.mjs';
import {STREET_LIFE} from './registry.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {withVerifiedNeighbourhoodStorefront} from '../tirana-neighbourhood/verifiedStorefrontAnchors.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {boulevardStorefronts} from './boulevardBusinesses.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from './additionalCommercialFrontages.mjs';
import {ARTERIAL_FRONTAGES} from './arterialFrontageData.mjs';
import {LOCAL_SHOPS} from './districtShops.mjs';
import {arterialFrontageModel} from './arterialFrontageModel.mjs';

const reviewed=STREET_LIFE.storefronts.find(p=>p.id==='node/5723184088')!;
const branch={...reviewed,terrace:false};

test('the reviewed branch retains its exact width, palette and depth, without duplicate seams',()=>{
  const host=buildStreetModel(branch,'storefront');
  const trim=shopTrim(branch,windowPlan(branch,host.parts)!,host.parts);
  const original=JSON.stringify(host);
  const cover=awningPlan({...host,trim},branch)!;
  expect(cover.spans).toHaveLength(1);
  expect(cover.spans[0].mount).toBeGreaterThan(.333);
  const [s]=cover.spans;
  expect([s.width,s.depth,s.color,s.pattern]).toEqual([3.35,.88,0x582537,0]);
  expect(s.top-s.drop).toBeGreaterThan(2.5);
  expect(host.parts.filter(p=>cover.replace.has(p))).toHaveLength(4);
  for(const p of trim.filter(p=>p.pitch||p.p[2]>.87))expect(cover.replace.has(p)).toBe(true);
  expect(JSON.stringify(host)).toEqual(original);
  expect(awningPlan(host,{...branch,visualStyle:'bar-west-terrace'})).toBeUndefined();
  expect(awningPlan(buildStreetModel(branch,'store-detail'),branch)).toBeUndefined();
  const shallow={...branch,shallowMount:true};
  const rolled=awningPlan(buildStreetModel(shallow,'storefront'),shallow)!;
  expect(rolled.replace.size).toBe(0);
  expect(rolled.spans[0].back+rolled.spans[0].depth).toBeLessThan(.21);
});

test('retail pulls and canvas rails stay attached through near-detail swaps across the city',()=>{
  const catalogue=boulevardStorefronts([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]);
  let single=0,double=0,extended=0,rolled=0;
  for(const site of reviewedRetailSites(catalogue)){
    if(!pointInUrbanBounds(site,4))continue;
    const host=buildStreetModel({...site,terrace:false},'storefront');
    const plan=windowPlan(site,host.parts);
    if(plan){
      const door=plan.panes.at(-1)!;
      const pulls=host.parts.filter(p=>p.doorPull);
      const trim=shopTrim(site,plan,host.parts);
      expect(pulls.length,site.id).toBe(plan.panes.length===3?2:1);
      if(pulls.length===2)double++;else single++;
      for(const {p:[x,y,z]} of pulls){
        // The pane plane is 3 mm in front of the fallback glass.
        const feet=host.parts.filter(p=>p.shape==='box'&&p.p[0]===x&&p.s[1]===.028);
        expect(feet.length,site.id).toBe(2);
        for(const foot of feet){
          expect(foot.p[2]-foot.s[2]/2,site.id).toBeLessThanOrEqual(door.z-.003);
          expect(foot.p[2]+foot.s[2]/2,site.id).toBeGreaterThanOrEqual(z);
          expect(trim.some(p=>p.p[0]===x&&Math.abs(p.p[1]-foot.p[1])<.001&&p.p[2]===door.z),site.id).toBe(true);
        }
        const sleeves=trim.filter(p=>p.p[0]===x&&p.s[1]>.1&&p.s[1]<1);
        expect(sleeves.map(p=>p.p),site.id).toEqual([[x,y,z]]);
      }
    }
    const cover=awningPlan(host,site);
    if(!cover)continue;
    const lintel=host.parts.find(p=>p.p[1]===2.92&&p.s[1]===.14)!;
    const span=cover.spans[0],back=span.mount??span.back;
    const face=lintel.p[2]+lintel.s[2]/2;
    // Compare to the actual upper rail envelope from ShopAwnings.
    expect(face-back,site.id).toBeCloseTo(.002,5);
    expect(face,site.id).toBeLessThan(back+.083*(span.back+span.depth-back));
    expect(lintel.p[1]-lintel.s[1]/2,site.id).toBeLessThan(span.top);
    expect(lintel.p[1]+lintel.s[1]/2,site.id).toBeGreaterThan(span.top-.198*span.drop);
    if(cover.replace.size)extended++;else rolled++;
  }
  expect(single).toBeGreaterThanOrEqual(965);
  expect(double).toBeGreaterThanOrEqual(180);
  expect(extended).toBeGreaterThanOrEqual(150);
  expect(rolled).toBeGreaterThanOrEqual(234);
},30000);

test('Motta retains the safe supports and both wings of Vila 52 replace only cloth',()=>{
  const garden=mottaGardenModels({origin:[41.3275,19.8188],buildings:[{id:'1227869701'}],roads:[]},{clear:()=>true});
  const roof=garden.find(m=>m.id.startsWith('motta-garden-awning/'))!;
  const cover=awningPlan(roof)!;
  expect(roof.parts.filter(p=>p.shape==='cylinder'&&!cover.replace.has(p))).toHaveLength(4);
  expect(cover.spans[0].width).toBe(roof.parts[0].s[0]);
  const vila=todiVenues({...NEIGHBOURHOOD,roads:[]},[],{clear:()=>true,avoid:()=>false}).find(m=>m.key==='vila')!;
  const pair=awningPlan(vila)!;
  expect(pair.spans.map(s=>!!s.reverse)).toEqual([false,true]);
  expect(pair.replace.size).toBe(72);
  expect([...pair.replace].every(p=>p.p[1]>=2.628)).toBe(true);
});

test('the original Blender mesh is split only along the existing fascia boundary',async()=>{
  const file=readFileSync('public/assets/tirana-streets/neighbourhood/cafe.glb');
  const size=file.readUInt32LE(12);
  const data=JSON.parse(file.subarray(20,20+size).toString());
  // Retain original accessors. Omit unrelated image decoding in Node.

  data.materials=data.materials.map((m:{name:string})=>({name:m.name}));
  delete data.images;delete data.textures;
  // Leave the embedded binary chunk in place. Only the JSON shrinks.
  file.fill(32,20,20+size);
  file.write(JSON.stringify(data),20);
  const decoded=await new GLTFLoader().parseAsync(new Uint8Array(file).buffer,'');
  let count=0;
  decoded.scene.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    if(o.material.name==='Dark steel'){
      const steel=o.geometry.toNonIndexed();
      finishCafeArms(steel);
      steel.computeBoundingBox();
      expect(steel.boundingBox!.max.z).toBeCloseTo(1.465);
      steel.dispose();
    }
    if(o.material.name!=='Red canvas')return;
    const g=o.geometry.toNonIndexed();
    expect(cafeFascia(g)).toBe(true);
    expect(g.index!.count).toBe(36);
    expect(Array.from(g.index!.array).every(i=>g.attributes.position.getY(i)>2.95)).toBe(true);
    expect(cafeFascia(g)).toBe(false);
    g.dispose();count++;
  });
  expect(count).toBe(1);
});

test('the batch admits complete roofs, preserves rotated transforms and disposes both buffers',()=>{
  const root=new T.Group(),layer=new ShopAwnings(root);
  const {mesh}=layer,g=mesh.geometry;
  const m=new T.Matrix4().makeRotationY(1.2).setPosition(7,2,-12);
  const s=cafeKitCover('node/10057069633');
  const n=g.attributes.normal;
  expect(n.count/3).toBeLessThanOrEqual(380);
  for(let i=0;i<n.count;i+=3)expect(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))).toBeCloseTo(1,4);
  g.computeBoundingBox();
  expect(g.boundingBox!.min.y).toBe(-1);
  expect(g.boundingBox!.max.z).toBeLessThan(1);
  for(const low of [true,false]){
    layer.begin();
    const limit=low?8:24;
    for(let i=1;i<limit;i++)expect(layer.add([s],m,low)).toBe(true);
    expect(layer.add([s,s],m,low)).toBe(false);
    layer.end();
    expect(mesh.count).toBe(limit-1);
    const world=new T.Matrix4();mesh.getMatrixAt(0,world);
    expect(world.elements[13]).toBeCloseTo(s.top+2);
    expect(world.elements[12]).toBeCloseTo(7+s.back*Math.sin(1.2));
  }
  layer.begin();layer.end();expect(mesh.visible).toBe(false);
  let released=0;
  mesh.addEventListener('dispose',()=>released++);
  g.addEventListener('dispose',()=>released++);
  (mesh.material as T.Material).addEventListener('dispose',()=>released++);
  layer.dispose();expect(released).toBe(3);
  expect(root.children).toHaveLength(0);
});

test('measure distinct candidates from the primary, compact and neighbourhood catalogues',()=>{
  const ids=new Set<string>();
  let deployed=0,rolled=0,arterial=0,kit=0;
  for(const s of boulevardStorefronts([...STREET_LIFE.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES])){
    if(!pointInUrbanBounds(s,4))continue;
    const c=awningPlan(buildStreetModel(s,'storefront'),s);
    if(c){ids.add(s.id);if(c.replace.size)deployed++;else rolled++;}
  }
  for(const s of [...ARTERIAL_FRONTAGES,...LOCAL_SHOPS]){
    if(pointInUrbanBounds(s,4)&&awningPlan(arterialFrontageModel(s),s)){ids.add(s.id);arterial++;}
  }
  for(const s of NEIGHBOURHOOD.storefronts.map(withVerifiedNeighbourhoodStorefront)){
    if(s.model==='cafe'&&!['greengrocer','supermarket','convenience','marketplace'].includes(s.shop||s.kind)){
      ids.add(s.id);kit++;
    }
  }
  console.log({deployed,rolled,arterial,kit,distinct:ids.size});
  expect(ids.size).toBe(deployed+rolled+arterial+kit);
  expect(ids.size).toBeGreaterThan(1100);
},30000);
