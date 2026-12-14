import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from '../webapp/node_modules/jsdom/lib/api.js';
import React from '../webapp/node_modules/react/index.js';
import {createRoot} from '../webapp/node_modules/react-dom/client.js';
import {act as legacyAct} from '../webapp/node_modules/react-dom/test-utils.js';
const act=React.act||legacyAct;
import ts from '../webapp/node_modules/typescript/lib/typescript.js';
import {createHeldRaceInput} from '../webapp/src/games/kartroyale/heldRaceInput.mjs';

test('production touch controls preserve two-thumb chords and release every pointer on suspension',async()=>{
  const rootUrl=new URL('../',import.meta.url);
  const source=readFileSync(new URL('webapp/src/games/kartroyale/KartControls.tsx',rootUrl),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022,jsx:ts.JsxEmit.React}}).outputText
    .replace("'react'",JSON.stringify(new URL('webapp/node_modules/react/index.js',rootUrl).href))
    .replace("'lucide-react'",JSON.stringify(new URL('webapp/node_modules/lucide-react/dist/cjs/lucide-react.js',rootUrl).href))
    .replace("'./arcadeRules.mjs'",JSON.stringify(new URL('webapp/src/games/kartroyale/arcadeRules.mjs',rootUrl).href))
    .replace("'./heldRaceInput.mjs'",JSON.stringify(new URL('webapp/src/games/kartroyale/heldRaceInput.mjs',rootUrl).href));
  const {KartControls}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const dom=new JSDOM('<div id="root"></div>',{url:'https://racing.test'});
  const saved={window:globalThis.window,document:globalThis.document,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  dom.window.HTMLElement.prototype.setPointerCapture=function(){};
  const held=createHeldRaceInput(),root=createRoot(document.getElementById('root'));
  const render=async (disabled,frame={})=>act(()=>root.render(React.createElement(KartControls,{hold:held.hold,release:held.release,boost:0,disabled,...frame})));
  const event=async(selector,type,id,y=600,x=56)=>act(()=>{
    const target=document.querySelector(selector),e=new dom.window.Event(type,{bubbles:true,cancelable:true});
    Object.assign(e,{pointerId:id,pointerType:'touch',button:0,clientX:x,clientY:y});target.dispatchEvent(e);
  });
  try{
    await render(false);
    const stick=document.querySelector('.kart-steering-stick');
    stick.getBoundingClientRect=()=>({left:0,top:544,width:112,height:112,right:112,bottom:656,x:0,y:544,toJSON(){}});
    assert.deepEqual([...document.querySelectorAll('.kart-pedal-controls button')].map(b=>b.textContent),['DRIFT','GAS']);
    assert.equal(document.querySelector('.kart-center-control').textContent,'BRAKE');
    assert.equal(document.querySelector('.kart-item').disabled,true);
    await render(false,{raceItem:'rocket'});
    assert.equal(document.querySelector('.kart-item').getAttribute('aria-label'),'Shoot arcade pickup');
    assert.equal(document.querySelector('.kart-item b').textContent,'SHOOT');
    await event('.kart-item','pointerdown',19);assert.equal(held.read().useItem,true);
    await event('.kart-item','pointercancel',19);assert.equal(held.read().useItem,false);
    await event('.kart-item','pointerdown',20);assert.equal(held.read().useItem,true);
    await act(()=>window.dispatchEvent(new dom.window.Event('blur')));assert.equal(held.read().useItem,false);
    await event('.kart-item','pointerdown',21);
    await render(false,{raceItem:null});assert.equal(held.read().useItem,false,'consumed item releases pointer ownership');
    await event('.kart-gas','pointerdown',1);await event('.kart-steering-stick','pointerdown',2,600,12);
    assert.equal(held.read().throttle,true);assert.ok(held.read().steer<-.7);
    await event('.kart-steering-stick','pointermove',2,550,56);assert.equal(held.read().drift,true);
    await event('.kart-gas','pointermove',1,550);assert.equal(held.read().boost,true);
    await event('.kart-steering-stick','pointermove',2,600,100);assert.equal(held.read().drift,false);assert.ok(held.read().steer>.7);assert.equal(held.read().throttle,true);
    await event('.kart-steering-stick','pointercancel',2);assert.equal(held.read().steer,0);assert.equal(held.read().boost,true);
    await event('.kart-brake','pointerdown',3);assert.equal(held.read().brake,true);
    await event('.kart-gas','lostpointercapture',1);assert.equal(held.read().throttle,false);assert.equal(held.read().boost,false);assert.equal(held.read().brake,true);
    await render(true);assert.equal(held.read().brake,false);assert.ok([...document.querySelectorAll('button')].every(b=>b.disabled));
    await render(false,{boost:72,turbo:1.2,boostEvent:2,reversing:true});
    assert.equal(document.querySelector('.kart-brake').textContent,'REV');
    assert.equal(document.querySelector('.kart-boost span').textContent,'TURBO');
    assert.ok(document.querySelector('.kart-boost .kart-boost-pickup'));
    assert.equal(document.querySelector('.kart-boost i').style.width,'72%');
    await render(false,{drifting:true,driftCharge:1.2});
    assert.equal(document.querySelector('.kart-drift small').textContent,'SUPER');
    assert.equal(document.querySelector('.kart-drift span').textContent,'RELEASE');
    assert.equal(document.querySelector('.kart-boost span').textContent,'BOOST');
    await render(false);await event('.kart-gas','pointerdown',4);
    await act(()=>dom.window.dispatchEvent(new dom.window.Event('blur')));assert.equal(held.read().throttle,false);
    await event('.kart-drift','pointerdown',5);await act(()=>root.unmount());assert.equal(held.read().drift,false);
  }finally{dom.window.close();Object.assign(globalThis,saved);}
});
