import {afterEach,expect,it,vi} from 'vitest';
import {CityAssetLoader} from './CityAssetLoader';
import {cityAssetBytes} from './cityAssetBytes.mjs';
import * as city from './renderSettings';
import * as streets from '../tiranastreets/renderSettings';

afterEach(()=>{
  cityAssetBytes.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('uses a single queue budget across city layers and caps the manual high resolution',()=>{
  expect(city.beginCityFrame).toBe(streets.beginCityFrame);
  expect(city.runCityWork).toBe(streets.runCityWork);
  for(const [w,h] of [[360,800],[390,844],[430,932]]) {
    const dpr=city.renderPixelRatio(w,h,3,2.5);
    expect(dpr).toBeGreaterThan(2);
    expect(w*h*dpr*dpr).toBeLessThanOrEqual(2_000_001);
    expect(city.renderPixelRatio(w,h,1,2.5)).toBe(1);
  }
});

it('leaving during a core GLB fetch cancels abandoned bytes before decode',async()=>{
  const owner=new AbortController(),loader=new CityAssetLoader(owner.signal);
  const parse=vi.spyOn(loader,'parseAsync');
  let cancelled=false;
  vi.stubGlobal('fetch',vi.fn((_url:string,{signal}:{signal:AbortSignal})=>new Promise((_,reject)=>{
    signal.addEventListener('abort',()=>{cancelled=true;reject(new Error('cancelled'));});
  })));
  const pending=loader.loadAsync('/city.glb');
  owner.abort();
  await expect(pending).rejects.toMatchObject({name:'AbortError'});
  expect(cancelled).toBe(true);
  expect(parse).not.toHaveBeenCalled();
  loader.dispose();
});

it('a warm asset still checks for owner cancellation before decoding',async()=>{
  const owner=new AbortController(),loader=new CityAssetLoader(owner.signal);
  const parse=vi.spyOn(loader,'parseAsync');
  vi.spyOn(cityAssetBytes,'load').mockResolvedValue(new ArrayBuffer(32));
  const pending=loader.loadAsync('/street-furniture.glb');
  owner.abort();
  await expect(pending).rejects.toMatchObject({name:'AbortError'});
  expect(parse).not.toHaveBeenCalled();
  loader.dispose();
});
