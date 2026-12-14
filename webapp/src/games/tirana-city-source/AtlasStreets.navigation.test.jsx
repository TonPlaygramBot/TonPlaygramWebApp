import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {AtlasSearch,AtlasStreets,mapPick} from './AtlasStreets';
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
