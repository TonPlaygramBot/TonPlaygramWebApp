import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {it,expect,vi} from 'vitest';
import {RearView} from './RearView';

it('the rear camera preserves independent touch and key ownership and releases on blur and unmount',async()=>{
  const globals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const prior=globals.IS_REACT_ACT_ENVIRONMENT;
  globals.IS_REACT_ACT_ENVIRONMENT=true;
  const host=document.createElement('div'),root=createRoot(host),look=vi.fn();
  document.body.append(host);
  try{
    await act(async()=>root.render(React.createElement(RearView,{onLook:look})));
    const button=host.querySelector('button')!;
    button.setPointerCapture=vi.fn();
    const pointer=(type:string)=>act(async()=>{
      button.dispatchEvent(Object.assign(new MouseEvent(type,{button:0,bubbles:true}),{pointerId:12}));
    });
    const key=(type:string)=>act(async()=>{window.dispatchEvent(new KeyboardEvent(type,{key:'v'}));});
    await pointer('pointerdown');
    expect(button.setPointerCapture).toHaveBeenCalledWith(12);
    await key('keydown');await pointer('lostpointercapture');
    expect(look.mock.calls).toEqual([[true]]);
    await key('keyup');
    expect(look).toHaveBeenLastCalledWith(false);
    await pointer('pointerdown');await pointer('pointercancel');
    expect(look).toHaveBeenLastCalledWith(false);
    await key('keydown');
    await act(async()=>{window.dispatchEvent(new Event('blur'));});
    expect(button.getAttribute('aria-pressed')).toBe('false');
    await key('keydown');
  }finally{
    await act(async()=>root.unmount());host.remove();globals.IS_REACT_ACT_ENVIRONMENT=prior;
  }
  expect(look).toHaveBeenLastCalledWith(false);
});
