import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {test} from 'node:test';
import {holdUnconfirmedMint} from './mint-intent-hold.mjs';

const h = c=>c.repeat(64);
const x = {network:'ton-mainnet',intentId:h('1'),submissionHash:h('2'),masterCodeHash:h('3'),
  receiverCodeHash:h('4'),master:'0:'+h('5'),receiverWallet:'0:'+h('6'),amountUnits:'5',
  supplyBefore:'0',balanceBefore:'0'};
const dir = t=>{const p=mkdtempSync(join(tmpdir(),'mint-hold-test-'));t.after(()=>rmSync(p,{recursive:true,force:true}));return p;};
function processAttempt(p,intent=x) {
  return new Promise((resolve,reject)=>{
    const code='import {holdUnconfirmedMint} from '+JSON.stringify(new URL('./mint-intent-hold.mjs',import.meta.url).href)+'; console.log(JSON.stringify(holdUnconfirmedMint(process.argv[1],JSON.parse(process.argv[2]))));';
    const c=spawn(process.execPath,['--input-type=module','-e',code,p,JSON.stringify(intent)],{stdio:['ignore','pipe','pipe']});
    let out='',err='';c.stdout.on('data',b=>out+=b);c.stderr.on('data',b=>err+=b);c.on('error',reject);
    c.on('close',status=>{try{if(status!==0)throw new Error(err);resolve(JSON.parse(out));}catch(e){reject(e);}});
  });
}
test('fresh process cannot replace an existing intent, even with changed identifiers',async t=>{
  const p=dir(t),initial=await processAttempt(p);
  assert.deepEqual(initial,{status:'recorded-for-review',signingEnabled:false,nextMintBlocked:true});
  const before=readFileSync(join(p,'pending-mint.json'),'utf8');
  assert.equal((await processAttempt(p,{...x,intentId:h('7')})).status,'existing-hold');
  assert.equal(readFileSync(join(p,'pending-mint.json'),'utf8'),before);
});
test('concurrent fresh processes can write only one hold',async t=>{
  const p=dir(t);
  const out=await Promise.all(Array.from({length:8},(_,i)=>processAttempt(p,{...x,intentId:h(i.toString())})));
  assert.equal(out.filter(a=>a.status==='recorded-for-review').length,1);
  assert.equal(out.filter(a=>a.status==='existing-hold').length,7);
  assert.ok(out.every(a=>!a.signingEnabled&&a.nextMintBlocked));
});
test('partial evidence is left untouched and blocks retry',async t=>{
  const p=dir(t),file=join(p,'pending-mint.json');writeFileSync(file,'{');
  assert.equal((await processAttempt(p)).status,'existing-hold');
  assert.equal(readFileSync(file,'utf8'),'{');
});
test('missing storage and invalid payload are blocked', t=>{
  const p=dir(t);
  assert.equal(holdUnconfirmedMint(join(p,'not-there'),x).status,'storage-unavailable');
  assert.equal(holdUnconfirmedMint(p,{...x,privateKey:'fixture'}).status,'invalid-intent');
  assert.equal(holdUnconfirmedMint(p,{...x,amountUnits:'0'}).status,'invalid-intent');
  assert.equal(holdUnconfirmedMint(p,x).status,'recorded-for-review');
});
