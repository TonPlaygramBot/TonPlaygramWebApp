import {afterEach,describe,expect,it,vi} from 'vitest';
import {startOptionalStartupPair} from './optionalStartupPair';
const deferred=<T>()=>{let resolve!:(value:T)=>void,reject!:(error:unknown)=>void;
 const promise=new Promise<T>((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const turn=()=>Promise.resolve();
afterEach(()=>vi.useRealTimers());

describe('bounded optional city startup material pair',()=>{
 it('does not commit or report ready before both maps, then transfers ownership once',async()=>{
  vi.useFakeTimers();
  const a=deferred<string>(),b=deferred<string>(),commit=vi.fn(),release=vi.fn(),status=vi.fn();
  const gate=startOptionalStartupPair([()=>a.promise,()=>b.promise],commit,release,100);
  gate.ready.then(status);
  a.resolve('color');await turn();expect(commit).not.toHaveBeenCalled();expect(status).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(60);expect(status).not.toHaveBeenCalled();
  b.resolve('normal');expect(await gate.ready).toBe(true);
  expect(commit).toHaveBeenCalledExactlyOnceWith('color','normal');
  gate.cancel();await vi.advanceTimersByTimeAsync(100);
  expect(release).not.toHaveBeenCalled();
 });
 it('timeouts retain fallback and dispose a partially loaded map and a late map',async()=>{
  vi.useFakeTimers();
  const a=deferred<string>(),b=deferred<string>(),commit=vi.fn(),release=vi.fn();
  const gate=startOptionalStartupPair([()=>a.promise,()=>b.promise],commit,release,50);
  a.resolve('color');await turn();await vi.advanceTimersByTimeAsync(50);
  expect(await gate.ready).toBe(false);
  expect(release).toHaveBeenCalledExactlyOnceWith('color');
  b.resolve('late normal');await turn();
  expect(release.mock.calls).toEqual([['color'],['late normal']]);
  expect(commit).not.toHaveBeenCalled();
 });
 it('failed member resolves fallback immediately, even if its sibling still hangs',async()=>{
  const a=deferred<string>(),b=deferred<string>(),commit=vi.fn(),release=vi.fn();
  const gate=startOptionalStartupPair([()=>a.promise,()=>b.promise],commit,release);
  b.reject(new Error('missing image'));expect(await gate.ready).toBe(false);
  expect(release).not.toHaveBeenCalled();
  a.resolve('late color');await turn();
  expect(release).toHaveBeenCalledExactlyOnceWith('late color');
  expect(commit).not.toHaveBeenCalled();
 });
 it('mode disposal/cancellation resolves promptly, is idempotent and releases every late texture',async()=>{
  vi.useFakeTimers();
  const a=deferred<string>(),b=deferred<string>(),commit=vi.fn(),release=vi.fn();
  const gate=startOptionalStartupPair([()=>a.promise,()=>b.promise],commit,release);
  gate.cancel();gate.cancel();expect(await gate.ready).toBe(false);
  a.resolve('color');b.resolve('normal');await turn();await turn();
  expect(release.mock.calls).toEqual([['color'],['normal']]);
  expect(commit).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
 });
});
