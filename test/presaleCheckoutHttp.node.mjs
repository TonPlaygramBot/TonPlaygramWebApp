import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { Cell,Address } from 'ton-core';
import { createPresaleRouter } from '../bot/routes/presale.js';
import { TPG_PRESALE_PILOT_TERMS as terms } from '../bot/presale/presalePilotTerms.mjs';

test('Home checkout API stays closed without activation and prevents repeated wallet prompts', async () => {
  const origin='https://presale.tonplaygram.example', epoch=1_800_000_000;
  const collector='0:'+'1'.repeat(64), payer='0:'+'2'.repeat(64), orderId='a'.repeat(64);
  const buyerAccountId='11111111-2222-3333-4444-555555555555';
  const otherAccountId='22222222-2222-3333-4444-555555555555';
  const order={_id:orderId,collectorAddress:collector,verifiedPayerAddress:payer,buyerAccountId,
    offerVersion:terms.offerVersion,opensAt:epoch-5,closesAt:epoch+300,paymentUnits:'1250000000',tokenUnits:'2500',status:'awaiting_payment'};
  const matches=q=>(!q._id||q._id===orderId)&&(!q.buyerAccountId||q.buyerAccountId===buyerAccountId)&&(!q.paymentPresentedAt||!order.paymentPresentedAt);
  const Users={findOne(){throw Error('wallet not needed for this test');},updateOne(){throw Error('wallet must not be touched');},db:{
    startSession(){throw Error('wallet write must not happen when provider is unavailable');},
    db:{collection(name){
      if (name==='tpg_presale_allocation') return {findOne:async()=>({_id:terms.offerVersion})};
      return {createIndex:async()=>{},findOne:async q=>matches(q)?{...order}:null,
        updateOne:async(q,update)=>{
          if(!matches(q))return {modifiedCount:0};
          Object.assign(order,update.$set);return {modifiedCount:1};
        }};
    }},
  }};
  const env={TPG_PRESALE_CHECKOUT:'authorized-standalone-ton-presale',TPG_PRESALE_RECONCILE:'enabled',TPG_PRESALE_ORIGIN:origin,
    TPG_PRESALE_COLLECTOR:collector,TPG_PRESALE_TONCENTER_KEY:'only-fixture',
    TPG_PRESALE_OPENS_AT:String(epoch-100),TPG_PRESALE_CLOSES_AT:String(epoch+300)};
  const app=express();app.use(express.json());
  const limiter=(req,res,next)=>next();
  app.use('/disabled',createPresaleRouter({env:{},limiter}));
  app.use('/presale',createPresaleRouter({env,Users,limiter,epoch:()=>epoch,
    authenticate:async({googleIdToken})=>({auth:{socialVerified:true,googleId:googleIdToken,
      accountId:googleIdToken==='owner'?buyerAccountId:otherAccountId}}),
    providerFetch:async()=>{throw Error('offline provider fixture');}}));
  const srv=app.listen(0,'127.0.0.1');await once(srv,'listening');
  const post=async(path,body={},token='owner',requestOrigin=origin,telegram=false)=>{
    const response=await fetch('http://127.0.0.1:'+srv.address().port+path,{method:'POST',
      headers:{'content-type':'application/json',origin:requestOrigin,
        ...(token?{'x-google-id-token':token}:{}),...(telegram?{'x-telegram-init-data':'fake'}:{})},
      body:JSON.stringify(body)});
    return {status:response.status,value:await response.json()};
  };
  try {
    assert.equal((await post('/disabled/availability')).status,404);
    assert.equal((await post('/presale/availability',{},'',origin,true)).status,404);
    assert.equal((await post('/presale/availability',{},'','https://unrelated.example')).status,404);
    assert.equal((await post('/presale/availability',{},'')).value.status,'open');
    assert.equal((await post('/presale/payment',{orderId},'')).status,401);
    assert.equal((await post('/presale/check',{orderId},'other')).status,404);
    assert.equal((await post('/presale/check',{},'owner')).value.status,'awaiting_payment');
    const other=await post('/presale/payment',{orderId},'other');
    assert.equal(other.value.status,'payment_not_available_check_status');
    assert.ok(!other.value.transaction);
    const results=await Promise.all(Array.from({length:5},()=>post('/presale/payment',{orderId})));
    const issued=results.flatMap(r=>r.value.transaction?[r.value.transaction]:[]);
    assert.equal(issued.length,1);
    const tx=issued[0], msg=tx.messages[0];
    assert.equal(tx.from,payer);
    assert.equal(tx.network,'-239');
    assert.equal(Address.parseFriendly(msg.address).address.toRawString(),collector);
    assert.equal(msg.amount,'1250000000');
    const slice=Cell.fromBoc(Buffer.from(msg.payload,'base64'))[0].beginParse();
    assert.equal(slice.loadUint(32),0);
    assert.equal(slice.loadStringTail(),orderId);
    const pending=await post('/presale/check',{orderId});
    assert.equal(pending.value.status,'provider_unavailable');
    assert.equal(pending.value.paymentPresented,true);
    assert.ok(!pending.value.transaction);
  } finally {
    await new Promise((resolve,reject)=>srv.close(err=>err?reject(err):resolve()));
  }
});
