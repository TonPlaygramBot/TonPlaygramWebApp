import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), getLaunchUrl: vi.fn(), addListener: vi.fn(), exitApp: vi.fn() }));
vi.mock('@capacitor/app', () => ({ App: {addListener:mocks.addListener, exitApp:mocks.exitApp, getLaunchUrl:mocks.getLaunchUrl} }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock('@capacitor/preferences', () => ({ Preferences: { get:mocks.get, set:mocks.set } }));
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.resetModules(); vi.resetAllMocks(); vi.useFakeTimers();
  mocks.get.mockResolvedValue({value:null}); mocks.set.mockResolvedValue(undefined);
  mocks.getLaunchUrl.mockResolvedValue(undefined);mocks.addListener.mockResolvedValue({remove:vi.fn()});
  delete window.Telegram; delete window.__TONPLAYGRAM_BRIDGE__;
  localStorage.clear();sessionStorage.clear();
  warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
});
afterEach(() => {vi.useRealTimers();warn.mockRestore();delete window.Telegram;delete window.__TONPLAYGRAM_BRIDGE__;});
const pend = <T>() => {let resolve!: (v:T)=>void;const promise=new Promise<T>(r=>{resolve=r;});return {promise,resolve};};

describe('bounded native startup',()=>{
 it('opens with empty signed credentials when Preferences and launch URL never respond; ignores late responses',async()=>{
  const user=pend<{value:string}>(), launch=pend<{url:string}>();
  mocks.get.mockImplementation(({key})=>key==='telegramUserData'?user.promise:new Promise(()=>{}));
  mocks.getLaunchUrl.mockReturnValue(launch.promise);
  const {initNativeBridge,getNativeBridgeHeaders,getBridgeState}=await import('./nativeBridge');
  let done=false;const startup=initNativeBridge().then(()=>{done=true;});
  await vi.advanceTimersByTimeAsync(1199);expect(done).toBe(false);
  await vi.advanceTimersByTimeAsync(1);await startup;expect(done).toBe(true);
  expect(window.Telegram?.WebApp.initData).toBe('');
  expect(getNativeBridgeHeaders()).toEqual({'X-TPG-Client':'native'});
  user.resolve({value:JSON.stringify({id:999,username:'late'})});launch.resolve({url:'tonplaygram://tonplaygram/?user_id=999'});
  await vi.advanceTimersByTimeAsync(0);
  expect(getBridgeState().user).toBeUndefined();expect(getNativeBridgeHeaders()).toEqual({'X-TPG-Client':'native'});
 });
 it('continues startup when optional plugin lookups and listeners reject',async()=>{
  mocks.get.mockRejectedValue(new Error('Preferences unavailable'));mocks.getLaunchUrl.mockRejectedValue(new Error('App unavailable'));mocks.addListener.mockRejectedValue(new Error('Listener unavailable'));
  const {initNativeBridge,getNativeBridgeHeaders}=await import('./nativeBridge');
  await initNativeBridge();expect(window.Telegram?.WebApp.initData).toBe('');expect(getNativeBridgeHeaders()).toEqual({'X-TPG-Client':'native'});
 });
 it('never alters a real signed Telegram object even without initDataUnsafe',async()=>{
  const real={WebApp:{initData:'signed-fixture'}};window.Telegram=real as any;
  const {initNativeBridge,getNativeBridgeHeaders}=await import('./nativeBridge');await initNativeBridge();
  expect(window.Telegram).toBe(real);expect(mocks.get).not.toHaveBeenCalled();expect(getNativeBridgeHeaders()).toEqual({});
 });
 it('keeps the genuine Telegram object when SDK appears during hung lookups',async()=>{
  mocks.get.mockImplementation(()=>new Promise(()=>{}));mocks.getLaunchUrl.mockImplementation(()=>new Promise(()=>{}));
  const {initNativeBridge,getNativeBridgeHeaders}=await import('./nativeBridge');const boot=initNativeBridge();await vi.advanceTimersByTimeAsync(10);
  const real={WebApp:{initData:'real-fixture',initDataUnsafe:{user:{id:1}}}};window.Telegram=real as any;
  await vi.advanceTimersByTimeAsync(1190);await boot;expect(window.Telegram).toBe(real);expect(getNativeBridgeHeaders()).toEqual({});
 });
 it('does not wait for deep-link persistence to paint an unsigned local profile',async()=>{
  mocks.getLaunchUrl.mockResolvedValue({url:'tonplaygram://tonplaygram/?start_param=invite-fixture'});mocks.set.mockImplementation(()=>new Promise(()=>{}));
  const {initNativeBridge,getNativeBridgeHeaders}=await import('./nativeBridge');await initNativeBridge();
  expect(mocks.set).toHaveBeenCalled();expect(window.Telegram?.WebApp.initData).toBe('');expect(getNativeBridgeHeaders()).not.toHaveProperty('X-Telegram-Init-Data');
 });
});
