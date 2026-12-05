// @vitest-environment jsdom
import {act,createElement} from 'react';
import {createRoot} from 'react-dom/client';
import {expect,it,vi} from 'vitest';
import {CarriedWeaponHud} from './CarriedWeaponHud';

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
