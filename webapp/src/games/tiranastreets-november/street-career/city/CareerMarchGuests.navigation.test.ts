// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createCrowd } from '../../revolucion/crowdSim.mjs';
import { createField } from '../../revolucion/fieldTeams.mjs';
import { humanoidBones } from '../humanoidRig.mjs';
import { openCityEvents } from './events.mjs';
import { careerGuestRoster, type GuestRoster } from './careerGuestRoster';
import { CareerMarchGuests } from './CareerMarchGuests';
import { guestVisit } from './venueGuestPolicy.mjs';

afterEach(()=>vi.unstubAllGlobals());

it('assigns a single district to each of 16 guests and 4 companions, independent of camera order',()=>{
  const events=openCityEvents(0);
  const ids=(roster:GuestRoster)=>Array.from(roster.values()).flat(2).map(g=>g.id);
  const roster=careerGuestRoster(events);
  expect(roster.size).toBe(7);
  expect(careerGuestRoster([...events].reverse())).toEqual(roster);
  expect(careerGuestRoster(openCityEvents(12*60*1000))).toEqual(roster);
  const actors=ids(roster);
  expect(new Set(actors).size).toBe(20);
  expect(actors.filter(id=>id.includes('turi'))).toEqual(['media-turi']);
  for(const parties of roster.values())expect([2,3]).toContain(parties.flat().length);
  for(let mask=0;mask<128;mask++){
    const active=events.filter(e=>mask&(1<<e.district));
    const plan=careerGuestRoster(events.map(e=>active.includes(e)?e:{...e,phase:'recovery'}));
    expect(plan.size).toBe(active.length);
    expect(ids(plan).sort()).toEqual(mask?[...actors].sort():[]);
    for(const {district} of active){
      const home=roster.get(district)!;
      expect(plan.get(district)!.slice(0,home.length)).toEqual(home);
    }
  }
});

it('animates real guest skins on distinct moving crowd agents and transfers ownership atomically',async()=>{
  const calls:string[]=[];
  const load=(url:string)=>readFileSync(new URL('../../../../../public'+url,import.meta.url));
  const nativeFetch=globalThis.fetch;
  vi.stubGlobal('self',globalThis);
  vi.stubGlobal('fetch',async(url:string,init:RequestInit)=>{
    if(typeof url!=='string'||!url.startsWith('/assets/'))return nativeFetch(url,init);
    calls.push(url);
    return new Response(load(url));
  });
  vi.stubGlobal('createImageBitmap',async(blob:Blob)=>{
    const png=new DataView(await blob.arrayBuffer());
    return {width:png.getUint32(16),height:png.getUint32(20),close(){}};
  });
  const ctx=new Proxy({},{get:()=>()=>{}});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  const loader=new GLTFLoader().register(()=>({name:'stub-image',loadTexture:async()=>new T.Texture()}));
  const originals=new Map<number,T.Object3D>();
  for(const id of [2,3]){
    const bytes=load('/assets/tirana-streets/population/citizen-'+id+'.glb');
    originals.set(id,(await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene);
  }
  const makeFrame=(index:number,x:number)=>{
    const crowd=createCrowd(60,321,50,index,true,true);
    createField(crowd);
    return {index,x,y:0,z:0,yaw:0,crowd};
  };
  const a=makeFrame(1,0),b=makeFrame(2,8);
  const party=guestVisit(1).map(asset=>({asset,id:asset.id}));
  const roster:GuestRoster=new Map([[1,[party]],[2,[[{media:2,id:'media-turi'}],[{media:3,id:'media-ali'}]]]]);
  const reserved=new Set<string>(),citizenAssets=new Set<string>();
  const root=new T.Group(),eye=new T.Vector3(0,1.6,-27);
  const layer=new CareerMarchGuests(root,{roster,reserved,citizenAssets,source:id=>originals.get(id),budget:()=>4});
  try{
    const draw=(t:number)=>layer.update(a,[b],eye,t,false);
    draw(0);
    expect(calls).toEqual([party[0].asset.url]);
    expect(root.getObjectByName('Turi Media')).toBeDefined();
    expect(layer.replaced.size).toBe(2);
    expect(root.getObjectByName('Ali · hood')).toBeDefined();
    expect(root.getObjectByName('Ali · smoked mirror lens')).toBeDefined();
    expect([...citizenAssets].sort()).toEqual(['tirana-citizen-2','tirana-citizen-3']);
    await vi.waitFor(()=>{
      draw(.1);
      expect([2,4]).toContain(layer.replaced.size);
      expect(layer.replaced.size).toBe(4);
    },{timeout:20000,interval:40});
    expect(calls).toEqual(party.map(g=>g.asset.url));
    expect(reserved.size).toBe(4);
    const actor=root.getObjectByName('Career · '+party[0].id)!;
    const body=actor.children[0],person=a.crowd.agents[actor.userData.actor];
    const hand=humanoidBones(body).get('leftarm')!;
    const start=hand.quaternion.clone();
    person.z-=.6;person.gait!.stride=1;person.gait!.cycle=.25;person.chanting=true;
    draw(.6);
    expect(hand.quaternion.angleTo(start)).toBeGreaterThan(.03);
    expect(body.position.z).toBeCloseTo(person.z);
    person.scattered=true;
    draw(.8);
    expect(body.userData.activity).toBe('shelter');
    const helper=root.getObjectByName('Career · '+party[1].id)!;
    const volunteer=a.crowd.agents[helper.userData.actor];
    expect(volunteer.helper).toBe(true);
    volunteer.aiding=1;
    draw(.9);
    expect(helper.children[0].userData.activity).toBe('help');
    layer.update(b,[a],eye,1,false);
    expect(root.getObjectByName('Career · '+party[0].id)).toBe(actor);
    expect(layer.replaced.size).toBe(4);
    person.hidden=true;
    draw(1.1);
    expect(layer.replaced.size).toBe(2);
    expect(reserved.size).toBe(2);
    expect(root.getObjectByName('Career · '+party[0].id)).toBeUndefined();
  }finally{layer.clear();}
  expect(root.children).toHaveLength(0);
  expect(reserved.size).toBe(0);
  expect(citizenAssets.size).toBe(0);
  expect(originals.get(3)!.getObjectByName('Phone')).toBeUndefined();
  expect(originals.get(2)!.getObjectByName('Ali · hood')).toBeUndefined();
},45000);
