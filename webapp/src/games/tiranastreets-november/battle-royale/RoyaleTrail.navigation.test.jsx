import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {RoyaleSprint,RoyaleTrailReview} from './RoyaleTrail';
import {RoyaleTrail} from './royaleTrail.mjs';

describe('Battle Royale traversal controls',()=>{
 let root,node;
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
  vi.useRealTimers();
 });
 it('uses a single sprint command on touch and supports keyboard activation',()=>{
  const toggle=vi.fn();
  const render=enabled=>act(()=>root.render(<RoyaleSprint trail={{reserve:'charging',meters:19}} stamina={54} active={false} enabled={enabled} toggle={toggle}/>));
  render(true);
  const button=node.querySelector('button');
  expect(button.textContent).toContain('19 / 40 m');
  expect(button.getAttribute('aria-pressed')).toBe('false');
  act(()=>{
   button.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true,cancelable:true}));
   button.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
  });
  expect(toggle).toHaveBeenCalledTimes(1);
  act(()=>button.click());
  expect(toggle).toHaveBeenCalledTimes(2);
  render(false);
  act(()=>button.click());
  expect(toggle).toHaveBeenCalledTimes(2);
 });
 it('unlocks review only after finish, seeks milestones, plays and clears timers on close',()=>{
  vi.useFakeTimers();
  const sim={player:{x:0,z:0,health:100},body:{grounded:true}};
  const zone={x:0,z:0,radius:12},trail=new RoyaleTrail(sim,zone);
  const render=()=>act(()=>root.render(<RoyaleTrailReview trail={trail.view} roads={[]}/>));
  const click=text=>act(()=>Array.from(node.querySelectorAll('button')).find(b=>b.textContent.includes(text)).click());
  const event=()=>node.querySelector('.tsc-trail-stats strong').textContent;
  render();
  expect(node.querySelector('button')).toBeNull();
  for(let i=1;i<=20;i++){
   sim.player.x=i;
   trail.step(sim,zone,i*.2,0,i===20);
  }
  render();
  click('Review route');
  expect(event()).toBe('Finish');
  click('Prev');
  expect(event()).toBe('Outside zone');
  click('Prev');
  expect(event()).toBe('Touchdown');
  click('Next');
  expect(event()).toBe('Outside zone');
  click('Play');
  act(()=>vi.advanceTimersByTime(500));
  expect(event()).toBe('Finish');
  click('Play');
  expect(event()).toBe('Touchdown');
  act(()=>vi.advanceTimersByTime(220));
  click('Pause');
  expect(event()).toBe('In zone');
  click('Play');
  click('Hide route');
  expect(vi.getTimerCount()).toBe(0);
 });
});
