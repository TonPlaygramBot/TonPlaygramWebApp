import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('capability must match; quick 502 is sent once with no legacy fallback',async()=>{
  const filename=new URL('../webapp/src/utils/api.js',import.meta.url);
  const source=(await readFile(filename,'utf8'))
    .replace("import { getNativeBridgeHeaders } from './nativeBridge';","const getNativeBridgeHeaders = () => ({});")
    .replace("import { loadGoogleCredential } from './google.js';","const loadGoogleCredential = () => null;");
  const mockWindow={location:{origin:'https://gift-test.invalid'}, localStorage:{getItem:()=>null}};
  const originalWindow=globalThis.window, originalFetch=globalThis.fetch;
  globalThis.window=mockWindow;
  const calls=[];
  let reply;
  globalThis.fetch=async(url,options)=>{calls.push({url,options});return reply;};
  try {
    const {getQuickGiftCheckoutCapability,sendGift}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
    const error=new Response('{}',{status:404});
    reply=error;assert.equal(await getQuickGiftCheckoutCapability(),false);
    reply=new Response('{"capability":"different"}');assert.equal(await getQuickGiftCheckoutCapability(),false);
    reply=new Response('{"capability":"atomic-gift-quick-v1"}');assert.equal(await getQuickGiftCheckoutCapability(),true);
    assert.equal(calls.every(c=>c.url.endsWith('/api/account/gift/quick')&&c.options.method==='GET'&&c.options.cache==='no-store'),true);
    calls.length=0;reply=new Response('{}',{status:502});
    assert.ok((await sendGift('from','to','fireworks','request-id',200,true)).error);
    assert.equal(calls.length,1);
    assert.equal(calls[0].options.method,'POST');
    assert.equal(calls[0].url,'https://gift-test.invalid/api/account/gift/quick');
    assert.deepEqual(JSON.parse(calls[0].options.body),{fromAccount:'from',toAccount:'to',gift:'fireworks',requestId:'request-id',expectedPrice:200});
    calls.length=0;reply=new Response('{}',{status:502});
    await sendGift('from','to','fireworks','request-id',200,false);
    assert.equal(calls[0].url,'https://gift-test.invalid/api/account/gift');
  } finally {
    globalThis.fetch=originalFetch;
    if(originalWindow===undefined)delete globalThis.window;else globalThis.window=originalWindow;
  }
});
