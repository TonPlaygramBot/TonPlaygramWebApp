import { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test } from 'vitest';
import { begin, step } from './campaign.mjs';
import { preset } from './session.mjs';
import { contactResponse, pepperExposure, stepResponse } from './playerResponse.mjs';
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

test('a sustained cloud blurs the world once for 2–3 seconds without hiding controls or looping',()=>{
  const lens=createRef();
  const root=createRoot(document.createElement('main'));
  try {
    act(()=>root.render(<ResponseLens lens={lens}/>));
    const node=lens.current;
    const s=begin(0,false,preset('free'));
    Object.assign(s.session.camera,{kind:'first',arcade:true});
    Object.assign(s.duel.light,{phase:'cloud',x:0,y:.22,z:-.8,age:.1});
    const update=n=>{
      for(let i=0;i<n;i++)stepResponse(s,1/60);
      drawResponse(node,s);
      return Number(node.style.getPropertyValue('--veil'));
    };
    expect(update(60)).toBe(1);
    const fading=update(60);
    expect(fading).toBeGreaterThan(.2);
    expect(fading).toBeLessThan(1);
    expect(update(40)).toBe(0);
    expect(node.dataset.veil).toBe('false');
    expect(update(180)).toBe(0);
    expect(node.style.getPropertyValue('--mist')).toBe('0.000');
    expect(s.feedback.inCloud).toBe(true);
    expect(s.feedback.mist).toBeGreaterThan(0);
    expect(node.dataset.focus).toBe('true');
    s.duel.light.phase='idle';
    update(100);
    expect(node.hidden).toBe(true);
    s.duel.light.phase='cloud';
    expect(update(60)).toBe(1);
  } finally {
    act(()=>root.unmount());
  }
});

test('saline follows an uninterrupted eye visit and clears the view during the spray',()=>{
  const lens=createRef();
  const root=createRoot(document.createElement('main'));
  try {
    act(()=>root.render(<ResponseLens lens={lens}/>));
    const node=lens.current;
    const s=begin(0,false,preset('free')),p=s.session.field.player;
    Object.assign(s.session.camera,{kind:'first',arcade:true});
    Object.assign(s.duel.light,{phase:'cloud',x:0,y:.22,z:-.8,age:.1});
    for(let i=0;i<35;i++)stepResponse(s,1/60);
    Object.assign(p,{eyesExposed:true,eyeSting:5.4});
    const assist=n=>{
      for(let i=1;i<=n;i++){
        p.help+=1/60;
        stepResponse(s,1/60);
      }
      drawResponse(node,s);
    };
    assist(10);
    expect(node.dataset.rinse).toBe('false');
    assist(26);
    expect(node.dataset.rinse).toBe('true');
    expect(node.querySelector('.rv-saline')).not.toBeNull();
    p.rescue='down';
    drawResponse(node,s);
    expect(node.dataset.rinse).toBe('false');
    p.rescue='';
    drawResponse(node,s);
    expect(node.dataset.rinse).toBe('true');
    expect(s.feedback.veil).toBeGreaterThan(0);
    expect(s.feedback.veil).toBeLessThan(.6);
    const frozen=node.outerHTML;
    stepResponse(s,0);
    drawResponse(node,s);
    expect(node.outerHTML).toBe(frozen);
    p.help=0;
    assist(1);
    expect(node.dataset.rinse).toBe('false');
    assist(59);
    expect(node.dataset.rinse).toBe('true');
    expect(node.dataset.veil).toBe('false');
    s.session.camera.kind='overview';
    drawResponse(node,s);
    expect(node.hidden).toBe(true);
    s.session.camera.kind='first';
    Object.assign(p,{eyeSting:0,help:0,immune:4});
    assist(1);
    expect(node.dataset.rinse).toBe('false');
    p.immune=0;
    assist(40);
    expect(s.feedback.veil).toBe(0);
  } finally {
    act(()=>root.unmount());
  }
});

test('close spray covers the scene only, follows the camera and clears when protected',()=>{
  const lens=createRef(), root=createRoot(document.createElement('main'));
  try {
    act(()=>root.render(<ResponseLens lens={lens}/>));
    const s=begin(0,false,preset('free')), node=lens.current;
    pepperExposure(s);
    stepResponse(s,.4);
    drawResponse(node,s);
    expect(node.hidden).toBe(false);
    expect(node.querySelector('.rv-pepper')).not.toBeNull();
    expect(node.dataset.pepper).toBe('true');
    expect(node.dataset.veil).toBe('false');
    expect(node.style.getPropertyValue('--pepper')).toBe('1.000');
    s.session.camera.kind='spectator';
    drawResponse(node,s);
    expect(node.hidden).toBe(true);
    s.session.camera.kind='first';
    s.equipped.mask=true;
    s.contact.distress=1;
    stepResponse(s,.02);
    drawResponse(node,s);
    expect(node.hidden).toBe(true);
    s.wet=3;
    stepResponse(s,.02);
    drawResponse(node,s);
    expect(node.hidden).toBe(false);
    expect(node.dataset.pepper).toBe('false');
    expect(node.style.getPropertyValue('--sting')).toBe('0.000');
  } finally {
    act(()=>root.unmount());
  }
});
