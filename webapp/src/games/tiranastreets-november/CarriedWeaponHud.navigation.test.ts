// @vitest-environment jsdom
import {act,createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {CarriedWeaponHud,actionStatus} from './CarriedWeaponHud';

it('presents exactly three gameplay shortcuts and replaces a chosen slot from storage',async()=>{
 const old=globalThis.IS_REACT_ACT_ENVIRONMENT;
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const host=document.createElement('div');document.body.append(host);
 const root=createRoot(host),onSelect=vi.fn(()=>true),onAssign=vi.fn(()=>true);
 const items=['a','b','c','d'].map(id=>({id,label:'Game item '+id,ammo:2,reserve:5}));
 try{
  await act(()=>root.render(createElement(CarriedWeaponHud,{slots:['a','b','c'],items,active:'a',onSelect,onAssign})));
  expect(host.querySelectorAll('[aria-keyshortcuts]')).toHaveLength(3);
  const shortcut=(code:string)=>window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}));
  await act(()=>{shortcut('Digit2');shortcut('Digit4');});
  expect(onSelect.mock.calls).toEqual([['b']]);
  const bag=host.querySelector<HTMLButtonElement>('button[aria-label="Manage carried gear"]')!;
  await act(()=>bag.click());
  const candidate=()=>host.querySelector<HTMLButtonElement>('button[aria-label^="Assign Game item d"]')!;
  expect(candidate().disabled).toBe(true);
  await act(()=>host.querySelector<HTMLButtonElement>('[aria-label="Slot to replace"] button:nth-child(3)')!.click());
  await act(()=>candidate().click());
  expect(onAssign.mock.calls).toEqual([[2,'d']]);
  expect(bag.getAttribute('aria-expanded')).toBe('false');
 }finally{
  await act(()=>root.unmount());host.remove();globalThis.IS_REACT_ACT_ENVIRONMENT=old;
 }
});

it('keeps one passive progress indicator in the existing count row and clears it on cancellation',()=>{
 const previous=globalThis.IS_REACT_ACT_ENVIRONMENT;
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const host=document.body.appendChild(document.createElement('div'));
 const root=createRoot(host);
 const action={kind:'interacting',start:10,duration:2};
 const onSelect=vi.fn(),onAssign=vi.fn();
 const show=(elapsed:number,active:typeof action|null=action)=>{
  act(()=>root.render(createElement(CarriedWeaponHud,{slots:[],items:[],active:"",onSelect,
    onAssign,status:actionStatus(active,elapsed)})));
 };
 try{
  show(10);
  const row=host.querySelector('[role="progressbar"]')!;
  const controls=Array.from(host.querySelectorAll('button'));
  expect(row.getAttribute('aria-valuenow')).toBe('0');
  show(11.5);
  expect(host.querySelector('[role="progressbar"]')).toBe(row);
  expect(row.getAttribute('aria-valuenow')).toBe('75');
  expect(row.querySelector('i')!.style.transform).toBe('scaleX(0.75)');
  expect(host.querySelectorAll('.tsc-carried-count')).toHaveLength(1);
  show(11.5,{...action,kind:'vault',start:11.5});
  expect(host.querySelector('[role="progressbar"]')).not.toBe(row);
  expect(host.querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBe('0');
  show(11.6,null);
  expect(host.querySelector('[role="progressbar"]')).toBeNull();
  expect(host.querySelector('.tsc-carried-count')!.textContent).toBe('Carry 0/3');
  expect(Array.from(host.querySelectorAll('button')).every((el,i)=>el===controls[i])).toBe(true);
  expect(onSelect).not.toHaveBeenCalled();
  expect(onAssign).not.toHaveBeenCalled();
 }finally{act(()=>root.unmount());host.remove();globalThis.IS_REACT_ACT_ENVIRONMENT=previous;}
});

it('discards malformed, future, expired or unrecognized actions',()=>{
 const sample={kind:'entering',start:10,duration:1};
 for(const elapsed of [NaN,9,11,Infinity])expect(actionStatus(sample,elapsed)).toBeUndefined();
 for(const duration of [NaN,0,-1,Infinity])expect(actionStatus({...sample,duration},10)).toBeUndefined();
 expect(actionStatus({...sample,kind:'unknown'},10)).toBeUndefined();
});
