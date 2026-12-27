import {expect,it,vi} from 'vitest';
import {streetMapPng, streetTexturePng} from './streetTexturePng';
import {buildFinishGltf} from './finishAssets.mjs';

it('encodes once asynchronously and passes a lossless embedded map into the existing glTF',async()=>{
  const canvas=document.createElement('canvas');
  const sync=vi.spyOn(canvas,'toDataURL');
  let complete!:BlobCallback;
  const encode=vi.spyOn(canvas,'toBlob').mockImplementation(callback=>{complete=callback;});
  const url=streetTexturePng(canvas);
  expect(encode).toHaveBeenCalledWith(expect.any(Function),'image/png');
  complete(new Blob([new Uint8Array([137,80,78,71])],{type:'image/png'}));
  const png=await url;
  expect(png).toBe('data:image/png;base64,iVBORw==');
  const gltf=buildFinishGltf({color:png,normal:png,orm:png});
  expect(gltf.images.map((image:{uri:string})=>image.uri)).toEqual([png,png,png]);
  expect(encode).toHaveBeenCalledTimes(1);
  expect(sync).not.toHaveBeenCalled();
});

it('rejects a failed encoding before it can be used as a material',async()=>{
  const canvas=document.createElement('canvas');
  canvas.toBlob=callback=>callback(null);
  await expect(streetTexturePng(canvas)).rejects.toThrow('encoding failed');
});

it('keeps the synchronous path on older WebViews with no blob encoder',async()=>{
  const canvas=document.createElement('canvas');
  Object.defineProperty(canvas,'toBlob',{value:undefined});
  const sync=vi.spyOn(canvas,'toDataURL').mockReturnValue('data:image/png;base64,iVBORw==');
  await expect(streetTexturePng(canvas)).resolves.toBe('data:image/png;base64,iVBORw==');
  expect(sync).toHaveBeenCalledWith('image/png');
});

it('loads the requested baked size with no canvas readback, preserving the PNG data URI contract', async () => {
  const signal = new AbortController().signal;
  const fallback = vi.fn();
  const fetchMap = vi.fn(async () => ({
    ok:true, blob:async () => new Blob([new Uint8Array([137,80,78,71])], {type:'image/png'})
  }));
  vi.stubGlobal('fetch', fetchMap);
  try {
    for (const size of [1024,2048] as const) {
      const png = await streetMapPng(`normal-${size}`, signal, fallback);
      expect(fetchMap).toHaveBeenLastCalledWith(expect.objectContaining({
        pathname:expect.stringContaining(`normal-${size}`)
      }), {signal});
      expect(png).toBe('data:image/png;base64,iVBORw==');
    }
    expect(fallback).not.toHaveBeenCalled();
  } finally {vi.unstubAllGlobals();}
});

it('uses the SVG fallback on missing files or a route returning HTML but never after retirement', async () => {
  const controller = new AbortController();
  const load = () => streetMapPng('orm-2048',controller.signal,fallback);
  const fallback = vi.fn(async () => 'rendered');
  vi.stubGlobal('fetch',vi.fn()
    .mockResolvedValueOnce({ok:false})
    .mockResolvedValueOnce({ok:true,blob:async()=>new Blob(['html'],{type:'text/html'})})
    .mockRejectedValueOnce(new DOMException('Cancelled','AbortError')));
  try {
    expect(await load()).toBe('rendered');
    expect(await load()).toBe('rendered');
    controller.abort();
    await expect(load()).rejects.toMatchObject({name:'AbortError'});
    expect(fallback).toHaveBeenCalledTimes(2);
  } finally {vi.unstubAllGlobals();}
});
