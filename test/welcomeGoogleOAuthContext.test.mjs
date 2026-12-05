import test from 'node:test';
import assert from 'node:assert/strict';
import {createWelcomeGoogleOAuthContext,verifyWelcomeGoogleOAuthContext,clearWelcomeGoogleOAuthCookie} from '../bot/utils/welcomeGoogleOAuthContext.js';
const now=Date.parse('2026-12-05T08:00:00Z'), browser='A'.repeat(43), ref='B'.repeat(43);
const secret=Buffer.alloc(32,56), wrong=Buffer.alloc(32,9);
function fixture() {
  const flow=createWelcomeGoogleOAuthContext({secret,browserSessionId:browser,intentToken:ref,now});
  const verify=(overrides={})=>verifyWelcomeGoogleOAuthContext({secret,cookie:flow.cookie,state:flow.state,
    verifiedNonce:flow.nonce,browserSessionId:browser,now,...overrides});
  return {flow,verify};
}
test('signed host-only consent cookie keeps invite off callback and validates state, nonce and browser',()=>{
  const {flow,verify}=fixture();
  assert.match(flow.setCookie,/^__Host-tpg-welcome-oauth=[A-Za-z0-9_.-]+; Max-Age=600; Path=\/; HttpOnly; Secure; SameSite=Lax$/);
  assert.match(clearWelcomeGoogleOAuthCookie,/^__Host-tpg-welcome-oauth=; Max-Age=0;/);
  assert.doesNotMatch(flow.setCookie,/Domain=/);
  assert.deepEqual(verify(),{browserSessionId:browser,intentToken:ref});
  assert.notEqual(flow.state,flow.nonce);
  assert.notEqual(fixture().flow.state,flow.state);
});
test('altered signatures, cross-flow state/nonce, wrong browser, and wrong key yield no invite',()=>{
  const {flow,verify}=fixture(), unrelated=fixture();
  const changed=(flow.cookie[0]==='A'?'B':'A')+flow.cookie.slice(1);
  for(const changes of [{cookie:changed},{state:unrelated.flow.state},{verifiedNonce:unrelated.flow.nonce},
    {browserSessionId:'C'.repeat(43)},{secret:wrong},{cookie:flow.cookie+'.extra'},{verifiedNonce:null}]){
    assert.equal(verify(changes),null);
  }
});
test('stale and future contexts fail; incomplete consent inputs never mint a context',()=>{
  const {verify}=fixture();
  assert.ok(verify({now:now+599_999}));
  assert.equal(verify({now:now+600_000}),null);
  assert.equal(verify({now:now-1}),null);
  assert.throws(()=>createWelcomeGoogleOAuthContext({secret,browserSessionId:browser,intentToken:null,now}));
  assert.throws(()=>createWelcomeGoogleOAuthContext({secret:Buffer.alloc(4),browserSessionId:browser,intentToken:ref,now}));
});
