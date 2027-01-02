// @vitest-environment jsdom
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {ReturnPanel} from './ReturnPanel';
import {ReturnLab} from './returnLab';
import {HALF_LENGTH,HALF_WIDTH,neutralInput} from './engine';

let host:HTMLDivElement, root:ReturnType<typeof createRoot>;
beforeEach(()=>{vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);host=document.createElement('div');document.body.append(host);root=createRoot(host)});
afterEach(()=>{act(()=>root.unmount());host.remove();vi.unstubAllGlobals()});
function render(lab:ReturnLab,aim=vi.fn()){
  act(()=>root.render(<ReturnPanel lab={lab} start={()=>{}} leave={()=>{}} aim={aim}/>));
  return aim;
}
const channel=(c:number)=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const rgb=(hex:string)=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const luma=(c:number[])=>c.map(channel).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
function contrast(fg:string,bg:number[]){return (luma(rgb(fg))+.05)/(luma(bg)+.05)}
it('preserves the exact map and ring touch target with a translucent live background and readable lines',()=>{
  const lab=new ReturnLab();lab.start('guided');render(lab);
  const map=host.querySelector<HTMLButtonElement>('.tt-lab-map')!;
  expect(map.disabled).toBe(true);
  const svg=map.querySelector('svg')!;
  const rect=svg.querySelector('rect')!;
  expect(svg.getAttribute('viewBox')).toBe('0 0 152.5 137');
  expect(rect.getAttribute('fill-opacity')).toBe('0.76');
  expect(rect.getAttribute('width')).toBe('152.5');
  expect(rect.getAttribute('height')).toBe('137');
  expect(svg.querySelector('path')?.getAttribute('stroke')).toBe('#e8f5f7');
  expect(svg.querySelector('circle')?.getAttribute('stroke')).toBe('#d5ff89');
  const bg=rgb('176881').map(c=>.76*c+.24);
  // Worst-case white backdrop for foreground lighter than map background.
  expect(contrast('e8f5f7',bg)).toBeGreaterThan(3);
  expect(contrast('d5ff89',bg)).toBeGreaterThan(3);
});
it('actual guided feed preserves incoming aim control and the same normalized pointer mapping',()=>{
  const lab=new ReturnLab();lab.start('guided');
  for(let i=0;i<100&&lab.stage!=='incoming';i++)lab.advance(.1,neutralInput());
  expect(lab.stage).toBe('incoming');
  const aim=render(lab),map=host.querySelector<HTMLButtonElement>('.tt-lab-map')!;
  expect(map.disabled).toBe(false);
  vi.spyOn(map,'getBoundingClientRect').mockReturnValue({left:20,top:30,width:152.5,height:137,right:172.5,bottom:167,x:20,y:30,toJSON(){return {}}});
  act(()=>map.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1,clientX:20+152.5*.75,clientY:30+137*.25})));
  expect(aim).toHaveBeenCalledTimes(1);
  expect(aim.mock.calls[0][0].x).toBeCloseTo(HALF_WIDTH*.5,2);
  expect(aim.mock.calls[0][0].z).toBeCloseTo(-HALF_LENGTH*.75,2);
  // Native keyboard activation still aims center, preserving accessibility.
  act(()=>map.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:0})));
  expect(aim.mock.calls[1][0]).toEqual({x:0,z:-HALF_LENGTH/2});
});
it('keeps the completed-placement review opaque and original line color',()=>{
  const lab=new ReturnLab();lab.stage='complete';render(lab);
  const svg=host.querySelector('.tt-lab-review svg')!;
  expect(svg.querySelector('rect')?.getAttribute('fill-opacity')).toBe('1');
  expect(svg.querySelector('path')?.getAttribute('stroke')).toBe('#a5d4df');
  expect(host.querySelector('.tt-lab-map')).toBeNull();
});
