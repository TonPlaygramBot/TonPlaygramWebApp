// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MessengerNativePushControls from './MessengerNativePushControls';

const f = vi.hoisted(() => ({
  build:vi.fn(), disconnect:vi.fn(), clearProfile:vi.fn()
}));
vi.mock('@capacitor/core',()=>({Capacitor:{},registerPlugin:()=>({})}));
vi.mock('@capacitor/app',()=>({App:{}}));
vi.mock('@capacitor/push-notifications',()=>({PushNotifications:{}}));
vi.mock('../utils/api.js',()=>({API_BASE_URL:'https://staging.example.test'}));
vi.mock('../utils/google.js',()=>({clearGoogleProfile:f.clearProfile,loadGoogleCredential:()=>''}));
vi.mock('../utils/socket.js',()=>({socket:{disconnect:f.disconnect}}));
vi.mock('./messengerNativePushProvider.mjs',()=>({makeMessengerNativePushProvider:f.build}));

let container:HTMLDivElement;
let root:Root;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
  container=document.createElement('div');
  document.body.appendChild(container);
  root=createRoot(container);
  f.build.mockReset();
  f.disconnect.mockReset();
  f.clearProfile.mockReset();
  localStorage.clear();
});
afterEach(async()=> {
  await act(async()=>root.unmount());
  container.remove();
  vi.unstubAllEnvs();
});
async function show(onSignedOut:()=>void) {
  await act(async()=>root.render(<MessengerNativePushControls onSignedOut={onSignedOut} />));
}
const button = (name:string) => Array.from(container.querySelectorAll('button')).find(b=>b.textContent===name)!;

describe('standalone Messenger profile logout UI',()=> {
  it('renders no push actions and never creates the provider when preview is disabled',async()=>{
    vi.stubEnv('VITE_MESSENGER_NATIVE_PUSH_PREVIEW','false');
    await show(vi.fn());
    expect(container.querySelector('button')).toBeNull();
    expect(f.build).not.toHaveBeenCalled();
  });

  it('hides local session immediately, then reports pending cleanup without repeating logout',async()=>{
    vi.stubEnv('VITE_MESSENGER_NATIVE_PUSH_PREVIEW','true');
    let finish!:(value:{state:string})=>void;
    const beforeSignOut=vi.fn(()=>new Promise(resolve=>{finish=resolve;}));
    f.build.mockResolvedValue({enable:vi.fn(),beforeSignOut});
    const onSignedOut=vi.fn();
    localStorage.setItem('accountId','synthetic-owner');
    localStorage.setItem('theme','dark');
    await show(onSignedOut);
    await act(async()=>{
      button('Sign out of Messenger').click();
      button('Sign out of Messenger').click();
    });
    expect(beforeSignOut).toHaveBeenCalledTimes(1);
    expect(f.disconnect).toHaveBeenCalledTimes(1);
    expect(f.clearProfile).toHaveBeenCalledTimes(1);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('accountId')).toBeNull();
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(container.textContent).toContain('Finishing notification cleanup');
    expect(container.querySelector('button')).toBeNull();
    await act(async()=>finish({state:'cleanup_pending'}));
    expect(container.textContent).toContain('Previous notification cleanup is still pending');
  });

  it('says notifications are off only after a confirmed cleanup result',async()=>{
    vi.stubEnv('VITE_MESSENGER_NATIVE_PUSH_PREVIEW','true');
    f.build.mockResolvedValue({enable:vi.fn(),beforeSignOut:vi.fn().mockResolvedValue({state:'disabled'})});
    await show(vi.fn());
    await act(async()=>button('Sign out of Messenger').click());
    expect(container.textContent).toContain('Signed out. Notifications are off.');
  });
});
