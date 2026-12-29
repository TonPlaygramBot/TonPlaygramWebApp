// @vitest-environment node
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {Group} from 'three';
import {beginCareerAvatar,warmCareerProfile} from './personalCareerAvatar';
import {avatarScope,readAvatar} from '../../shared/avatarScanner/storage';
import {parseHead,disposeHead} from '../../shared/avatarScanner/headModel';

vi.mock('../../shared/avatarScanner/storage',()=>({avatarScope:vi.fn(),readAvatar:vi.fn()}));
vi.mock('../../shared/avatarScanner/headModel',()=>({parseHead:vi.fn(),disposeHead:vi.fn()}));

const record={enabled:true,body:'classic',outfit:'original',blob:new Blob(['local'])};
beforeEach(()=>{
  vi.useFakeTimers();
  vi.mocked(avatarScope).mockReturnValue('my-account');
  vi.mocked(readAvatar).mockResolvedValue(record);
});
afterEach(()=>{vi.useRealTimers();vi.resetAllMocks();});

it('consumes the route warmup once without repeating the IndexedDB read',async()=>{
  const controller=new AbortController(),ready=vi.fn();
  vi.mocked(parseHead).mockResolvedValue(new Group());
  await warmCareerProfile('my-account',controller.signal);
  vi.mocked(readAvatar).mockResolvedValue(null);
  expect(await beginCareerAvatar(()=>false,ready)).toEqual({body:'classic',outfit:'original'});
  expect(readAvatar).toHaveBeenCalledOnce();
  await vi.dynamicImportSettled();
  expect(ready).toHaveBeenCalledOnce();
  controller.abort();
  expect(await beginCareerAvatar(()=>false,ready)).toBeUndefined();
  expect(readAvatar).toHaveBeenCalledTimes(2);
});

it.each(['cancel','new user'])('discards the pending private record on %s',async reason=>{
  const controller=new AbortController();
  await warmCareerProfile('my-account',controller.signal);
  if(reason==='cancel')controller.abort();
  else vi.mocked(avatarScope).mockReturnValue('other-account');
  vi.mocked(readAvatar).mockResolvedValue(null);
  expect(await beginCareerAvatar(()=>false,vi.fn())).toBeUndefined();
  expect(readAvatar).toHaveBeenCalledTimes(2);
  expect(parseHead).not.toHaveBeenCalled();
});

it('prepares the verified body without waiting for a slow local head to decode',async()=>{
  const ready=vi.fn(),head=new Group();
  vi.mocked(parseHead).mockImplementation(()=>new Promise(resolve=>setTimeout(()=>resolve(head),2400)));
  const body=await beginCareerAvatar(()=>false,ready);
  expect(body).toEqual({body:'classic',outfit:'original'});
  await vi.dynamicImportSettled();
  expect(parseHead).toHaveBeenCalledWith(record.blob);
  await vi.advanceTimersByTimeAsync(1600);
  expect(ready).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(800);
  expect(ready).toHaveBeenCalledOnce();
  expect(ready.mock.calls[0][0].head).toBe(head);
  ready.mock.calls[0][0].dispose();
  expect(disposeHead).toHaveBeenCalledWith(head);
});

it.each(['exit','account change'])('disposes a late head on %s',async reason=>{
  let closed=false;
  const ready=vi.fn(),head=new Group();
  vi.mocked(parseHead).mockImplementation(()=>new Promise(resolve=>setTimeout(()=>resolve(head),120)));
  await beginCareerAvatar(()=>closed,ready);
  await vi.dynamicImportSettled();
  if(reason==='exit')closed=true;
  else vi.mocked(avatarScope).mockReturnValue('another-account');
  await vi.advanceTimersByTimeAsync(120);
  expect(ready).not.toHaveBeenCalled();
  expect(disposeHead).toHaveBeenCalledExactlyOnceWith(head);
});

it('leaves the normal head in place for an invalid scan',async()=>{
  vi.mocked(parseHead).mockRejectedValue(Error('Invalid avatar metadata'));
  const ready=vi.fn();
  await beginCareerAvatar(()=>false,ready);
  await vi.dynamicImportSettled();
  expect(parseHead).toHaveBeenCalledOnce();
  expect(ready).not.toHaveBeenCalled();
});

it('keeps the saved body when the city slows a pending local read',async()=>{
  vi.mocked(readAvatar).mockImplementationOnce(()=>new Promise(resolve=>setTimeout(()=>resolve(record),1900)));
  const controller=new AbortController();
  void warmCareerProfile('my-account',controller.signal);
  const pending=beginCareerAvatar(()=>false,vi.fn());
  await vi.advanceTimersByTimeAsync(1900);
  expect(await pending).toEqual({body:'classic',outfit:'original'});
  expect(readAvatar).toHaveBeenCalledOnce();
  await vi.dynamicImportSettled();
  controller.abort();
});

it('skips disabled avatars and bounds the lookup even when the store hangs',async()=>{
  const ready=vi.fn();
  vi.mocked(readAvatar).mockResolvedValueOnce({...record,enabled:false}).mockReturnValueOnce(new Promise(()=>{}));
  expect(await beginCareerAvatar(()=>false,ready)).toBeUndefined();
  const pending=beginCareerAvatar(()=>false,ready);
  await vi.advanceTimersByTimeAsync(5000);
  expect(await pending).toBeUndefined();
  expect(parseHead).not.toHaveBeenCalled();
  expect(ready).not.toHaveBeenCalled();
});
