import test from 'node:test';
import assert from 'node:assert/strict';
import {begin,step} from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import {preset} from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {observeContact} from '../webapp/src/games/tiranastreets-november/revolucion/officerResponse.mjs';
import {resetLiveContact} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';
import {openFace,recognized} from '../webapp/src/games/tiranastreets-november/revolucion/marchIdentity.mjs';

function scene(){
  const s=begin(0,false,{...preset('free'),count:60,tension:48,career:true});
  for(const a of s.duel.actors) {
    a.visible=a.id<4;
    if(a.visible) Object.assign(a,{x:[0,-2.3,2.3,1][a.id],z:[-12,-12.25,-12.25,-12.55][a.id],yaw:Math.PI});
  }
  Object.assign(s.player,{x:0,z:-7.65});
  s.nextEffect=Infinity;
  s.duel.engaged=true;
  return s;
}
const cue=(author=-1)=>({id:52,kind:'ink',target:0,result:'hit',material:'body',author,
    x:0,y:1,z:-12,age:0,dx:0,dz:-1});

test('a witnessed unmasked hit can be recognized again only in sight, with expiry and contact reset',()=>{
  const s=scene();
  s.duel.effects.push(cue());
  step(s,{x:0,y:0},1/60);
  assert.ok(recognized(s,s.player));
  s.duel.effects.length=0;
  const c=s.contact;
  c.observedBy=c.approachId=-1;
  for(const a of s.duel.actors)a.yaw=0;
  observeContact(s,1/60);
  assert.equal(c.observedBy,-1);
  for(const a of s.duel.actors)a.yaw=Math.PI;
  observeContact(s,1/60);
  assert.ok(c.observedBy>=0);
  const expiry=c.identifiedUntil;
  s.elapsed=expiry;
  assert.equal(recognized(s,s.player),false);
  s.elapsed=expiry-1;
  resetLiveContact(s);
  assert.equal(recognized(s,s.player),false);
});

test('mask or full helmet prevents later ID, not a response to the observed act, and a miss does not identify',()=>{
  for(const item of ['mask','motorbike',null]){
    const s=scene();
    if(item)s.equipped[item]=true;
    s.duel.effects.push({...cue(),result:item?'hit':'miss'});
    step(s,{x:0,y:0},1/60);
    if(item)assert.ok(s.contact.incidentAt>=0);
    if(item)s.equipped[item]=false;
    assert.equal(recognized(s,s.player),false);
  }
});

test('only the seen unmasked author gets a local ID, never a nearby bystander or a hidden participant',()=>{
  const s=scene(), crowd=s.session.crowd.agents;
  const person=crowd.find(a=>openFace(a));
  assert.ok(person);
  Object.assign(person,{visible:true,x:0,z:-9});
  s.duel.effects.push({...cue(person.id),group:true});
  observeContact(s,1/60);
  assert.deepEqual(crowd.filter(a=>recognized(s,a)).map(a=>a.id),[person.id]);
  person.supplies.mask=true;
  assert.ok(!recognized(s,person));
  person.supplies.mask=false;
  resetLiveContact(s);
  person.hidden=true;
  observeContact(s,1/60);
  assert.ok(!recognized(s,person));
});
