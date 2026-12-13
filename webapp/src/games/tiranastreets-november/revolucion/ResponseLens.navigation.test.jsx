import { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test } from 'vitest';
import { begin, step } from './campaign.mjs';
import { preset } from './session.mjs';
import { contactResponse, stepResponse } from './playerResponse.mjs';
import { drawResponse, ResponseLens } from './ResponseLens';

globalThis.IS_REACT_ACT_ENVIRONMENT=true;
test('camera-relative contact, wet and sting are independent and do not replace touch controls',()=>{
  const container=document.createElement('main');
  const lens=createRef();
  const root=createRoot(container);
  try {
    act(()=>root.render(<ResponseLens lens={lens}/>));
    const node=lens.current;
    const s=begin(0,false,preset('free'));
    expect(node.hidden).toBe(true);
    expect(node.getAttribute('aria-hidden')).toBe('true');
    expect(node.querySelector('button,[tabindex]')).toBeNull();
    s.contact.distress=.75;
    s.wet=3.6;
    contactResponse(s.feedback,-1,0,true);
    stepResponse(s,.08);
    drawResponse(node,s);
    expect(node.hidden).toBe(false);
    expect(node.dataset.blocked).toBe('true');
    expect(node.style.getPropertyValue('--bearing')).toBe(Math.PI/2+'rad');
    expect(+node.style.getPropertyValue('--splashes')).toBeGreaterThan(0);
    expect(+node.style.getPropertyValue('--sting')).toBe(.75);
    const frozen=node.getAttribute('style');
    drawResponse(node,s);
    expect(node.getAttribute('style')).toBe(frozen);

    s.session.camera.yaw=Math.PI/2;
    drawResponse(node,s);
    expect(node.style.getPropertyValue('--bearing')).toBe('0rad');
    for(const camera of ['overview','spectator']) {
      s.session.camera.kind=camera;
      drawResponse(node,s);
      expect(node.hidden).toBe(true);
    }
    s.session.camera.kind='follow';
    drawResponse(node,s);
    expect(node.hidden).toBe(false);
    for(let i=0;i<220;i++)step(s,{x:0,y:0},1/60);
    drawResponse(node,s);
    expect(node.hidden).toBe(true);
  } finally {
    act(()=>root.unmount());
  }
  expect(lens.current).toBeNull();
});

test('vision and aim cues follow separate equipment, pause and the active camera',()=>{
  const lens=createRef();
  const root=createRoot(document.createElement('main'));
  try {
    act(()=>root.render(<ResponseLens lens={lens}/>));
    const node=lens.current;
    const s=begin(0,false,preset('free'));
    Object.assign(s.session.camera,{kind:'first',arcade:true});
    Object.assign(s.duel.light,{phase:'cloud',x:0,y:.22,z:-.8,age:.1});
    const update=()=>{
      for(let i=0;i<60;i++)stepResponse(s,1/60);
      drawResponse(node,s);
    };
    update();
    expect(node.dataset.veil).toBe('true');
    expect(node.dataset.focus).toBe('true');
    expect(node.style.getPropertyValue('--veil')).toBe('1.000');
    const frozen=node.outerHTML;
    stepResponse(s,0);
    drawResponse(node,s);
    expect(node.outerHTML).toBe(frozen);
    s.equipped.goggles=true;
    update();
    expect(node.dataset.veil).toBe('false');
    expect(node.dataset.focus).toBe('true');
    s.equipped.mask=true;
    update();
    expect(node.dataset.focus).toBe('false');
    s.session.camera.kind='spectator';
    drawResponse(node,s);
    expect(node.hidden).toBe(true);
  } finally {
    act(()=>root.unmount());
  }
  expect(lens.current).toBeNull();
});
