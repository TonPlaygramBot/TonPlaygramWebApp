import test from 'node:test';
import assert from 'node:assert/strict';
import {currentProofMatches,verifyBilliardsCallIdentity} from '../../webapp/src/utils/billiardsCallIdentity.js';
function fixture(proof={initData:'synthetic-signed-proof'}) {
 const events=[],listeners=new Set();let callback, current=proof;
 const socket={connected:true,on(name,fn){assert.equal(name,'disconnect');listeners.add(fn);},off(name,fn){listeners.delete(fn);},emit(name,p,ack){events.push({name,p});callback=ack;}};
 return {socket,events,listeners,readProof:()=>current,setProof:p=>current=p,ack:v=>callback(v),disconnect(){socket.connected=false;for(const fn of [...listeners])fn();}};
}
test('canonical ACK matches actual account before allowing media, never sends local identity',async()=>{
 const f=fixture();const verification=verifyBilliardsCallIdentity({...f,matchAccountId:'canonical'});
 assert.deepEqual(f.events,[{name:'social:authenticate',p:{initData:'synthetic-signed-proof'}}]);
 f.ack({success:true,accountId:'canonical'});assert.deepEqual(await verification,{initData:'synthetic-signed-proof'});assert.equal(f.listeners.size,0);
});
test('stale/missing/expired-proof, wrong account, and deadline fail closed',async()=>{
 const f=fixture();let promise=verifyBilliardsCallIdentity({...f,matchAccountId:'stale-local00'});f.ack({success:true,accountId:'canonical'});await assert.rejects(promise,/different account/);
 let missing=fixture({});await assert.rejects(verifyBilliardsCallIdentity({...missing,matchAccountId:'canonical'}),/Sign in again/);assert.equal(missing.events.length,0);
 await assert.rejects(verifyBilliardsCallIdentity({...f,matchAccountId:''}),/no account identity/);assert.equal(f.events.length,1);
 let expired=fixture({googleIdToken:'synthetic-expired-google-proof'});promise=verifyBilliardsCallIdentity({...expired,matchAccountId:'canonical'});expired.ack({success:false,error:'reauthentication_required'});await assert.rejects(promise,/Sign in again/);
 let timeout=fixture();await assert.rejects(verifyBilliardsCallIdentity({...timeout,matchAccountId:'canonical',timeoutMs:10}),/timed out/);assert.equal(timeout.listeners.size,0);timeout.ack({success:true,accountId:'canonical'});
});
test('cancel/disconnect, late proof and account switch cannot resurrect capture',async()=>{
 const f=fixture();const controller=new AbortController();let promise=verifyBilliardsCallIdentity({...f,matchAccountId:'canonical',signal:controller.signal});controller.abort();await assert.rejects(promise,/cancelled/);f.ack({success:true,accountId:'canonical'});assert.equal(f.listeners.size,0);
 const d=fixture();promise=verifyBilliardsCallIdentity({...d,matchAccountId:'canonical'});d.disconnect();await assert.rejects(promise,/lost/);d.ack({success:true,accountId:'canonical'});assert.equal(d.listeners.size,0);
 const change=fixture();promise=verifyBilliardsCallIdentity({...change,matchAccountId:'canonical'});change.setProof({});change.ack({success:true,accountId:'canonical'});await assert.rejects(promise,/sign-in changed/);assert.equal(change.listeners.size,0);
 const late=fixture({});await assert.rejects(verifyBilliardsCallIdentity({...late,matchAccountId:'canonical'}),/Sign in again/);late.setProof({googleIdToken:'synthetic-current-google-proof'});promise=verifyBilliardsCallIdentity({...late,matchAccountId:'canonical'});late.ack({success:true,accountId:'canonical'});assert.deepEqual(await promise,{googleIdToken:'synthetic-current-google-proof'});assert.equal(currentProofMatches({},late.readProof()),false);
});
