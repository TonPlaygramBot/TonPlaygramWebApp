import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {CityStatusHud} from './CityStatusHud';
import {loadPlatformTpgBalance} from '../weaponStoreApi';
vi.mock('../weaponStoreApi',()=>({loadPlatformTpgBalance:vi.fn()}));
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
let host,root;
const render=showTpg=>act(async()=>root.render(<CityStatusHud health={90} armor={3} maxArmor={100} cash={250} pursuit={0} showTpg={showTpg}/>));
const balance=()=>host.querySelector('strong[aria-label*="WebApp TPG balance"]');
beforeEach(()=>{
  vi.clearAllMocks();host=document.createElement('div');document.body.append(host);root=createRoot(host);
});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
it('shows the WebApp balance separately from street cash, including a real zero',async()=>{
  loadPlatformTpgBalance.mockResolvedValueOnce(42.5).mockResolvedValueOnce(0);
  await render(true);
  expect(balance().textContent).toEqual('42.5 TPG');
  expect(host.textContent).toContain('$250 street');
  await act(async()=>window.dispatchEvent(new Event('tpgBalanceUpdated')));
  expect(balance().textContent).toEqual('0 TPG');
});
it('clears old-account values, discards responses that arrive late and never fabricates zero',async()=>{
  let old;
  loadPlatformTpgBalance.mockResolvedValueOnce(42)
    .mockImplementationOnce(()=>new Promise(r=>{old=r;})).mockRejectedValueOnce(Error('Session ended'));
  await render(true);
  await act(async()=>window.dispatchEvent(new Event('focus')));
  await act(async()=>window.dispatchEvent(new Event('accountUpdated')));
  expect(balance().textContent).toEqual('— TPG');
  await act(async()=>old(190));
  expect(balance().textContent).toEqual('— TPG');
  expect(balance().getAttribute('aria-label')).toContain('unavailable');
});
it('does not query a wallet in an opted-out story preview',async()=>{
  await render(false);
  expect(loadPlatformTpgBalance).not.toHaveBeenCalled();
  expect(balance()).toBeNull();
});
