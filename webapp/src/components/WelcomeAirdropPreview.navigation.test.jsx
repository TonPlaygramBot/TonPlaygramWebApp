import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import WelcomeAirdropPreview from './WelcomeAirdropPreview';
import {get,post} from '../utils/api.js';
vi.mock('../utils/api.js',()=>({get:vi.fn(),post:vi.fn()}));
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
let host,root;
const open={state:'open',joinAmount:5000,inviteAmount:7500,includeExisting:true};
const render=(compact=false)=>act(async()=>root.render(<MemoryRouter><WelcomeAirdropPreview compact={compact}/></MemoryRouter>));
beforeEach(()=>{vi.clearAllMocks();host=document.createElement('div');document.body.append(host);root=createRoot(host);});
afterEach(async()=>{await act(async()=>root.unmount());host.remove();});
it('keeps closed and failed status responses non-claimable without promising amounts',async()=>{
 get.mockResolvedValueOnce({error:'offline'});
 await render();
 expect(host.textContent).toContain('Can’t check claim availability');
 expect(host.textContent).not.toContain('5,000');
 expect(host.querySelector('button')).toBeNull();
 expect(post).not.toHaveBeenCalled();
});
it('uses server terms and sends one empty signed claim request then refreshes wallet',async()=>{
 get.mockResolvedValueOnce(open);post.mockResolvedValueOnce({status:'claimed',credited:5000});
 await render();
 expect(host.textContent).toContain('7,500 TPG');
 expect(host.textContent).toContain('new and existing');
 const refreshed=vi.fn();window.addEventListener('tpgBalanceUpdated',refreshed,{once:true});
 await act(async()=>{host.querySelector('button').click();host.querySelector('button').click();});
 expect(post).toHaveBeenCalledExactlyOnceWith('/api/welcome-bonus/claim',{});
 expect(host.textContent).toContain('5,000 TPG added');
 expect(refreshed).toHaveBeenCalledOnce();
});
it('does not claim directly from the compact Home card',async()=>{
 get.mockResolvedValueOnce(open);
 await render(true);
 expect(host.querySelector('button')).toBeNull();
 expect(host.querySelector('a').getAttribute('href')).toContain('/earn#airdrop');
});

it('creates the signed invite only on request and clears it on an account change',async()=>{
 const link='https://t.me/FixtureWelcomeBot?startapp=welcome_w2_'+'x'.repeat(32);
 get.mockResolvedValueOnce({...open,invitesAvailable:true});
 post.mockResolvedValueOnce({link});
 await render();
 const invite=[...host.querySelectorAll('button')].find(b=>b.textContent==='Create invite link');
 expect(invite).toBeDefined();
 expect(post).not.toHaveBeenCalled();
 await act(async()=>invite.click());
 expect(post).toHaveBeenCalledWith('/api/welcome-bonus/invite',{});
 expect(host.querySelector('input').value).toBe(link);
 await act(async()=>window.dispatchEvent(new Event('accountUpdated')));
 expect(host.querySelector('input')).toBeNull();
});
