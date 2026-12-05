const FIELDS=['poolRoyalInventory','snookerRoyalInventory','airHockeyInventory'];
const fail=(status,error)=>({status,body:{error}});
const sum=values=>values.reduce((total,tx)=>total+(typeof tx?.amount==='number'?tx.amount:0),0);
const snapshotNumber=value=>value??null;

/** A Storefront candidate is derived from one snapshot. Instead of saving the
 * snapshot, commit only its debit, receipt and three established inventory
 * fields. Drift produces a new calculation, never replay after an exception. */
export async function commitExistingStorefront({load,canAccess,deliver,commit,items,totalPrice,mode='shared',clock=()=>new Date()}) {
 if(!['shared','account-legacy'].includes(mode))throw new Error('invalid_storefront_wallet_mode');
 const legacy=mode==='account-legacy';
 if(!Number.isFinite(totalPrice)||totalPrice<0)return fail(400,'invalid bundle total');
 const date=clock();
 for(let attempt=0;attempt<4;attempt++){
  const row=await load();
  if(!row)return fail(404,'account not found');
  if(!canAccess(row))return fail(403,'forbidden');
  if(!Array.isArray(row.transactions)&&row.transactions!==undefined)
   return fail(409,'wallet_reconciliation_required');
  const currentLedger=sum(row.transactions??[]);
  const stored=Number(row.balance??0);
  if(!Number.isFinite(currentLedger)||!Number.isFinite(stored))return fail(409,'wallet_reconciliation_required');
  const balance=legacy?stored:Math.max(stored,currentLedger);
  if(balance<totalPrice)return fail(400,'insufficient balance');
  const staged={...row};
  const delivery=deliver(staged,items);
  const receipt={amount:-totalPrice,type:'storefront',token:'TPG',status:'delivered',date,
   detail:legacy?'Store purchase':'Storefront purchase',items:items.map(item=>JSON.stringify(item))};
  const next=balance-totalPrice;
  const committed=await commit({row,staged,receipt,next,currentLedger});
  if(committed){
   const counts={pool:delivery.pool.length,snooker:delivery.snooker.length,unsupported:delivery.unsupported.length};
   if(legacy)return {status:200,telegramId:row.telegramId,date,body:{
    balance:next,transaction:committed.transactions?.at(-1)??receipt,paymentToken:'TPG',delivery:counts
   }};
   return {status:200,body:{balance:next,date,paymentToken:'TPG',
    delivery:{...counts,airHockey:delivery.airHockey.length}}};
  }
 }
 return fail(409,'wallet_busy_retry');
}

export function buildStorefrontWalletUpdate({row,staged,receipt,next,currentLedger}){
 const filter={_id:row._id,accountId:row.accountId,telegramId:snapshotNumber(row.telegramId),
  googleId:row.googleId??null,balance:snapshotNumber(row.balance),$expr:{$and:[
   {$or:[{$isArray:'$transactions'},{$eq:[{$type:'$transactions'},'missing']}]},
   {$eq:[{$sum:{$map:{input:{$cond:[{$isArray:'$transactions'},'$transactions',[]]},as:'entry',in:'$$entry.amount'}}},currentLedger]},
   ...FIELDS.map(field=>({$eq:[{$ifNull:['$'+field,null]},{$literal:row[field]??null}]}))
  ]}};
 // A legacy null is not an array and Mongo cannot atomically append to it.
 // A missing ledger field is safe: $push creates the array.
 const update={$set:{balance:next,...Object.fromEntries(FIELDS.map(field=>[field,staged[field]]))},
  $push:{transactions:receipt}};
 return {filter,update};
}
