import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';

const root = fileURLToPath(new URL('..', import.meta.url));
const npm = process.env.GIFT_UI_TEST_NODE_MODULES || join(root, 'webapp/node_modules');
const require = createRequire(join(resolve(npm), '_gift_test.cjs'));
const { build } = require('esbuild');
const { JSDOM } = require('jsdom');
const React = require('react');
const { createRoot } = require('react-dom/client');
const { act } = React;

test('quick gift UI: opt-in, named recipient, single gesture, uncertain replay, storefront unchanged', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'gift-ui-'));
  const view = new JSDOM('<main id="app"></main>', {url:'https://gift-test.invalid'});
  const globalKeys=['window','document','CustomEvent','sessionStorage','requestAnimationFrame','IS_REACT_ACT_ENVIRONMENT'];
  const original=Object.fromEntries(globalKeys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  Object.assign(globalThis, {
    window:view.window, document:view.window.document, CustomEvent:view.window.CustomEvent, sessionStorage:view.window.sessionStorage,
    requestAnimationFrame:fn=>fn(), IS_REACT_ACT_ENVIRONMENT:true
  });
  view.window.HTMLElement.prototype.scrollTo = function(){};
  globalThis.GIFT_TEST = {capable:false, calls:[], signIn: async()=>'alice'};
  let mount;
  try {
    const mocks = {
      '../../utils/api.js': 'export const getQuickGiftCheckoutCapability=async()=>globalThis.GIFT_TEST.capable; export const sendGift=(...args)=>{globalThis.GIFT_TEST.calls.push(args);return globalThis.GIFT_TEST.reply(...args)};',
      '../GiftIcon.jsx': 'import React from "react"; export default function Icon(){return React.createElement("span", { "data-fixture":"gift-tile" });}',
      './GiftDialog.jsx': 'import React from "react"; export default function Dialog({children}){return React.createElement("div",{role:"dialog"},children)}',
      './GiftViewer.tsx': 'export default function Viewer(){return null}',
      '../../utils/giftAudio.js': 'export const prepareGiftAudio=()=>{};export const playGiftChime=()=>{}'
    };
    const entry=join(root,'webapp/src/components/gifts/GiftExperience.jsx');
    const compiled=await build({
      entryPoints:[entry], bundle:true, write:false, platform:'node', format:'esm',
      plugins:[{name:'local-ui-fixture', setup(b) {
        b.onResolve({filter:/.*/},a=>a.path==='react'
          ? {path:pathToFileURL(require.resolve('react')).href,external:true}
          : Object.hasOwn(mocks,a.path) ? {path:a.path,namespace:'fixture'} : undefined);
        b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:mocks[a.path],loader:'js'}));
      }}]
    });
    const bundled=join(temp,'ui.mjs');await writeFile(bundled,compiled.outputFiles[0].contents);
    const {default: GiftExperience}=await import(pathToFileURL(bundled));
    const app=document.getElementById('app');
    const render=async(props={})=>{
      if(!mount) mount=createRoot(app);
      await act(async()=>mount.render(React.createElement(GiftExperience,props)));
    };
    const reset=async()=>{await act(async()=>mount.unmount());mount=null;};
    const quick=()=>[...app.querySelectorAll('button')].find(b=>/^Buy and send/.test(b.getAttribute('aria-label')||''));
    const choose=async name=>await act(async()=>{const el=app.querySelector('[aria-label="Quick gift recipient"]');el.value=name;el.dispatchEvent(new view.window.Event('change',{bubbles:true}));});
    const actors=[{id:'bob',name:'Bob',index:1},{id:'carol',name:'Carol',index:2}];
    const props={players:actors,resolveAccount:()=>globalThis.GIFT_TEST.signIn()};
    await render(props);assert.equal(quick(),undefined);await reset();
    globalThis.GIFT_TEST.capable=true;
    let resolveReply, completed, close=0;
    globalThis.GIFT_TEST.reply=()=>new Promise(r=>{resolveReply=r});
    await render({...props,onClose:()=>close++,onCompleted:sent=>{completed=sent}});
    assert.ok(quick().disabled);
    await choose('carol');
    assert.match(quick().getAttribute('aria-label'),/to Carol for [\d,]+ TPG$/);
    const trigger=quick();
    await act(async()=>{trigger.click();trigger.click();});
    assert.equal(globalThis.GIFT_TEST.calls.length,1);
    const [from,to,gift,id,price,isQuick]=globalThis.GIFT_TEST.calls[0];
    assert.equal(from,'alice');assert.equal(to,'carol');assert.equal(isQuick,true);assert.equal(typeof price,'number');assert.ok(id);
    await act(async()=>resolveReply({error:'Delivery could not be confirmed'}));
    assert.equal(completed,undefined);
    assert.equal(app.querySelector('[aria-label="Gift recipient"]').disabled,true);
    const retry=[...app.querySelectorAll('button')].find(b=>b.textContent==='Retry same gift request');
    assert.ok(retry);
    globalThis.GIFT_TEST.reply=()=>({requestId:id,balance:700,transaction:{type:'gift',token:'TPG',status:'delivered',detail:gift,toAccount:to,amount:-price}});
    await act(async()=>retry.click());
    assert.deepEqual(globalThis.GIFT_TEST.calls[1],globalThis.GIFT_TEST.calls[0]);
    assert.equal(completed.playerIndex,2);assert.equal(close,1);
    await reset();
    globalThis.GIFT_TEST.reply=(_from,_to,_gift,requestId)=>({requestId,requestStatus:'rejected',error:'Gift price changed. Refresh before purchasing.',code:'GIFT_PRICE_CHANGED'});
    await render(props);
    await choose('bob');
    await act(async()=>quick().click());
    assert.match(app.querySelector('[role=alert]').textContent,/Gift price changed/);
    assert.equal(quick(),undefined);
    assert.equal(globalThis.sessionStorage.length,0);
    await reset();
    await render({accountId:'alice'});assert.equal(quick(),undefined);
    assert.equal(globalThis.GIFT_TEST.calls.length,3);
  } finally {
    if(mount) await act(async()=>mount.unmount());
    for(const [k,v] of Object.entries(original)) v ? Object.defineProperty(globalThis,k,v) : delete globalThis[k];
    delete globalThis.GIFT_TEST;
    view.window.close();
    await rm(temp,{recursive:true,force:true});
  }
});
