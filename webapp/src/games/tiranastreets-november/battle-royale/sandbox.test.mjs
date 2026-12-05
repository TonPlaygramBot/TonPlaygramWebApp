import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';
import {startRoyaleLab} from './sandboxEntry.mjs';
const html=readFileSync(new URL('./sandbox.html',import.meta.url),'utf8');
const fixture=()=>new JSDOM(html);
test('no debug UI on the real sandbox entry without an explicit preview query',()=>{
 const dom=fixture();
 const doc=dom.window.document;
 assert.equal(startRoyaleLab(doc,''),null);
 assert.match(doc.body.textContent,/Local debug preview is closed/);
 assert.equal(doc.querySelector('button'),null);
 dom.window.close();
});
test('sandbox actual controls enter, choose, jump, land, tag, win, reset and leave',()=>{
 const dom=fixture();
 const doc=dom.window.document;
 const run=new Set();
 const clock={setInterval(fn){run.add(fn);return fn;},clearInterval(fn){run.delete(fn);}};
 const pulse=(n=1)=>{for(let i=0;i<n;i++)for(const fn of [...run])fn();};
 const lab=startRoyaleLab(doc,'?preview=1',{seatCount:30,clock});
 const button=name=>[...doc.querySelectorAll('button')].find(b=>b.textContent===name);
 button('Enter round').click();
 assert.equal(doc.querySelectorAll('ul[aria-label="Round entrants"] li').length,30);
 const selector=doc.querySelector('select');
 selector.value='arcade';
 selector.dispatchEvent(new dom.window.Event('change'));
 button('Jump').click();
 assert.equal(lab.snapshot().entrants[0].padId,'arcade');
 assert.equal(lab.snapshot().entrants[0].status,'descending');
 pulse(5);
 assert.equal(lab.snapshot().entrants[0].status,'landed');
 let tagged=false;
 for(let i=0;i<34 && lab.snapshot().status==='running';i++){
   const ready=lab.snapshot().entrants.some(e=>e.profileId&&e.status==='landed');
   if(ready){
     const before=lab.snapshot().entrants.filter(e=>e.status==='out').length;
     button('Arcade tag').click();
     pulse();
     assert.equal(lab.snapshot().entrants.filter(e=>e.status==='out').length,before+1);
     tagged=true;
   }else pulse();
 }
 assert.ok(tagged);
 assert.match(doc.querySelector('[role=status]').textContent,/You win/);
 assert.equal(run.size,0);
 button('New round').click();
 assert.equal(lab.snapshot().entrants.length,30);
 button('Leave round').click();
 assert.equal(lab.snapshot().status,'aborted');
 assert.equal(run.size,0);
 lab.dispose();
 assert.equal(doc.querySelector('button'),null);
 dom.window.close();
});
