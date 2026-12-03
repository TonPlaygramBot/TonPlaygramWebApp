// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import {afterEach,beforeEach,expect,test,vi} from 'vitest';
import {WeaponSwitcher,type WeaponSlot} from './WeaponSwitcher';
import {WEAPONS,WEAPON_BY_ID,STARTER_WEAPON} from './shared/weapons.mjs';
import {CHAPTER_IDS,createCampaign} from './street-career/campaignCore.mjs';
import {collectWeapon} from './shared/cityPopulation.mjs';
import type {Mission,Player} from './shared/engine.mjs';

vi.mock('../tirana-east/terrainCore.mjs',()=>({groundHeight:()=>0}));
vi.mock('./shared/world.mjs',()=>({WORLD:{buildings:[]}}));
vi.mock('./shared/streetLayout.mjs',()=>({onCarriageway:()=>false}));
vi.mock('../tirana-city-source/footprintIndex.mjs',()=>({footprintIndex:()=>()=>[]}));
vi.mock('./shared/shopLayout.mjs',()=>({shopLayout:()=>null}));
vi.mock('./street-career/actionChapters.mjs',()=>({ACTION_CHAPTER_IDS:[]}));
vi.mock('./shared/streetOperations.mjs',()=>({OPERATION_IDS:[]}));
vi.mock('./street-career/checkpointCore.mjs',()=>({normalizeCheckpoint:()=>null,normalizePickupState:()=>({})}));
vi.mock('./street-career/CityEconomySimulation.mjs',()=>({normalizeCityEconomy:()=>({})}));
vi.mock('./street-career/missionDirectorCore.mjs',()=>({createMissionDirector:()=>null,missionGrade:()=>null}));

let host:HTMLDivElement,root:Root;
const sample=['adaptiveCombatRifleAttack','vityazAttack','makarovAttack','polyPistol01Attack','polyShotgun01Attack'];
const equip=vi.fn<(id:string)=>boolean>();
const slots=(ids:string[]):WeaponSlot[]=>[
 {id:'',label:'Hands',icon:'✋'},
 ...ids.map(id=>{const w=WEAPON_BY_ID.get(id)!;return {id,label:w.label,category:w.category,ammo:2,reserve:18,thumbnail:'/example.webp'};})
];
const draw=(weapons=slots(sample),selected=sample[0],disabled=false)=>act(()=>{
 root.render(<WeaponSwitcher weapons={weapons} selected={selected} disabled={disabled} onSelect={equip}/>);
});
const clicks=(selector:string)=>act(()=>host.querySelector<HTMLButtonElement>(selector)!.click());

beforeEach(()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
 host=document.createElement('div');document.body.append(host);root=createRoot(host);
 equip.mockReset().mockReturnValue(true);window.localStorage.clear();
});
afterEach(()=>{act(()=>root.unmount());host.remove();});
test('an actual fourth and fifth pickup stay in the bag and can be equipped from it',()=>{
 const player:Player={
   id:'local',name:'Turi',x:0,z:0,heading:0,speed:0,carId:null,index:0,finished:false,failed:false,
   finishTime:null,heat:0,health:100,armor:0,cash:100,wanted:0,lastCrime:0,lastDamage:0,respawnAt:0,
   nextShot:0,reloadAt:0,weapon:sample[0],inventory:Object.fromEntries(sample.slice(0,3).map(id=>[id,{ammo:4,reserve:0}])),
   kills:0,shopMessage:'',input:{x:0,y:0,yaw:0,fast:false,brake:false,fire:false,seq:0},inputAt:0,lastAction:0
 };
 const state={elapsed:1,pickups:sample.slice(3).map((id,n)=>({id:`pickup${n}`,weapon:id,x:0,z:0,ammo:4,collected:false}))};
 expect(collectWeapon(state,player,'pickup0')).toBe(true);
 expect(collectWeapon(state,player,'pickup1')).toBe(true);
 expect(Object.keys(player.inventory)).toHaveLength(5);
 const chapters:Mission[]=CHAPTER_IDS.map(id=>({id,title:id,district:'fixture',type:'walk',description:'',time:120,reward:0,stops:[]}));
 const campaign=createCampaign(chapters,WEAPONS,STARTER_WEAPON);
 expect(campaign.save(window.localStorage,campaign.saveExplore(campaign.fresh(),player))).toBe(true);
 const restored=campaign.load(window.localStorage).loadout;
 expect(restored.weapon).toBe(player.weapon);
 expect(sample.every(id=>Object.hasOwn(restored.inventory,id))).toBe(true);
 // Hands/pocket defaults may also appear in the real campaign. Limit this
 // fixture presentation to these five cards to exercise overflow deterministically.
 draw(slots(sample.filter(id=>Object.hasOwn(restored.inventory,id))),restored.weapon);
 expect(host.querySelectorAll('.ts-weapon-rail [aria-pressed]')).toHaveLength(4);
 expect(host.querySelector('.ts-weapon-rail [aria-pressed="true"]')?.getAttribute('aria-label')).toContain(WEAPON_BY_ID.get(sample[4])!.label);
 clicks('.ts-weapon-all');
 expect(host.querySelectorAll('.ts-weapon-bag-slot')).toHaveLength(6);
 clicks('.ts-weapon-bag-slot:nth-child(5) > button:first-child');
 expect(equip).toHaveBeenCalledWith(sample[3]);
 expect(host.querySelector('#ts-weapon-bag')).toBeNull();
});
test('keyboard can navigate the rail, switch gear, and close the nonmodal bag',()=>{
 draw();
 const first=host.querySelector<HTMLButtonElement>('.ts-weapon-rail>button')!;
 act(()=>first.focus());
 act(()=>{first.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));});
 expect(document.activeElement?.getAttribute('aria-keyshortcuts')).toBe('2');
 act(()=>{window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit3'}));});
 expect(equip).toHaveBeenLastCalledWith(sample[2]);
 clicks('.ts-weapon-all');
 const close=host.querySelector<HTMLButtonElement>('.ts-weapon-picker header button')!;
 expect(document.activeElement).toBe(close);
 act(()=>{close.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));});
 expect(document.activeElement).toBe(host.querySelector('.ts-weapon-all'));
});
test('blocked switching does not fake the equipped state; disabled HUD never switches',()=>{
 equip.mockReturnValue(false);draw();
 clicks('.ts-weapon-rail>button:nth-child(2)');
 expect(host.querySelector('[role="status"]')?.textContent).toContain('Finish your current action');
 expect(host.querySelector('.ts-weapon-rail>button:first-child')?.getAttribute('aria-pressed')).toBe('true');
 draw(slots(sample),sample[0],true);equip.mockClear();
 clicks('.ts-weapon-rail>button:nth-child(2)');
 act(()=>{window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit3'}));});
 expect(equip).not.toHaveBeenCalled();
});
