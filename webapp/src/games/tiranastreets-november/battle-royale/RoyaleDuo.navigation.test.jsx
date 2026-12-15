import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {RoyaleDuo,RoyaleMapBreak,nearestStreet} from './RoyaleDuo';
import {RoyaleTrailReview} from './RoyaleTrail';
import {RoyaleTrail} from './royaleTrail.mjs';

const player={x:0,z:0,y:0,heading:0,health:100};
const zone={x:0,z:0,radius:100};
const ally={x:6,z:0,y:3,health:74,stamina:50,intent:'zone',effort:'walk'};
const signal={canCall:true,cooldown:0,active:false};
const street={a:[-25,4],b:[25,4],name:'Rruga e Durrësit',kind:'secondary'};

describe('Battle Royale Duo and pause map',()=>{
 let root,node;
 const render=content=>act(()=>root.render(content));
 const click=text=>act(()=>Array.from(node.querySelectorAll('button')).find(b=>b.textContent.includes(text)).click());
 beforeEach(()=>{
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  node=document.createElement('div');
  document.body.appendChild(node);
  root=createRoot(node);
 });
 afterEach(()=>{
  act(()=>root.unmount());
  node.remove();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
 });
 it('respects finite road ends, distance and overpasses',()=>{
  const far={...street,name:'Far',a:[40,0],b:[42,0]};
  const bridge={...street,name:'Bridge',a:[-2,0],b:[2,0],bridge:true};
  const tunnel={...bridge,bridge:false,tunnel:true};
  expect(nearestStreet([far,bridge,tunnel],0,0)).toBe('');
  expect(nearestStreet([street,far,bridge,tunnel],0,0)).toBe(street.name);
 });
 it('displays actual activity while called, disables repeat calls and removes an eliminated teammate',()=>{
  const call=vi.fn();
  const show=(a,s)=>render(<RoyaleDuo ally={a} signal={s} player={player} call={call}/>);
  show(ally,signal);
  expect(node.textContent).toContain('6 m · E');
  expect(node.textContent).toContain('Above');
  expect(node.querySelector('meter').value).toBe(50);
  click('COME HERE');
  show(ally,{...signal,canCall:false,active:true});
  expect(node.textContent).toContain('Returning to zone');
  click('CALLED');
  show({...ally,intent:'buddy',blocked:true},{...signal,canCall:false,cooldown:2.8});
  expect(node.textContent).toContain('Finding a route');
  click('3s');
  for(const [kind,label] of [['pace','Keeping pace'],['yield','Making room'],['trail','Following trail'],
    ['route','Finding a route'],['detour','Taking a detour']]){
   show({...ally,intent:'buddy',navigation:kind},signal);
   expect(node.textContent).toContain(label);
  }
  expect(call).toHaveBeenCalledTimes(1);
  show({...ally,health:0},signal);
  expect(node.textContent).toBe('');
 });
 it('shows the approach, ready hold, actual recovery and ring meeting separately',()=>{
   const status=(aid,pulse=0)=>render(<RoyaleDuo ally={{...ally,y:0,intent:'buddy',aid,pulse}} signal={signal} player={player}/>);
   for(const [aid,label] of [['joining','Joining relay'],['ready','Ready at relay'],['sharing','Sharing relay'],['inside','Meet inside ring']]){
     status(aid);
     expect(node.textContent).toContain(label);
     expect(node.textContent).not.toContain('Recovered HP');
   }
   status('sharing',1);
   expect(node.textContent).toContain('Recovered HP');
   expect(node.querySelector('meter').value).toBe(50);
 });
 it('switches scale without resuming, and keeps solo maps free of teammate controls',()=>{
  const resume=vi.fn();
  render(<RoyaleMapBreak map={{zone,player,roads:[street]}} resume={resume} y={0}/>);
  expect(node.textContent).toContain('Near '+street.name);
  expect(node.textContent).toContain('60 m');
  expect(node.querySelector('.tsc-duo-link')).toBeNull();
  click('Street');
  expect(node.textContent).toContain('15 m');
  click('Round');
  expect(node.textContent).toContain('60 m');
  expect(resume).not.toHaveBeenCalled();
  click('Resume');
  expect(resume).toHaveBeenCalledTimes(1);
 });
 it('uses actual Duo separation and floors on both paused map scales',()=>{
  const show=(x,partner)=>render(<RoyaleMapBreak map={{zone,player:{...player,x},ally:partner,roads:[]}}
   y={0} ally={partner} signal={signal} resume={vi.fn()}/>);
  const badge=()=>node.querySelector('[data-ally]')?.getAttribute('data-ally');
  // Both are projected to the east border of the round map.
  show(240,{...ally,x:170,y:0});
  expect(badge()).toBe('bearing');
  expect(node.querySelector('[data-ally] g').getAttribute('transform')).toBe('rotate(-90)');
  click('Street');
  expect(badge()).toBe('bearing');
  show(0,{...ally,x:0});
  expect(badge()).toBe('above');
  expect(node.textContent).toContain('3 m Above');
  show(0,{...ally,x:0,y:-2});
  expect(badge()).toBe('below');
  show(0,{...ally,x:2,y:0});
  expect(badge()).toBe('near');
  show(0,{...ally,x:NaN});
  expect(badge()).toBeUndefined();
  expect(node.innerHTML).not.toContain('NaN');
  show(0,{...ally,health:0});
  expect(badge()).toBeUndefined();
 });
 it('pairs the two paths and restores historical teammate state on seek',()=>{
  const sim={player,body:{grounded:true,y:0}},partner={...ally,y:0};
  const trail=new RoyaleTrail(sim,zone,partner);
  for(let i=1;i<=12;i++){
   partner.x-=.2;
   partner.health--;
   trail.step(sim,zone,i*.2,0,i===12,partner);
  }
  render(<RoyaleTrailReview trail={trail.view} roads={[]}/>);
  click('Review route');
  const stats=()=>node.querySelector('.tsc-trail-partner').textContent;
  expect(stats()).toContain('62 HP');
  expect(stats()).toContain('2s together');
  click('Prev');
  expect(stats()).toContain('74 HP');
  expect(stats()).toContain('0s together');
 });
});
