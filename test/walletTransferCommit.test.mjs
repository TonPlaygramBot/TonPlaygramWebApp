import test from 'node:test';
import assert from 'node:assert/strict';
import { commitWalletTransfer } from '../bot/utils/walletTransferCommit.js';

function model({ failSender=false }={}) {
  const rows=new Map([['s',{_id:'s',accountId:'S',balance:130,inventory:['item'],transactions:[{amount:100}]}],
    ['r',{_id:'r',accountId:'R',balance:30,inventory:['other'],transactions:[]}]]);
  let working, ended=false;
  const find = f => [...working.values()].find(row=>Object.entries(f).every(([key,value])=>row[key]===value));
  const session={async withTransaction(run) {
    working=structuredClone(rows);
    await run();
    rows.clear();
    for (const [key,value] of working) rows.set(key,value);
  }, async endSession(){ ended=true; }};
  return { rows, ended:()=>ended, User:{
    async startSession(){return session;},
    findOne:f=>({session(s){assert.equal(s,session);return {lean:async()=>structuredClone(find(f))};}}),
    findOneAndUpdate:(f,u,options)=>({lean:async()=>{
      assert.equal(options.session,session);
      const row=find(f);
      row.balance+=u.$inc.balance;
      row.transactions.push(u.$push.transactions);
      return structuredClone(row);
    }}),
    async updateOne(f,u,options){
      assert.equal(options.session,session);
      if(failSender) throw new Error('forced failure');
      const row=find(f);
      row.balance=u.$set.balance;
      row.transactions.push(u.$push.transactions);
      return {modifiedCount:1};
    }
  }};
}

function send(User, extra={}) {
  return commitWalletTransfer({User,senderFilter:{accountId:'S'},receiverFilter:{accountId:'R'},
    ownsSender:row=>row.accountId==='S',calculateBalance:row=>row.transactions.reduce((n,t)=>n+t.amount,0),
    amount:20,safeNote:'sample',txDate:new Date(0),senderHint:'S',receiverHint:'R',...extra});
}

test('both legs commit with receipts, balances and unrelated inventory intact', async()=>{
  const {User,rows,ended}=model();
  const result=await send(User);
  assert.equal(result.balance,110);
  assert.equal(rows.get('s').transactions.at(-1).amount,-20);
  assert.equal(rows.get('r').transactions.at(-1).amount,20);
  assert.equal(rows.get('r').balance,50);
  assert.equal(rows.get('r').transactions.at(-1).detail,'sample');
  assert.deepEqual(rows.get('s').inventory,['item']);
  assert.deepEqual(rows.get('r').inventory,['other']);
  assert.equal(ended(),true);
});

test('an error staging the second ledger leg persists neither change', async()=>{
  const {User,rows,ended}=model({failSender:true});
  await assert.rejects(send(User), /forced failure/);
  assert.equal(rows.get('r').balance,30);
  assert.equal(rows.get('s').balance,130);
  assert.equal(rows.get('r').transactions.length,0);
  assert.equal(rows.get('s').transactions.length,1);
  assert.equal(ended(),true);
});

test('rejects invalid ownership, self transfer and insufficient funds before writing', async()=>{
  const {User,rows}=model();
  assert.equal((await send(User,{ownsSender:()=>false})).status,403);
  assert.equal((await send(User,{receiverFilter:{accountId:'S'}})).status,400);
  assert.equal((await send(User,{amount:110})).status,400);
  assert.equal(rows.get('s').balance,130);
  assert.equal(rows.get('r').balance,30);
});
