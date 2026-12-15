import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {AtlasSearch,AtlasStreets,landmarkLabels,mapPick} from './AtlasStreets';
import {streetIndex} from './streetAtlas.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const roads=[{name:'Rruga Myslym Shyri',a:[14,130],b:[274,130],walk:false,w:10}];
const index=streetIndex({roads,bounds:[0,0,500,500]});
const street=index.keys.get(roads[0].name);
const list=Array.from({length:18},(_,i)=>({id:'atm'+i,x:i,z:50,name:'ATM Tirana '+i}));
let root,host,select;
beforeEach(()=>{
 host=document.createElement('div');document.body.append(host);
 root=createRoot(host);select=vi.fn();
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
async function search(text){
 const field=host.querySelector('input');
 await act(async()=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,text);
  field.dispatchEvent(new Event('input',{bubbles:true}));
 });
 return field;
}
const render=()=>act(async()=>root.render(<AtlasSearch index={index} list={list} anchor={{x:91,z:50}} select={select}/>));

it('commits a projected pin on Enter, defers IME input and clears the mobile result list',async()=>{
 await render();
 const field=await search('rr. myslym');
 const enter=isComposing=>act(async()=>field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing})));
 await enter(true);
 expect(select).not.toHaveBeenCalled();
 await enter(false);
 expect(select).toHaveBeenCalledWith(expect.objectContaining({x:91,z:130,name:roads[0].name}));
 expect(field.value).toBe('');
 expect(host.querySelector('.tr-street-results')).toBeNull();
});

it('retains literal business names containing a junction separator',async()=>{
 const places=['Land&co','Left & Right Hostel'].map((name,i)=>({id:'shop'+i,name,x:i,z:90}));
 const findJunctions=()=>({places:[],hint:'No mapped junction.'});
 await act(async()=>root.render(<AtlasSearch index={index} list={places} anchor={{x:0,z:0}}
  select={select} findJunctions={findJunctions}/>));
 for(const [i,query] of ['Land&co','left & right'].entries()){
  const field=await search(query);
  await act(async()=>field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})));
  expect(select).toHaveBeenLastCalledWith(places[i]);
 }
});

it('paginates local results, resets on a new query and dismisses without selecting',async()=>{
 await render();
 const field=await search('bankomat');
 const buttons=()=>host.querySelectorAll('button');
 expect(buttons()).toHaveLength(13);
 await act(async()=>host.querySelector('button:last-child').click());
 expect(buttons()).toHaveLength(18);
 await search('unlisted street');
 expect(host.querySelector('[role=status]')).toBeTruthy();
 await act(async()=>field.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));
 expect(field.value).toBe('');
 expect(select).not.toHaveBeenCalled();
 await search('ATM');
 await act(async()=>buttons()[2].click());
 expect(select).toHaveBeenCalledWith(list[2]);
});

it('preserves visible services, projects a label tap and never magnetizes distant taps to a line',async()=>{
 const p={x:130,z:113};
 expect(mapPick(p,1,[p],[],street,street)).toBe(p);
 expect(mapPick(p,1,[],[],street).name).toBe('Dropped pin');
 expect(mapPick(p,1,[],[],undefined,street)).toMatchObject({x:130,z:130,name:street.name});
 expect(mapPick({x:111,z:123},1,[],[],street)).toMatchObject({x:111,z:130});
 await act(async()=>root.render(<svg><AtlasStreets roads={roads} index={index} view={{x:0,z:0,w:360,h:360}}
  width={360} selected={street} landmarks={[]} pins={[]} marker={null}/></svg>));
 expect(host.querySelector('text').getAttribute('data-street')).toBe(street.name);
 expect(host.querySelector('path').getAttribute('d')).toBe('M14,130L274,130');
});

it('accepts the outer edge of a rendered storefront pin without snapping to a hidden one',()=>{
 const shop={name:'Bakery',x:0,z:0,retail:'node/1'};
 expect(mapPick({x:22,z:0},2,[shop],[])).toBe(shop);
 expect(mapPick({x:22,z:0},2,[],[]).name).toBe('Dropped pin');
});

it('separates both sides of Piramida in the bus filter and hands an onward stop to the map',async()=>{
 const {ShopFilters,ShopPins,PlatformDetails,useShopAtlas}=await import('./ShopAtlas');
 const {WORLD}=await import('../tiranastreets-november/shared/world.mjs');
 const {platformDirectory}=await import('../tirana-street-life/platformDirectory');
 const stop=platformDirectory().byNode.get(3983790103);
 const saved=[{id:stop.id,name:'My bus',x:stop.x,z:stop.z}];
 const view={x:stop.x-180,z:stop.z-180,w:360,h:360};
 function Panel(){
  const atlas=useShopAtlas(WORLD,list,saved,'places',view,360,[],stop,stop);
  return <>
   <ShopFilters {...atlas}/>
   <AtlasSearch list={atlas.search} index={null} anchor={stop} select={select} group={atlas.group}/>
   <svg><ShopPins pins={atlas.pins} selected={atlas.activePin} scale={1}/></svg>
   <PlatformDetails stop={atlas.selected} select={select}/>
   <output>{atlas.saved[0].name} · {atlas.saved[0].lines[0].ref}</output>
  </>;
 }
 await act(async()=>root.render(<Panel/>));
 expect(host.querySelector('output').textContent).toBe('My bus · L2');
 await act(async()=>host.querySelector('.tr-shop-types button').click());
 const field=host.querySelector('select');
 const choose=ref=>act(async()=>{
  field.value=ref;
  field.dispatchEvent(new Event('change',{bubbles:true}));
 });
 await choose('L2');
 await search('Piramida');
 const hits=host.querySelectorAll('.tr-street-results button');
 expect(hits).toHaveLength(2);
 expect(hits[0].textContent).toContain('L2 → Barrikadat');
 expect(hits[1].textContent).toContain('L2 → TEG');
 await act(async()=>hits[0].click());
 expect(select).toHaveBeenCalledWith(expect.objectContaining({id:stop.id}));
 const details=host.querySelector('details');
 await act(async()=>details.querySelector('summary').click());
 await act(async()=>details.querySelector('button').click());
 expect(select).toHaveBeenLastCalledWith(platformDirectory().byNode.get(stop.lines[0].onward[0]));
 const pins=()=>Array.from(host.querySelectorAll('svg title'),t=>t.textContent);
 expect(pins()).toContain('Piramida');
 await choose('L11');
 expect(pins()).not.toContain('Piramida');
},60000);

it('keeps dense landmark names clear of each other, route legs, marker pins and the zoom column',()=>{
 const view={x:0,z:0,w:360,h:360}, centre={name:'Qendra',x:140,z:120};
 const place=(list,pins=[],route=[])=>landmarkLabels(list,view,360,pins,route);
 const labels=place([centre,{...centre,x:141,name:'Opera'},{...centre,x:142,name:'Banka'}]);
 expect(labels).toHaveLength(2);
 expect(labels[0].x).toBeGreaterThan(centre.x);
 expect(labels[1].x).toBeLessThan(centre.x-40);
 expect(place([centre],[{x:180,z:109}])[0].x).toBeLessThan(centre.x);
 expect(place([centre],[],[{x:0,z:110},{x:359,z:110}])).toEqual([]);
 expect(place([centre],[],[{x:190,z:200},{x:160,z:45}])[0].x).toBeLessThan(centre.x);
 expect(place([{...centre,x:282}])[0].x).toBeLessThan(282);
 expect(place([{...centre,x:8,z:35}])).toEqual([]);
 expect(place([centre],[],[{x:0,z:300},{x:240,z:300}])).toHaveLength(1);
});
