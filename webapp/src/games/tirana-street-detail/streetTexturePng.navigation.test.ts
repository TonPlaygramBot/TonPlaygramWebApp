import {expect,it,vi} from 'vitest';
import {streetTexturePng} from './streetTexturePng';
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
