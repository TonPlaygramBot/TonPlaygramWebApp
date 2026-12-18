// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest';
import {squarePavingTexture} from './SquarePaving';

afterEach(()=>vi.unstubAllGlobals());

function fakeDocument(){
 const fillRect=vi.fn();
 const noop=()=>{};
 const createElement=vi.fn(()=>({
  width:0,height:0,
  getContext:()=>({fillRect,save:noop,beginPath:noop,rect:noop,clip:noop,translate:noop,rotate:noop,
    moveTo:noop,bezierCurveTo:noop,stroke:noop,restore:noop})
 }));
 return {fillRect,createElement};
}

it('paints one authored atlas across scene teardown and restart, with separate GPU texture ownership',()=>{
 const doc=fakeDocument();
 vi.stubGlobal('document',doc);
 const first=squarePavingTexture(true);
 const disposed=vi.fn();
 first.addEventListener('dispose',disposed);
 const calls=doc.fillRect.mock.calls.length;
 expect(calls).toBeGreaterThan(60_000);
 first.dispose();
 const second=squarePavingTexture(true);
 try{
  expect(doc.fillRect).toHaveBeenCalledTimes(calls);
  expect(doc.createElement).toHaveBeenCalledTimes(1);
  expect(first.image).toBe(second.image);
  expect(first.source).not.toBe(second.source);
  expect(first.repeat).not.toBe(second.repeat);
  expect(first.repeat.equals(second.repeat)).toBe(true);
  expect(first.colorSpace).toBe(second.colorSpace);
  expect(first.anisotropy).toBe(second.anisotropy);
 }finally{second.dispose();}
 expect(disposed).toHaveBeenCalledTimes(1);
});

it('does not change or cache the stock texture, and cannot reuse a canvas from another document',()=>{
 const doc=fakeDocument();
 vi.stubGlobal('document',doc);
 const authored=squarePavingTexture(true), stockA=squarePavingTexture(), stockB=squarePavingTexture();
 const newDoc=fakeDocument();
 vi.stubGlobal('document',newDoc);
 const newAuthored=squarePavingTexture(true);
 try{
  expect(doc.createElement).toHaveBeenCalledTimes(3);
  expect(stockA.image).not.toBe(stockB.image);
  expect(stockA.image).not.toBe(authored.image);
  expect(newAuthored.image).not.toBe(authored.image);
  expect(newDoc.createElement).toHaveBeenCalledTimes(1);
 }finally{for(const tex of [authored,stockA,stockB,newAuthored])tex.dispose();}
});
